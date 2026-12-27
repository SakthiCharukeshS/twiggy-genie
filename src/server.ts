import { handleMcp } from "./mcp-sdk.js";
import { readFile } from "node:fs/promises";
import http from "node:http";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { loadCatalog, allowedDish, deliveryEstimate, isDessert, type Diet, type Profile, type User } from "./domain.js";
import { loadState, saveState, type PersistedState } from "./store.js";
import { cityWeather, mealContext } from "./suggestions.js";

const catalog = await loadCatalog();
const cityNames = [...new Set(catalog.restaurants.map(restaurant => restaurant.city))];
const scrypt = promisify(crypto.scrypt);
const users = new Map<string, User>();
type CartLine = { dishId:string; quantity:number; maxTotal?:number; allergens?:string[]; requestedDiets?:Diet[] };
const carts = new Map<string, CartLine[]>();
const previews = new Map<string, { userId:string; cartKey:string; total:number; expires:number; used:boolean }>();
const orders = new Map<string, { order_id:string; userId:string; status:string; items:unknown[]; createdAt:string; events:{status:string;at:string}[] }>();
const groups = new Map<string, { id:string; hostId:string; members:string[]; expires:number }>();
const persisted = await loadState();
for (const u of persisted.users) users.set(u.token, u);
for (const c of persisted.carts) carts.set(c.userId, c.items);
for (const p of persisted.previews) previews.set(p.id, p);
for (const group of persisted.groups ?? []) groups.set(group.id, group);
for (const o of persisted.orders) orders.set(o.order_id, {...o, events:o.events ?? [{status:o.status,at:o.createdAt}]});
const persist = () => saveState({
  users:[...users.values()],
  carts:[...carts].map(([userId,items])=>({userId,items})),
  previews:[...previews].map(([id,p])=>({id,...p})),
  orders:[...orders.values()],
  groups:[...groups.values()]
});

// A cart can return to its previous contents after an edit. Invalidate the
// old approval on every mutation so that a matching snapshot cannot revive it.
function invalidatePreviews(userId: string) {
  for (const preview of previews.values()) {
    if (preview.userId === userId) preview.used = true;
  }
}
const lifecycle = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
setInterval(() => { let changed=false; for (const order of orders.values()) { const age=Date.now()-Date.parse(order.createdAt); const next=Math.min(Math.floor(age/15000), lifecycle.length-1); const status=lifecycle[next]; if(order.status!==status && order.status!=="CANCELLED") { order.status=status; order.events.push({status,at:new Date().toISOString()}); changed=true; } } if(changed) void persist(); }, 5000).unref();
const json = (res:http.ServerResponse, status:number, body:unknown) => { res.writeHead(status,{"content-type":"application/json"}); res.end(JSON.stringify(body)); };
class InputError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
async function body(req: http.IncomingMessage) {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req.iterator({destroyOnReturn:false})) {
    bytes += chunk.length;
    if (bytes > 65536) throw new InputError(413,"Request exceeds 64 KiB");
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error();
    return parsed;
  } catch { throw new InputError(400,"Expected a JSON object"); }
}
const profileSchema = z.object({
  diet:z.enum(["veg","nonveg","jain","eggetarian"]).default("veg"),
  allergens:z.array(z.string().trim().min(1).max(64)).max(64).default([]),
  city:z.string().trim().min(1).max(100).default("Bengaluru"),
  address:z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180)}).optional(),
  budget:z.number().finite().nonnegative().default(500)
});
const accountSchema = z.object({
  email:z.string().trim().email().max(254).transform(email => email.toLowerCase()),
  password:z.string().min(10).max(128)
});
const deliverySchema = z.object({
  city:z.string().refine(city => cityNames.includes(city)),
  addressLabel:z.string().trim().min(3).max(240),
  address:profileSchema.shape.address,
  diet:profileSchema.shape.diet.unwrap().optional(),
  allergens:profileSchema.shape.allergens.unwrap().optional(),
  budget:profileSchema.shape.budget.unwrap().optional()
});
const dummySalt = crypto.randomBytes(16).toString("hex");
let activePasswordChecks = 0;
async function passwordKey(password:string,salt:string) {
  if (activePasswordChecks >= 4) throw new InputError(429,"Try again in a moment");
  activePasswordChecks++;
  try { return await scrypt(password,salt,32) as Buffer; }
  finally { activePasswordChecks--; }
}
function auth(req: http.IncomingMessage) {
  const match = /^Bearer ([a-f0-9]{48})$/i.exec(req.headers.authorization ?? "");
  const user = match ? users.get(match[1]) : undefined;
  return user && (user.sessionExpires == null || user.sessionExpires > Date.now()) ? user : undefined;
}

const server = http.createServer(async (req,res) => {
  try {
    res.setHeader("Cache-Control","no-store");
    res.setHeader("X-Content-Type-Options","nosniff");
    if (req.method === "GET" && req.url === "/cafe.css") {
      res.setHeader("content-type","text/css; charset=utf-8");
      return res.end(await readFile("web/cafe.css"));
    }
    if (req.method === "GET" && req.url === "/waiter.svg") {
      res.setHeader("content-type","image/svg+xml");
      return res.end(await readFile("web/waiter.svg"));
    }
    if (req.method === "GET" && (/^\/photo-[a-zA-Z-]+\.webp$/.test(req.url ?? "") || ["/welcome-cafe.webp","/cafe-hall-evening.webp","/cafe-hall.webp","/cafe-door.webp"].includes(req.url ?? ""))) {
      res.setHeader("content-type","image/webp");
      res.setHeader("Cache-Control","public, max-age=86400");
      return res.end(await readFile("web" + req.url));
    }
    if (req.method === "GET" && req.url === "/healthz") {
      return json(res,200,{status:"ready",revision:process.env.RENDER_GIT_COMMIT});
    }
    if (req.method === "POST" && req.headers.origin) {
      const expected = process.env.PUBLIC_ORIGIN ?? process.env.RENDER_EXTERNAL_URL ?? ("http://" + req.headers.host);
      if (req.headers.origin !== expected) return json(res,403,{error:"Origin denied"});
    }
    if (req.method === "GET" && req.url === "/") {
      res.setHeader("content-type","text/html; charset=utf-8");
      return res.end(await readFile("web/welcome.html"));
    }
    if (req.method === "GET" && req.url === "/signin") {
      res.setHeader("content-type","text/html; charset=utf-8");
      return res.end(await readFile("web/signin.html"));
    }
    const pathname = req.url?.split("?")[0];
    if (req.method === "GET" && pathname === "/api/catalog") {
      return json(res,200,{restaurants:catalog.restaurants.map(({description,lat,lng,...restaurant}) => restaurant),dishes:catalog.dishes});
    }
    if (req.method === "GET" && ["/orders","/account","/voice","/groups","/profile","/app","/menu","/restaurant","/checkout"].includes(pathname ?? "")) {
      res.setHeader("content-type","text/html; charset=utf-8");
      const page = await readFile("web/index.html","utf8");
      const section = pathname === "/account" ? "profile-page" : pathname === "/checkout" ? "checkout-page" : ["/orders","/voice","/groups","/profile"].includes(pathname!) ? pathname!.slice(1)+"-page" : "catalog-page";
      return res.end(page.replace("<body>",'<body class="journey '+ section +'">'));
    }
    if (req.method === "GET" && ["/orders","/account"].includes(req.url ?? "")) {
      res.setHeader("content-type","text/html; charset=utf-8");
      return res.end(await readFile("web" + req.url + ".html"));
    }
    if (req.method === "GET" && req.url === "/credits") {
      res.setHeader("content-type","text/html; charset=utf-8");
      return res.end(await readFile("web/credits.html"));
    }
    if (req.method === "GET" && ["/app","/client.js","/account.js","/cafe.js","/signin.js"].includes(req.url ?? "")) {
      const script = req.url?.endsWith(".js");
      res.setHeader("content-type", script ? "text/javascript" : "text/html; charset=utf-8");
      return res.end(await readFile(script ? "web" + req.url : "web/index.html"));
    }
    if (req.method === "POST" && req.url === "/api/eval/token") {
      const parsed = profileSchema.safeParse(await body(req));
      if (!parsed.success) return json(res,400,{error:"Invalid evaluator profile"});
      const profile = parsed.data;
      const token=crypto.randomBytes(24).toString("hex"), user={id:crypto.randomUUID(),token,profile}; users.set(token,user); carts.set(user.id,[]); await persist(); return json(res,201,{token});
    }
    if (req.method === "POST" && (req.url === "/api/account/signup" || req.url === "/api/account/login")) {
      const signup = req.url.endsWith("/signup");
      const parsed = accountSchema.safeParse(await body(req));
      if (!parsed.success) return json(res,400,{error:"Enter a valid email and a password of 10–128 characters"});
      const {email,password} = parsed.data;
      const findAccount = () => [...users.values()].find(user => user.account?.email === email);
      let user = findAccount();
      const salt = signup ? crypto.randomBytes(16).toString("hex") : user?.account?.salt ?? dummySalt;
      const hash = await passwordKey(password,salt);
      const token = crypto.randomBytes(24).toString("hex");
      if (signup) {
        // Recheck after hashing to prevent concurrent sign-ups creating duplicates.
        if (findAccount()) return json(res,409,{error:"Account already exists. Log in instead."});
        user = {id:crypto.randomUUID(),token,profile:profileSchema.parse({}),
          account:{email,salt,hash:hash.toString("hex")}};
        carts.set(user.id,[]);
      } else {
        if (!user?.account || !crypto.timingSafeEqual(hash,Buffer.from(user.account.hash,"hex"))) {
          return json(res,401,{error:"Invalid email or password"});
        }
        users.delete(user.token);
        user.token = token;
      }
      user.sessionExpires = Date.now() + 24 * 60 * 60 * 1000;
      users.set(token,user);
      await persist();
      return json(res,signup ? 201 : 200,{token});
    }
    const user=auth(req); if (!user) return json(res,401,{error:"Bearer token required"});
    if (req.method === "GET" && pathname === "/api/cart/bill") {
      const groupId = new URL(req.url!,"http://localhost").searchParams.get("group");
      let owner = user;
      if (groupId) {
        const group = groups.get(groupId);
        if (!group || group.expires <= Date.now() || !group.members.includes(user.id)) return json(res,403,{error:"Group access denied"});
        const host = [...users.values()].find(person => person.id === group.hostId);
        if (!host) return json(res,404,{error:"Group unavailable"});
        owner = host;
      }
      const lines = carts.get(owner.id) ?? [];
      return json(res,200,quoteCart(lines,owner.profile).billing);
    }
    if (req.method === "GET" && req.url === "/api/orders") {
      return json(res,200,[...orders.values()].filter(order => order.userId === user.id).map(order => ({
        order_id:order.order_id,status:order.status,createdAt:order.createdAt,
        items:(order.items as CartLine[]).map(item => ({quantity:item.quantity,name:catalog.dishes.find(dish => dish.id === item.dishId)?.name ?? item.dishId}))
      })));
    }
    if (req.url === "/api/account/logout" && req.method === "POST") {
      user.sessionExpires = 0;
      invalidatePreviews(user.id);
      await persist();
      return json(res,200,{signedOut:true});
    }
    if (req.url === "/api/account/profile" && req.method === "GET") {
      return json(res,200,{email:user.account?.email ?? null,profile:user.profile,cities:cityNames});
    }
    if (req.url === "/api/account/profile" && req.method === "POST") {
      if (!user.account) return json(res,403,{error:"Log in to save a delivery address"});
      const parsed = deliverySchema.safeParse(await body(req));
      if (!parsed.success) return json(res,400,{error:"Enter a supported city and a valid address"});
      if (parsed.data.city !== user.profile.city) {
        carts.set(user.id,[]);
        closeGroups(user.id);
      }
      const profile = {...user.profile,...parsed.data,address:parsed.data.address};
      const cart = carts.get(user.id) ?? [];
      if (cart.some(item => {
        const dish = catalog.dishes.find(candidate=>candidate.id===item.dishId);
        return !dish || !allowedDish(dish,profile);
      })) {
        carts.set(user.id,[]);
        closeGroups(user.id);
      }
      user.profile = profile;
      invalidatePreviews(user.id);
      await persist();
      return json(res,200,{profile:user.profile});
    }
    if (req.method === "POST" && req.url === "/api/genie/search") {
      const input = await body(req);
      if (typeof input.text !== "string" || input.text.length > 2000) return json(res,400,{error:"Invalid text"});
      if (input.restaurant_id != null && (typeof input.restaurant_id !== "string" || !/^R\d{3}$/.test(input.restaurant_id))) {
        return json(res,400,{error:"Invalid restaurant"});
      }
      const selectedRestaurant = input.restaurant_id
        ? catalog.restaurants.find(restaurant => restaurant.id === input.restaurant_id) : undefined;
      if (input.restaurant_id && !selectedRestaurant) return json(res,404,{error:"Restaurant not found"});
      let profile = user.profile;
      if (input.group_id) {
        const group = groups.get(input.group_id);
        const host = group && [...users.values()].find(person=>person.id===group.hostId);
        if (!host || !group?.members.includes(user.id) || group.expires <= Date.now()) {
          return json(res,403,{error:"Shared cart is unavailable"});
        }
        profile = {...profile,city:host.profile.city,address:host.profile.address};
      }
      if (selectedRestaurant && (selectedRestaurant.city !== profile.city || !selectedRestaurant.is_open)) {
        return json(res,409,{error:selectedRestaurant.city !== profile.city
          ? `Set your delivery city to ${selectedRestaurant.city} to order from this restaurant.`
          : "This restaurant is closed. Choose an open restaurant."});
      }
      const plan = planSearch(input.text.trim(), profile);
      const stream = req.headers.accept === "application/x-ndjson";
      if (stream) res.writeHead(200,{"content-type":"application/x-ndjson; charset=utf-8","x-accel-buffering":"no"});
      const event = (data:unknown) => res.write(JSON.stringify(data) + "\n");
      const finish = (data:unknown) => {
        if (!stream) return json(res,200,data);
        event({type:"result",data});
        res.end();
      };
      if ("question" in plan) return finish(plan);
      if (selectedRestaurant && plan.search.restaurant_name &&
          plan.search.restaurant_name.toLowerCase() !== selectedRestaurant.name.toLowerCase()) {
        return finish({question:`You're ordering from ${selectedRestaurant.name}. Open another restaurant's menu to switch.`});
      }
      if (selectedRestaurant) plan.search.restaurant_name = selectedRestaurant.name;
      try {
        const requested = requestedDishList(input.text);
        if (requested.length) {
          if (requested.length > 8 || requested.some(item=>item.quantity<1 || item.quantity>100)) {
            return finish({question:"Enter up to eight dishes with quantities between 1 and 100."});
          }
          const groups = [];
          for (const item of requested) {
            if (stream) event({type:"tool",name:"search_restaurants",state:"running",detail:item.name});
            const rows = await callTool("search_restaurants",{
              ...plan.search,keywords:[item.keyword],
              max_price:plan.maxTotal == null ? undefined :
                Math.max(0,(plan.maxTotal-30)/1.05/item.quantity)
            },{...user,profile});
            if (stream) event({type:"tool",name:"search_restaurants",state:"done",detail:item.name});
            groups.push({...item,rows});
          }
          return finish({groups,rows:[],tools:requested.map(()=> "search_restaurants"),
            constraints:{max_total:plan.maxTotal,allergens:plan.search.allergens,diet:plan.requestedDiet}});
        }
        if (stream) event({type:"tool",name:"search_restaurants",state:"running"});
        const rows = await callTool("search_restaurants",{...plan.search,keywords:plan.keywords,
          max_price:plan.maxTotal == null ? undefined :
            Math.max(0,(plan.maxTotal-30)/1.05/plan.quantity)},{...user,profile});
        if (stream) event({type:"tool",name:"search_restaurants",state:"done"});
        const named = plan.search.restaurant_name && catalog.restaurants.find(restaurant =>
          restaurant.name.toLowerCase() === plan.search.restaurant_name!.toLowerCase());
        const menuMatches = selectedRestaurant && plan.keywords.length ? catalog.dishes.filter(dish =>
          dish.restaurant_id === selectedRestaurant.id && plan.keywords.every(keyword =>
            dish.name.toLowerCase().includes(keyword.toLowerCase()))) : [];
        const blockedByProfile = menuMatches.length > 0 && menuMatches.every(dish => !allowedDish(dish,profile));
        const emptyMessage = plan.search.restaurant_name && !named
          ? `I couldn't find ${plan.search.restaurant_name} in our catalogue. Name another restaurant or dish.`
          : named && named.city !== profile.city
            ? `${named.name} is listed in ${named.city}, not ${profile.city}. Choose a restaurant in your city.`
            : blockedByProfile
              ? `${selectedRestaurant!.name} has this dish, but your saved ${profile.diet} or allergen preferences block it. Review your preferences on the Delivery page before ordering.`
            : plan.maxTotal != null
              ? `No ${plan.keywords.join(" ") || "matching"} dish in ${profile.city} meets ₹${plan.maxTotal} including demo fees and tax${plan.search.max_eta_minutes ? ` and ${plan.search.max_eta_minutes}-minute delivery` : ""}. Raise the limit or try another dish.`
              : `No matching open dish in ${profile.city}. Try another dish or city.`;
        return finish({rows,tools:["search_restaurants"],emptyMessage,
          constraints:{max_total:plan.maxTotal,allergens:plan.search.allergens,diet:plan.requestedDiet},quantity:plan.quantity});
      } catch (error) {
        if (!stream) throw error;
        event({type:"tool",name:"search_restaurants",state:"failed"});
        return finish({error:"Search failed"});
      }
    }
    if (req.method === "POST" && req.url === "/mcp") {
      return await handleMcp(req,res,await body(req),(name,args)=>callTool(name,args,user));
    }
    json(res,404,{error:"not found"});
  } catch (e) {
    if (!res.headersSent) json(res,e instanceof InputError ? e.status : 500,
      {error:e instanceof InputError ? e.message : "Internal server error"});
  }
});

// Recompute from the catalog on every mutation, preview and placement.
function quoteCart(lines: CartLine[], profile: Profile) {
  const allergens = lines.flatMap(line => line.allergens ?? []);
  const items = lines.map(line => {
    const dish = catalog.dishes.find(d => d.id === line.dishId);
    const restaurant = dish && catalog.restaurants.find(r => r.id === dish.restaurant_id);
    if (!dish || !restaurant?.is_open || restaurant.city !== profile.city || !allowedDish(dish,profile,allergens) ||
        (line.requestedDiets ?? []).some(diet => !allowedDish(dish,{...profile,diet},allergens))) {
      throw Error("A cart item is unavailable or conflicts with dietary restrictions");
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 100) {
      throw Error("Invalid cart quantity");
    }
    return {dishId:line.dishId,quantity:line.quantity,dish,
      eta:deliveryEstimate(restaurant,dish.prep_minutes,profile)};
  });
  if (new Set(items.map(item => item.dish.restaurant_id)).size > 1) throw Error("Use one restaurant per cart");
  const subtotal = items.reduce((sum,item) => sum + Math.round(item.dish.price * 100) * item.quantity,0) / 100;
  const delivery_fee = items.length ? 25 : 0;
  const platform_fee = items.length ? 5 : 0;
  // Illustrative demo tax, not a representation of a restaurant's tax invoice.
  const gst = Math.round(subtotal * 5) / 100;
  const total = Math.round((subtotal + delivery_fee + platform_fee + gst) * 100) / 100;
  const billing = {subtotal,delivery_fee,platform_fee,gst,total,gst_rate:5,demo:true};
  const cap = Math.min(...lines.map(line => line.maxTotal ?? Infinity));
  if (total > cap) throw Error("Cart exceeds the explicit spending limit");
  const eta = items.reduce<(typeof items)[number]["eta"]>((slowest,item) =>
    item.eta && (!slowest || item.eta.minutes > slowest.minutes) ? item.eta : slowest,undefined);
  return {items,total,billing,eta,max_total:Number.isFinite(cap) ? cap : undefined};
}

function closeGroups(hostId:string) {
  for (const [id,group] of groups) if (group.hostId === hostId) groups.delete(id);
}

async function callTool(name:string,a:any,user:User):Promise<unknown> {
  const own=carts.get(user.id)!;
  if (name === "search_restaurants") {
    const city = a.city ?? user.profile.city;
    return catalog.restaurants.filter(r => r.city === city && r.is_open &&
      (!a.restaurant_name || r.name.toLowerCase() === a.restaurant_name.toLowerCase()) &&
      (!a.cuisine || r.cuisine.toLowerCase() === a.cuisine.toLowerCase())).map(r => ({
      id:r.id, name:r.name, city:r.city, cuisine:r.cuisine, rating:r.rating, price_band:r.price_band,
      dishes:catalog.dishes.filter(d =>
        d.restaurant_id === r.id && allowedDish(d,user.profile,a.allergens) &&
        (!a.diet || allowedDish(d,{...user.profile,diet:a.diet},a.allergens)) &&
        (a.max_price == null || d.price <= a.max_price) &&
        (a.min_rating == null || d.rating >= a.min_rating) &&
        (a.min_spice_level == null || d.spice_level >= a.min_spice_level) &&
        (a.max_spice_level == null || d.spice_level <= a.max_spice_level) &&
        (a.category == null || isDessert(d.name)) &&
        (!a.keywords?.length || a.keywords.every((keyword:string) =>
          d.name.toLowerCase().includes(keyword.toLowerCase())))
      ).map(d => ({...d,eta:deliveryEstimate(r,d.prep_minutes,user.profile)}))
        .filter(d => a.max_eta_minutes == null || (d.eta && d.eta.minutes <= a.max_eta_minutes)).slice(0,5)
    })).filter(r => r.dishes.length);
  }
  if (name === "suggest_dishes") {
    const city = a.city ?? user.profile.city;
    const weather = a.weather?.toLowerCase().includes("rain") ? {code:61,temperature:25} :
      a.use_weather ? await cityWeather(city) : undefined;
    const context = mealContext(new Date(),weather);
    const open = new Set(catalog.restaurants.filter(r=>r.city===city && r.is_open).map(r=>r.id));
    const dishes = catalog.dishes.filter(d=>open.has(d.restaurant_id) && allowedDish(d,user.profile) &&
      d.price<=user.profile.budget).sort((l,r)=>context.priority(r)-context.priority(l) || r.rating-l.rating).slice(0,5);
    return {reason:context.period + " suggestions for " + city,period:context.period,
      weather:context.weather,weatherAvailable:Boolean(weather),dishes};
  }
  if(name==="get_menu") { const r=catalog.restaurants.find(x=>x.id===a.restaurant_id); if(!r) throw Error("restaurant not found"); const {description: _untrusted, ...restaurant} = r; return {restaurant,dishes:catalog.dishes.filter(d=>d.restaurant_id===r.id && allowedDish(d,user.profile))}; }
  if (name === "add_to_cart") {
    const dish = catalog.dishes.find(d => d.id === a.dish_id);
    const restaurant = dish && catalog.restaurants.find(r => r.id === dish.restaurant_id);
    if (!dish || !restaurant || !restaurant.is_open || restaurant.city !== user.profile.city || !allowedDish(dish,user.profile,a.allergens) ||
        (a.diet && !allowedDish(dish,{...user.profile,diet:a.diet},a.allergens))) {
      throw Error("Dish is unavailable for this profile");
    }
    const existing = own[0] && catalog.dishes.find(d => d.id === own[0].dishId);
    if (existing && existing.restaurant_id !== dish.restaurant_id) throw Error("Use one restaurant per cart");
    const item = own.find(i => i.dishId === dish.id);
    const quantity = a.quantity ?? 1;
    if ((item?.quantity ?? 0) + quantity > 100) throw Error("Maximum quantity is 100");
    const maxTotal = Math.min(item?.maxTotal ?? Infinity, a.max_total ?? Infinity);
    const line: CartLine = {dishId:dish.id,quantity:(item?.quantity ?? 0)+quantity,
      maxTotal:Number.isFinite(maxTotal) ? maxTotal : undefined,
      allergens:[...new Set<string>([...(item?.allergens ?? []),...(a.allergens ?? [])])],
      requestedDiets:[...new Set<Diet>([...(item?.requestedDiets ?? []),...(a.diet ? [a.diet] : [])])]};
    const updated = item ? own.map(i => i === item ? line : i) : [...own,line];
    quoteCart(updated,user.profile);
    carts.set(user.id,updated);
    invalidatePreviews(user.id);
    await persist();
    return updated;
  }
  if (name === "view_cart") return own.map(item => {
    const dish = catalog.dishes.find(d => d.id === item.dishId);
    return {...item,name:dish?.name,price:dish?.price};
  });
  if (name === "replace_cart_item") {
    const original = own.find(item => item.dishId === a.dish_id);
    if (!original) throw Error("Dish is not in your cart");
    if (a.dish_id === a.replacement_id) throw Error("Choose a different dish");
    const existing = own.find(item => item.dishId === a.replacement_id);
    const cap = Math.min(original.maxTotal ?? Infinity,existing?.maxTotal ?? Infinity,a.max_total ?? Infinity);
    const replacement: CartLine = {
      dishId:a.replacement_id,quantity:original.quantity + (existing?.quantity ?? 0),
      maxTotal:Number.isFinite(cap) ? cap : undefined,
      allergens:[...new Set<string>([...(original.allergens ?? []),...(existing?.allergens ?? []),...(a.allergens ?? [])])],
      requestedDiets:[...new Set<Diet>([...(original.requestedDiets ?? []),...(existing?.requestedDiets ?? []),...(a.diet ? [a.diet] : [])])]
    };
    const updated = own.filter(item => item !== existing)
      .map(item => item === original ? replacement : item);
    quoteCart(updated,user.profile);
    carts.set(user.id,updated);
    invalidatePreviews(user.id);
    await persist();
    return updated;
  }
  if(name==="set_cart_quantity") {
    const item = own.find(i => i.dishId === a.dish_id);
    if (!item) throw Error("Dish is not in your cart");
    const updated = a.quantity === 0 ? own.filter(i => i !== item) :
      own.map(i => i === item ? {...i,quantity:a.quantity} : i);
    quoteCart(updated,user.profile);
    carts.set(user.id,updated);
    invalidatePreviews(user.id);
    await persist();
    return updated;
  }
  if (name === "create_group_order") {
    const id = crypto.randomUUID();
    closeGroups(user.id);
    groups.set(id,{id,hostId:user.id,members:[user.id],expires:Date.now()+86400000});
    await persist();
    return {group_id:id,invite_link:"/app#group="+id,expires_in_hours:24};
  }
  if (name === "join_group_order" || name === "view_group_cart" || name === "add_group_item") {
    const group = groups.get(a.group_id);
    if (!group || group.expires <= Date.now()) throw Error("Group invite expired or checkout completed");
    const host = [...users.values()].find(person=>person.id===group.hostId);
    if (!host) throw Error("Group host is unavailable");
    if (name === "join_group_order" && !group.members.includes(user.id)) {
      group.members.push(user.id);
      await persist();
    }
    if (!group.members.includes(user.id)) throw Error("Join this group before opening its cart");
    if (name === "add_group_item") {
      const dish = catalog.dishes.find(item=>item.id===a.dish_id);
      const restaurant = dish && catalog.restaurants.find(r=>r.id===dish.restaurant_id);
      if (!dish || restaurant?.city !== host.profile.city || !allowedDish(dish,user.profile,a.allergens)) {
        throw Error("Dish does not meet group location or member restrictions");
      }
      // Preserve member allergen exclusions even when the host places the order.
      await callTool("add_to_cart",{...a,allergens:[...user.profile.allergens,...(a.allergens ?? [])]},host);
    }
    return {group_id:group.id,member_count:group.members.length,host:user.id===host.id,city:host.profile.city,
      items:await callTool("view_cart",{},host)};
  }
  if (name === "preview_order") {
    if (!own.length) throw Error("Cart is empty");
    const quote = quoteCart(own,user.profile);
    const confirmation_id = crypto.randomUUID();
    previews.set(confirmation_id,{userId:user.id,cartKey:JSON.stringify(own),total:quote.total,expires:Date.now()+600000,used:false});
    await persist();
    return {...quote,delivery:{city:user.profile.city,addressLabel:user.profile.addressLabel},
      confirmation_id,requires_budget_approval:quote.total>user.profile.budget,
      requires_high_value_approval:quote.total>2000,expires_in_seconds:600};
  }
  if (name === "place_order") {
    const preview = previews.get(a.confirmation_id);
    if (!preview || preview.used || preview.userId !== user.id || preview.expires < Date.now() ||
        preview.cartKey !== JSON.stringify(own) || !a.approved ||
        (preview.total > user.profile.budget && !a.budget_approved) ||
        (preview.total > 2000 && !a.high_value_approved)) {
      throw Error("valid explicit confirmation and budget approval required");
    }
    const priced = quoteCart(own,user.profile);
    if (priced.total !== preview.total) throw Error("Prices changed. Request a fresh preview");
    invalidatePreviews(user.id);
    const order_id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const order = {order_id,userId:user.id,status:"PLACED",eta:priced.eta,
      delivery:{city:user.profile.city,addressLabel:user.profile.addressLabel},
      billing:priced.billing,items:own.map(item=>({...item})),createdAt,events:[{status:"PLACED",at:createdAt}]};
    orders.set(order_id,order);
    carts.set(user.id,[]);
    closeGroups(user.id);
    await persist();
    return order;
  }
  if(name==="track_order") { const o=orders.get(a.order_id); if(!o||o.userId!==user.id) throw Error("order not found"); return o; }
  if(name==="cancel_order") { const o=orders.get(a.order_id); if(!o||o.userId!==user.id) throw Error("order not found"); if(o.status!=="PLACED") throw Error("order can no longer be cancelled"); o.status="CANCELLED"; o.events.push({status:o.status,at:new Date().toISOString()}); await persist(); return o; }
  throw Error("unknown tool");
}

server.listen(Number(process.env.PORT ?? 3000), () => {
  const address = server.address();
  if (address && typeof address === "object") console.log("Twiggy Genie listening on http://localhost:" + address.port);
});
import { planSearch, requestedDishList } from "./genie.js";
