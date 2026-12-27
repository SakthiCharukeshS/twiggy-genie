import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { accountSmoke } from "./account-smoke.mjs";
import { checkoutSmoke } from "./mcp-checkout-smoke.mjs";
import { bonusSmoke } from "./bonus-smoke.mjs";

test("Genie and SDK share cart, approvals, receipts and restart history", {timeout:45000}, async t => {
  const dir = await mkdtemp(join(tmpdir(),"twiggy-test-"));
  let child, base;
  async function boot() {
    const entry = process.env.TEST_COMPILED === "1" ? ["dist/server.js"] : ["--import","tsx","src/server.ts"];
    child = spawn(process.execPath,entry,{env:{...process.env,PORT:"0",STATE_FILE:join(dir,"state.json")},stdio:["ignore","pipe","inherit"]});
    const [message] = await Promise.race([once(child.stdout,"data"), once(child,"exit").then(()=>{throw Error("Service exited during startup")})]);
    base = String(message).trim().match(/http:\/\/localhost:\d+/)[0].replace("localhost","127.0.0.1");
  }
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode) return;
    const done = once(child,"exit"); child.kill(); await done;
  }
  t.after(stop);
  await boot();
  await accountSmoke(base);
  await checkoutSmoke(base);
  await bonusSmoke(base);
  assert.equal((await fetch(base+"/healthz")).status,200);
  const stylesheet = await fetch(base+"/cafe.css");
  assert.match(stylesheet.headers.get("content-type"),/^text\/css/);
  assert.match(await stylesheet.text(),/\.dish-card/);
  const scene = await fetch(base+"/cafe-hall-evening.webp");
  assert.equal(scene.headers.get("content-type"),"image/webp");
  assert.ok((await scene.arrayBuffer()).byteLength > 1000);
  const waiter = await fetch(base+"/waiter.svg");
  assert.match(waiter.headers.get("content-type"),/image\/svg\+xml/);
  assert.match(await waiter.text(),/Café waiter taking an order/);
  const cafeScript = await fetch(base+"/cafe.js");
  assert.match(cafeScript.headers.get("content-type"),/javascript/);
  assert.match(await cafeScript.text(),/static/);
  const app = await (await fetch(base+"/app")).text();
  for (const photo of ["dosa","idli","biryani","dhokla"]) {
    assert.equal((await fetch(base+"/photo-"+photo+".webp")).status,200);
  }
  const entrance = await (await fetch(base+"/")).text();
  assert.match(entrance,/id="signin-modal"/);
  assert.match(entrance,/id="signin-form"/);
  const catalog = await (await fetch(base+"/api/catalog")).json();
  assert.equal(catalog.dishes.length,3000);
  assert.equal(catalog.restaurants.length,120);
  assert.ok(catalog.restaurants.every(restaurant => !("description" in restaurant)));
  for (const [path,css] of [["/menu?q=dosa","catalog-page"],["/restaurant?id=R001","catalog-page"],["/checkout","checkout-page"]]) {
    const page = await fetch(base+path);
    assert.equal(page.status,200);
    assert.ok((await page.text()).includes('class="journey '+css+'"'));
  }
  assert.match(await (await fetch(base+"/signin")).text(),/signin-form/);
  assert.match(await (await fetch(base+"/credits")).text(),/Creative Commons/);
  assert.equal((await fetch(base+"/signin.js")).status,200);
  for (const id of ["q","results","cart","checkout","account","group-panel","voice-status","tools"]) {
    assert.ok(app.includes('id="'+id+'"'),id);
  }
  for (const [payload,status] of [["{",400],["[]",400],['{"budget":-1}',400],["x".repeat(65537),413]]) {
    const response = await fetch(base+"/api/eval/token",{method:"POST",body:payload});
    assert.equal(response.status,status);
  }
  const crossOrigin = await fetch(base+"/api/eval/token",{method:"POST",headers:{origin:"https://example.invalid"},body:"{}"});
  assert.equal(crossOrigin.status,403);
  async function issue(budget=1) {
    const response = await fetch(base+"/api/eval/token",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({city:"Bengaluru",diet:"veg",allergens:["peanut"],budget})});
    assert.equal(response.status,201); return (await response.json()).token;
  }
  async function connect(token) {
    const client = new Client({name:"checkout-test",version:"1"});
    await client.connect(new StreamableHTTPClientTransport(new URL(base+"/mcp"),{requestInit:{headers:{Authorization:"Bearer "+token}}}));
    t.after(()=>client.close());
    return client;
  }
  const ownerToken = await issue(), guestToken = await issue();
  let owner = await connect(ownerToken), guest = await connect(guestToken);
  const invoke = (client,name,args={}) => client.callTool({name,arguments:args});
  async function ok(client,name,args) {
    const result = await invoke(client,name,args); assert.ok(!result.isError,result.content[0].text);
    return JSON.parse(result.content[0].text);
  }
  const tools = (await owner.listTools()).tools.map(tool=>tool.name);
  for (const name of ["search_restaurants","get_menu","add_to_cart","view_cart","preview_order","place_order","track_order","cancel_order"]) assert.ok(tools.includes(name));
  assert.equal((await invoke(owner,"preview_order")).isError,true);
  const fixtureMenu = await ok(owner,"get_menu",{restaurant_id:"R007"});
  assert.equal(fixtureMenu.restaurant.id,"R007");
  assert.equal("description" in fixtureMenu.restaurant,false);
  assert.deepEqual(await ok(owner,"search_restaurants",{restaurant_name:"Spice House 7"}),[]);
  const unrestrictedResponse = await fetch(base+"/api/eval/token",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({city:"Bengaluru",diet:"nonveg",allergens:[],budget:500})
  });
  assert.equal(unrestrictedResponse.status,201);
  const unrestrictedToken = (await unrestrictedResponse.json()).token;
  const unrestricted = await connect(unrestrictedToken);
  const mixedRestaurant = catalog.restaurants.find(r=>r.city==="Bengaluru" && r.is_open &&
    catalog.dishes.some(d=>d.restaurant_id===r.id && d.veg_type==="veg") &&
    catalog.dishes.some(d=>d.restaurant_id===r.id && d.veg_type==="nonveg"));
  const vegetarian = catalog.dishes.find(d=>d.restaurant_id===mixedRestaurant.id && d.veg_type==="veg");
  const meat = catalog.dishes.find(d=>d.restaurant_id===mixedRestaurant.id && d.veg_type==="nonveg");
  const scopedResponse = await fetch(base+"/api/genie/search",{
    method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+unrestrictedToken},
    body:JSON.stringify({text:"vegetarian food no peanuts",restaurant_id:mixedRestaurant.id})
  });
  assert.equal(scopedResponse.status,200);
  const scoped = await scopedResponse.json();
  assert.ok(scoped.rows.length);
  assert.ok(scoped.rows.every(row=>row.id===mixedRestaurant.id &&
    row.dishes.every(item=>item.veg_type==="veg" && !item.allergens.includes("peanut"))));
  assert.equal(scoped.constraints.diet,"veg");
  assert.ok(scoped.constraints.allergens.includes("peanut"));
  const wrongCity = catalog.restaurants.find(row=>row.city!=="Bengaluru" && row.is_open);
  const crossCityResponse = await fetch(base+"/api/genie/search",{
    method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+unrestrictedToken},
    body:JSON.stringify({text:"dosa",restaurant_id:wrongCity.id})
  });
  assert.equal(crossCityResponse.status,409);
  const crossCityDish = catalog.dishes.find(item=>item.restaurant_id===wrongCity.id);
  assert.equal((await invoke(unrestricted,"add_to_cart",{dish_id:crossCityDish.id})).isError,true);
  const filtered = await ok(unrestricted,"search_restaurants",{restaurant_name:mixedRestaurant.name,diet:"veg"});
  assert.ok(filtered.length && filtered.every(r=>r.dishes.every(d=>d.veg_type==="veg")));
  assert.equal((await invoke(unrestricted,"add_to_cart",{dish_id:meat.id,diet:"veg"})).isError,true);
  await ok(unrestricted,"add_to_cart",{dish_id:vegetarian.id,diet:"veg"});
  assert.equal((await invoke(unrestricted,"replace_cart_item",{
    dish_id:vegetarian.id,replacement_id:meat.id})).isError,true);
  await ok(unrestricted,"set_cart_quantity",{dish_id:vegetarian.id,quantity:2});
  assert.deepEqual((await ok(unrestricted,"view_cart"))[0].requestedDiets,["veg"]);
  const [firstRestaurant] = await ok(owner,"search_restaurants");
  const dish = firstRestaurant.dishes[0];
  assert.equal(dish.eta.basis,"city_center");
  assert.ok(dish.eta.minutes >= dish.prep_minutes);
  assert.deepEqual(await ok(owner,"search_restaurants",{max_eta_minutes:1}),[]);
  const mild = await ok(owner,"search_restaurants",{max_spice_level:2});
  assert.ok(mild.length && mild.every(row=>row.dishes.every(item=>item.spice_level<=2)));
  const cuisineMatches = await ok(owner,"search_restaurants",{cuisine:firstRestaurant.cuisine});
  assert.ok(cuisineMatches.length && cuisineMatches.every(row=>row.cuisine===firstRestaurant.cuisine));
  const stream = await fetch(base+"/api/genie/search",{
    method:"POST",headers:{Authorization:"Bearer "+ownerToken,Accept:"application/x-ndjson","content-type":"application/json"},
    body:JSON.stringify({text:"dosa under 300"})
  });
  assert.match(stream.headers.get("content-type"),/ndjson/);
  assert.deepEqual((await stream.text()).trim().split("\n").map(line=>JSON.parse(line).type),
    ["tool","tool","result"]);
  const basketSearch = await fetch(base+"/api/genie/search",{
    method:"POST",headers:{Authorization:"Bearer "+await issue(500),"content-type":"application/json"},
    body:JSON.stringify({text:"Bro I need one Masala Dosa and one normal plain roast and paneer butter Masala please check then give me the prices"})
  }).then(response=>response.json());
  assert.deepEqual(basketSearch.groups.map(({name,quantity})=>[name,quantity]),
    [["masala dosa",1],["plain roast",1],["paneer butter masala",1]]);
  assert.ok(basketSearch.groups[0].rows.length);
  assert.deepEqual(basketSearch.groups[1].rows,[]);
  assert.ok(basketSearch.groups[2].rows.length);
  const substitute = firstRestaurant.dishes.find(candidate=>candidate.id !== dish.id);
  assert.ok(substitute);
  const restrictedSearch = await fetch(base+"/api/genie/search",{
    method:"POST",headers:{Authorization:"Bearer "+ownerToken,"content-type":"application/json"},
    body:JSON.stringify({text:"Bro can you add chettinad chicken to my cart",restaurant_id:firstRestaurant.id})
  }).then(response=>response.json());
  assert.deepEqual(restrictedSearch.rows,[]);
  assert.match(restrictedSearch.emptyMessage,/saved veg or allergen preferences block it/);
  await ok(guest,"add_to_cart",{dish_id:dish.id,quantity:2});
  const beforeSwap = await ok(guest,"preview_order");
  assert.equal((await invoke(guest,"replace_cart_item",{dish_id:dish.id,replacement_id:substitute.id,max_total:0})).isError,true);
  assert.equal((await ok(guest,"view_cart"))[0].dishId,dish.id);
  await ok(guest,"replace_cart_item",{dish_id:dish.id,replacement_id:substitute.id});
  const [replacement] = await ok(guest,"view_cart");
  assert.equal(replacement.dishId,substitute.id);
  assert.equal(replacement.quantity,2);
  assert.equal((await invoke(guest,"place_order",{confirmation_id:beforeSwap.confirmation_id,approved:true,budget_approved:true})).isError,true);
  await ok(guest,"set_cart_quantity",{dish_id:substitute.id,quantity:0});
  assert.equal((await invoke(guest,"add_to_cart",{dish_id:dish.id,quantity:2,max_total:dish.price})).isError,true);
  assert.deepEqual(await ok(guest,"view_cart"),[]);
  const payable = Math.round((dish.price * 1.05 + 30)*100)/100;
  assert.equal((await invoke(guest,"add_to_cart",{dish_id:dish.id,max_total:dish.price})).isError,true);
  await ok(guest,"add_to_cart",{dish_id:dish.id,max_total:payable});
  assert.equal((await invoke(guest,"set_cart_quantity",{dish_id:dish.id,quantity:2})).isError,true);
  assert.equal((await ok(guest,"view_cart"))[0].quantity,1);
  assert.equal((await ok(guest,"preview_order")).max_total,payable);
  await ok(guest,"set_cart_quantity",{dish_id:dish.id,quantity:0});
  await ok(guest,"add_to_cart",{dish_id:dish.id,quantity:Math.ceil(2001/dish.price)});
  const highValue = await ok(guest,"preview_order");
  assert.equal(highValue.requires_high_value_approval,true);
  assert.equal((await invoke(guest,"place_order",{confirmation_id:highValue.confirmation_id,
    approved:true,budget_approved:true})).isError,true);
  await ok(owner,"add_to_cart",{dish_id:dish.id,quantity:1});
  const stale = await ok(owner,"preview_order");
  await ok(owner,"set_cart_quantity",{dish_id:dish.id,quantity:2});
  await ok(owner,"set_cart_quantity",{dish_id:dish.id,quantity:1});
  await ok(owner,"add_to_cart",{dish_id:dish.id,quantity:1});
  const approve = id => ({confirmation_id:id,approved:true,budget_approved:true});
  assert.equal((await invoke(owner,"place_order",approve(stale.confirmation_id))).isError,true);
  assert.equal((await invoke(owner,"place_order",approve("invented"))).isError,true);
  const current = await ok(owner,"preview_order");
  assert.equal((await invoke(guest,"place_order",approve(current.confirmation_id))).isError,true);
  assert.equal((await invoke(owner,"place_order",{confirmation_id:current.confirmation_id,approved:true})).isError,true);

  // Run the actual served Genie module with minimal DOM and session adapters.
  // HTTP requests, SDK negotiation, persistence and order placement are real.
  const values = new Map([["twiggy.token",ownerToken]]);
  const elements = new Map();
  const element = id => {
    if (id === "tools") return {children:[],append(){}};
    if (!elements.has(id)) elements.set(id,{children:[],append(...nodes){this.children.push(...nodes);},addEventListener(){},value:"",textContent:""});
    return elements.get(id);
  };
  const window = {confirm:()=>true};
  const context = {window,crypto:globalThis.crypto,TextDecoder,URLSearchParams,
    location:{pathname:"/restaurant",search:"?id="+firstRestaurant.id},
    document:{getElementById:element,createElement:tag=>({tagName:tag,children:[],append(...nodes){this.children.push(...nodes);}})},
    sessionStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},
    fetch:(url,options)=>fetch(base+url,options)};
  const source = await (await fetch(base+"/client.js")).text();
  vm.runInNewContext(source,context);
  element("q").value = "make it two";
  await window.ask();
  assert.equal((await ok(owner,"view_cart"))[0].quantity,2);
  await window.preview();
  element("q").value = "no";
  await window.ask();
  assert.equal((await ok(owner,"view_cart"))[0].quantity,2);
  element("q").value = "make it three";
  await window.ask();
  assert.equal((await ok(owner,"view_cart"))[0].quantity,3);
  element("q").value = "make it two";
  await window.ask();
  assert.equal((await ok(owner,"view_cart"))[0].quantity,2);
  await window.preview();
  element("q").value="yes"; await window.ask();
  const order_id = values.get("twiggy.order"); assert.ok(order_id);
  assert.deepEqual(await ok(owner,"view_cart"),[]);
  // A polite voice transcript must search the chosen hotel's real menu,
  // return variants for confirmation, and leave the cart untouched.
  element("q").value = "Bro can you Add masala dosa To my cart";
  await window.ask();
  assert.deepEqual(await ok(owner,"view_cart"),[]);
  const requestedResults = element("results").children.filter(node=>node.className==="dish-card");
  assert.ok(requestedResults.some(node=>node.children[0].textContent.includes("Masala Dosa")));
  element("q").value = "add 1"; await window.ask();
  assert.match((await ok(owner,"view_cart"))[0].name,/Masala Dosa/);
  await ok(owner,"set_cart_quantity",{dish_id:(await ok(owner,"view_cart"))[0].dishId,quantity:0});
  element("q").value = "dosa"; await window.ask();
  const firstCard = element("results").children.find(node=>node.className==="dish-card");
  assert.ok(firstCard);
  const firstName = firstCard.children[0].textContent.replace(/^1\. /,"");
  element("q").value = "add " + firstName; await window.ask();
  const namedCart = await ok(owner,"view_cart");
  assert.equal(namedCart.length,1,JSON.stringify({firstName,messages:element("messages").children.map(node=>node.textContent)}));
  assert.equal(namedCart[0].dishId,firstRestaurant.dishes.find(item=>item.name===firstName).id);
  await ok(owner,"set_cart_quantity",{dish_id:namedCart[0].dishId,quantity:0});
  assert.equal((await invoke(owner,"place_order",approve(current.confirmation_id))).isError,true);
  await stop(); await boot();
  owner = await connect(ownerToken); guest = await connect(guestToken);
  const tracked = await ok(owner,"track_order",{order_id});
  assert.equal(tracked.items[0].quantity,2);
  assert.deepEqual(tracked.eta,dish.eta);
  assert.equal((await invoke(guest,"track_order",{order_id})).isError,true);
  assert.equal((await invoke(guest,"cancel_order",{order_id})).isError,true);
  await ok(owner,"cancel_order",{order_id});
  await stop(); await boot(); owner = await connect(ownerToken);
  assert.equal((await ok(owner,"track_order",{order_id})).events.at(-1).status,"CANCELLED");
});
