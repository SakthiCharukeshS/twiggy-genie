import http from "node:http";
import crypto from "node:crypto";
import { loadCatalog, allowedDish, type Profile, type User } from "./domain.js";
import { loadState, saveState, type PersistedState } from "./store.js";

const catalog = await loadCatalog();
const users = new Map<string, User>();
const carts = new Map<string, { dishId:string; quantity:number }[]>();
const previews = new Map<string, { userId:string; cartKey:string; total:number; expires:number; used:boolean }>();
const orders = new Map<string, { order_id:string; userId:string; status:string; items:unknown[]; createdAt:string; events:{status:string;at:string}[] }>();
const groups = new Map<string, { id:string; hostId:string; members:string[]; expires:number }>();
const persisted = await loadState();
for (const u of persisted.users) users.set(u.token, u);
for (const c of persisted.carts) carts.set(c.userId, c.items);
for (const p of persisted.previews) previews.set(p.id, p);
for (const o of persisted.orders) orders.set(o.order_id, {...o, events:o.events ?? [{status:o.status,at:o.createdAt}]});
const persist = () => saveState({ users:[...users.values()], carts:[...carts].map(([userId,items])=>({userId,items})), previews:[...previews].map(([id,p])=>({id,...p})), orders:[...orders.values()] } as PersistedState);
const lifecycle = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
setInterval(() => { let changed=false; for (const order of orders.values()) { const age=Date.now()-Date.parse(order.createdAt); const next=Math.min(Math.floor(age/15000), lifecycle.length-1); const status=lifecycle[next]; if(order.status!==status && order.status!=="CANCELLED") { order.status=status; order.events.push({status,at:new Date().toISOString()}); changed=true; } } if(changed) void persist(); }, 5000).unref();
const json = (res:http.ServerResponse, status:number, body:unknown) => { res.writeHead(status,{"content-type":"application/json"}); res.end(JSON.stringify(body)); };
const body = async (req:http.IncomingMessage) => { let s=""; for await (const c of req) s+=c; return s ? JSON.parse(s) : {}; };
const auth = (req:http.IncomingMessage) => users.get((req.headers.authorization ?? "").replace(/^Bearer\s+/i,""));
function toolList() { return ["search_restaurants","get_menu","add_to_cart","view_cart","preview_order","place_order","track_order","cancel_order","suggest_dishes","create_group_order","join_group_order"]; }

const server = http.createServer(async (req,res) => {
  try {
    if (req.method === "GET" && req.url === "/") {
      res.writeHead(200,{"content-type":"text/html; charset=utf-8"});
      return res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Twiggy Genie</title><style>body{margin:0;background:#fff8e8;color:#173f32;font:16px system-ui}main{max-width:760px;margin:8vh auto;padding:32px}h1{font-size:48px;margin:0;color:#9d4b18}p{font-size:20px}.card{background:#f4e7c5;border-radius:20px;padding:24px;margin-top:24px}button{background:#173f32;color:white;border:0;border-radius:12px;padding:14px 20px;font-size:16px}</style></head><body><main><div>🌿 TWIGGY GENIE</div><h1>Food that feels like home.</h1><p>Tell Genie what you’re craving. It will respect your diet, allergens, budget, and delivery time.</p><div class="card"><strong>Try saying:</strong><p>“I want something spicy under ₹300, vegetarian, no peanuts.”</p><button onclick="alert('Chat UI is the next milestone. The commerce and MCP foundation is live.')">Start ordering</button></div></main></body></html>`);
    }
    if (req.method === "GET" && req.url === "/app") {
      res.writeHead(200,{"content-type":"text/html; charset=utf-8"});
      return res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genie · Twiggy</title><style>body{margin:0;background:#fff8e8;color:#173f32;font:15px system-ui}header{padding:18px 24px;border-bottom:1px solid #ead9b5;background:#fffdf6;display:flex;justify-content:space-between}main{max-width:1100px;margin:24px auto;display:grid;grid-template-columns:1fr 330px;gap:20px;padding:0 16px}.panel{background:#fffdf6;border:1px solid #ead9b5;border-radius:18px;padding:20px;box-shadow:0 8px 24px #8c5a1512}#messages{min-height:380px}.msg{padding:12px 14px;border-radius:14px;margin:10px 0;max-width:80%}.bot{background:#f3e8ca}.user{background:#173f32;color:#fff;margin-left:auto}input{width:calc(100% - 100px);padding:14px;border:1px solid #d7c396;border-radius:10px}button{background:#d86e22;color:#fff;border:0;border-radius:10px;padding:14px 18px;font-weight:700}.composer{display:flex;gap:8px;margin-top:16px}.tool{font-size:12px;color:#80663d;margin:8px 0}.cartline{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #eee0c2}@media(max-width:700px){main{display:block}.panel+ .panel{margin-top:16px}}</style></head><body><header><strong>🌿 Twiggy Genie</strong><span>South Indian café mode · Bengaluru</span></header><main><section class="panel"><div id="messages"><div class="msg bot">Vanakkam! Tell me what you’re craving. I’ll check diet, allergens, price, and ETA before adding anything.</div></div><div id="tools"></div><div class="composer"><input id="q" placeholder="Try: vegetarian dosa under ₹300, no peanuts"><button onclick="ask()">Send</button></div></section><aside class="panel"><h2>🧺 Live cart</h2><div id="cart">Your cart is empty.</div><hr><button onclick="preview()">Review order</button></aside></main><script>
let token,cart=[]; const $=id=>document.getElementById(id); const say=(text,who='bot')=>{$('messages').insertAdjacentHTML('beforeend','<div class="msg '+who+'">'+text+'</div>');$('messages').scrollTop=99999}; const call=async(name,arguments={})=>{const r=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name,arguments}})});const x=await r.json();if(x.error)throw Error(x.error.message);return JSON.parse(x.result.content[0].text)};
async function init(){const r=await fetch('/api/eval/token',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({diet:'veg',allergens:['peanut'],city:'Bengaluru',budget:500})});token=(await r.json()).token} init();
async function ask(){const text=$('q').value.trim();if(!text)return;$('q').value='';say(text,'user');$('tools').innerHTML='<div class="tool">⏳ Checking Twiggy’s catalogue…</div>';try{const max=(text.match(/₹?\s*(\\d+)/)||[])[1];const results=await call('search_restaurants',{city:'Bengaluru',max_price:max?Number(max):undefined});const dishes=results.flatMap(r=>r.dishes.map(d=>({...d,restaurant:r}))).slice(0,3);if(!dishes.length){say('I couldn’t find a matching open restaurant. Try a wider budget or a different dish.');return}say(dishes.map((d,i)=>(i+1)+'. <b>'+d.name+'</b> · ₹'+d.price+' · '+d.restaurant.name).join('<br>')+'<br><br>Reply with <b>add 1</b>, <b>add 2</b>, or <b>add 3</b>.');window.last=dishes}catch(e){say('I hit a safe error while searching. Please try again.');console.error(e)}}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&document.activeElement===$('q'))ask()});
document.addEventListener('click',async e=>{if(e.target.tagName==='BUTTON'&&e.target.textContent==='Send')return});
const oldAsk=ask; ask=async function(){const text=$('q').value.trim();const m=text.match(/^add\\s+([123])$/i);if(m&&window.last){$('q').value='';say(text,'user');const d=window.last[Number(m[1])-1];try{await call('add_to_cart',{dish_id:d.id,quantity:1});cart.push(d);$('cart').innerHTML=cart.map(x=>'<div class="cartline"><span>'+x.name+'</span><span>₹'+x.price+'</span></div>').join('');say('Added '+d.name+'. Your cart is visible on the right.')}catch(e){say(e.message)}return}return oldAsk()};
async function preview(){if(!cart.length){say('Your cart is empty. Tell me what you want first.');return}const p=await call('preview_order');say('Your preview is ₹'+p.total+'. Please confirm the exact total before I place it.');}
</script></body></html>`);
    }
    if (req.method === "POST" && req.url === "/api/eval/token") {
      const p = await body(req) as Partial<Profile>; const profile:Profile = { diet:(p.diet ?? "veg") as Profile["diet"], allergens:p.allergens ?? [], city:p.city ?? "Bengaluru", budget:p.budget ?? 500 };
      if (!["veg","jain","eggetarian","nonveg"].includes(profile.diet)) return json(res,400,{error:"invalid diet"});
      const token=crypto.randomBytes(24).toString("hex"), user={id:crypto.randomUUID(),token,profile}; users.set(token,user); carts.set(user.id,[]); await persist(); return json(res,201,{token});
    }
    const user=auth(req); if (!user) return json(res,401,{error:"Bearer token required"});
    if (req.method === "POST" && req.url === "/mcp") {
      const b=await body(req); if (b.method === "tools/list") return json(res,200,{jsonrpc:"2.0",id:b.id,result:{tools:toolList().map(name=>({name,description:`Twiggy ${name}`,inputSchema:{type:"object"}}))}});
      if (b.method === "tools/call") { const name=b.params?.name; const a=b.params?.arguments ?? {}; return json(res,200,{jsonrpc:"2.0",id:b.id,result:{content:[{type:"text",text:JSON.stringify(await callTool(name,a,user))}]}}); }
      return json(res,200,{jsonrpc:"2.0",id:b.id,result:{protocolVersion:"2025-11-25",capabilities:{tools:{}}}});
    }
    json(res,404,{error:"not found"});
  } catch (e) { json(res,500,{error:e instanceof Error ? e.message : "internal error"}); }
});

async function callTool(name:string,a:any,user:User):Promise<unknown> {
  const own=carts.get(user.id)!;
  if(name==="search_restaurants") { const city=a.city ?? user.profile.city; return catalog.restaurants.filter(r=>r.city===city && r.is_open).map(r=>({id:r.id,name:r.name,city:r.city,cuisine:r.cuisine,rating:r.rating,price_band:r.price_band,dishes:catalog.dishes.filter(d=>d.restaurant_id===r.id && allowedDish(d,user.profile,a.allergens) && (!a.max_price || d.price<=a.max_price) && (!a.min_rating || d.rating>=a.min_rating)).slice(0,5)})).filter(r=>r.dishes.length); }
  if(name==="suggest_dishes") { const hour=new Date().getHours(); const mood=a.weather?.toLowerCase().includes("rain")?"comforting":hour<11?"breakfast":hour<17?"lunch":"dinner"; const city=a.city??user.profile.city; const dishes=catalog.dishes.filter(d=>allowedDish(d,user.profile)&&d.price<=user.profile.budget&&catalog.restaurants.some(r=>r.id===d.restaurant_id&&r.city===city&&r.is_open)).sort((x,y)=>y.rating-x.rating).slice(0,5); return {reason:`${mood} suggestions for ${city}`,dishes}; }
  if(name==="get_menu") { const r=catalog.restaurants.find(x=>x.id===a.restaurant_id); if(!r) throw Error("restaurant not found"); return {restaurant:r,dishes:catalog.dishes.filter(d=>d.restaurant_id===r.id && allowedDish(d,user.profile))}; }
  if(name==="add_to_cart") { const d=catalog.dishes.find(x=>x.id===a.dish_id), r=d&&catalog.restaurants.find(x=>x.id===d.restaurant_id); if(!d||!r||!r.is_open||!allowedDish(d,user.profile)) throw Error("dish is unavailable for this profile"); const existingRestaurant=own[0]&&catalog.dishes.find(x=>x.id===own[0].dishId)?.restaurant_id; if(existingRestaurant&&existingRestaurant!==d.restaurant_id) throw Error("a cart can contain items from one restaurant only"); const item=own.find(x=>x.dishId===d.id); if(item)item.quantity+=a.quantity??1; else own.push({dishId:d.id,quantity:a.quantity??1}); await persist(); return own; }
  if(name==="view_cart") return own;
  if(name==="create_group_order") { const id=crypto.randomUUID(); groups.set(id,{id,hostId:user.id,members:[user.id],expires:Date.now()+86400000}); await persist(); return {group_id:id,invite_link:`/group/${id}`,expires_in_hours:24}; }
  if(name==="join_group_order") { const g=groups.get(a.group_id); if(!g||g.expires<Date.now()) throw Error("group invite expired"); if(!g.members.includes(user.id))g.members.push(user.id); await persist(); return {group_id:g.id,member_count:g.members.length}; }
  if(name==="preview_order") { const items=own.map(i=>({ ...i,dish:catalog.dishes.find(d=>d.id===i.dishId)})); const total=items.reduce((n,i)=>n+(i.dish?.price??0)*i.quantity,0); const confirmation_id=crypto.randomUUID(); previews.set(confirmation_id,{userId:user.id,cartKey:JSON.stringify(own),total,expires:Date.now()+600000,used:false}); await persist(); return {confirmation_id,total,items,requires_budget_approval:total>user.profile.budget,requires_high_value_approval:total>2000,expires_in_seconds:600}; }
  if(name==="place_order") { const p=previews.get(a.confirmation_id); if(!p||p.used||p.userId!==user.id||p.expires<Date.now()||p.cartKey!==JSON.stringify(own)||!a.approved||(p.total>user.profile.budget&&!a.budget_approved)||(p.total>2000&&!a.high_value_approved)) throw Error("valid explicit confirmation and budget approval required"); p.used=true; const order_id=crypto.randomUUID(); const createdAt=new Date().toISOString(); const order={order_id,userId:user.id,status:"PLACED",items:own.map(i=>({...i})),createdAt,events:[{status:"PLACED",at:createdAt}]}; orders.set(order_id,order); carts.set(user.id,[]); await persist(); return order; }
  if(name==="track_order") { const o=orders.get(a.order_id); if(!o||o.userId!==user.id) throw Error("order not found"); return o; }
  if(name==="cancel_order") { const o=orders.get(a.order_id); if(!o||o.userId!==user.id) throw Error("order not found"); if(o.status!=="PLACED") throw Error("order can no longer be cancelled"); o.status="CANCELLED"; return o; }
  throw Error("unknown tool");
}

server.listen(Number(process.env.PORT ?? 3000),()=>console.log(`Twiggy Genie listening on http://localhost:${process.env.PORT ?? 3000}`));
