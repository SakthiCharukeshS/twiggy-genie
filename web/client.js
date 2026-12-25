const byId = id => document.getElementById(id);
let token, version, quote, choices = [], orderId = sessionStorage.getItem("twiggy.order");
const labels = new Map();
function estimateText(eta) {
  if (!eta) return "";
  return " · est. " + eta.minutes + " min" + (eta.basis === "city_center" ? " to city centre" : "");
}
let searchConstraints = {};
function say(text, who = "bot") {
  const line = document.createElement("p");
  line.className = "msg " + who;
  line.textContent = text;
  byId("messages").append(line);
}
async function rpc(method, params, notification = false) {
  const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: "Bearer " + token };
  if (version) headers["MCP-Protocol-Version"] = version;
  const response = await fetch("/mcp", { method: "POST", headers,
    body: JSON.stringify({jsonrpc:"2.0", ...(notification ? {} : {id:crypto.randomUUID()}), method, params}) });
  if (!response.ok) throw Error("Request failed (" + response.status + ")");
  if (notification) return;
  const message = await response.json();
  if (message.error) throw Error(message.error.message);
  return message.result;
}
async function tool(name, args = {}) {
  byId("tools").textContent = name;
  const result = await rpc("tools/call", {name, arguments:args});
  if (result.isError) throw Error(result.content[0].text);
  return JSON.parse(result.content[0].text);
}
async function refreshCart() {
  const items = await tool("view_cart");
  byId("cart").textContent = items.map(i => (labels.get(i.dishId) ?? i.dishId) + " × " + i.quantity).join(" · ") || "Your cart is empty.";
}
async function start() {
  token = sessionStorage.getItem("twiggy.token");
  if (token) {
    const existing = await fetch("/api/account/profile",{headers:{Authorization:"Bearer " + token}});
    if (existing.status === 401) {
      sessionStorage.removeItem("twiggy.token");
      sessionStorage.removeItem("twiggy.order");
      token = null;
    }
  }
  if (!token) {
    const r = await fetch("/api/eval/token",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({diet:"veg",allergens:["peanut"],city:"Bengaluru",budget:500})});
    if (!r.ok) throw Error("Could not start a demo session.");
    token = (await r.json()).token;
    sessionStorage.setItem("twiggy.token",token);
  }
  version = (await rpc("initialize",{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"genie-web",version:"1"}})).protocolVersion;
  await rpc("notifications/initialized",{},true);
  await refreshCart();
  window.dispatchEvent?.(new Event("twiggy-ready"));
}
async function preview() {
  quote = await tool("preview_order");
  const limits = quote.max_total == null ? "" : " Your spending limit is ₹" + quote.max_total + ".";
  const extra = quote.requires_high_value_approval ? " This order requires a second approval." : "";
  const delivery = [quote.delivery?.addressLabel,quote.delivery?.city].filter(Boolean).join(", ");
  say(quote.items.map(i => i.quantity + " × " + i.dish.name).join(", ") + ". Total ₹" + quote.total + estimateText(quote.eta) + "." +
    (delivery ? " Delivery: " + delivery + "." : "") + limits + extra + " Type confirm to approve this cart.");
}
async function ask() {
  const text = byId("q").value.trim();
  if (!text) return;
  byId("q").value = ""; say(text,"user");
  if (/^confirm$/i.test(text) && quote) {
    if (quote.requires_budget_approval && !window.confirm("Approve ₹" + quote.total + " above your default budget?")) return;
    if (quote.requires_high_value_approval && !window.confirm("Confirm this high-value order for ₹" + quote.total + "?")) return;
    const result = await tool("place_order",{confirmation_id:quote.confirmation_id,approved:true,budget_approved:quote.requires_budget_approval,high_value_approved:quote.requires_high_value_approval});
    orderId = result.order_id; sessionStorage.setItem("twiggy.order",orderId); quote = null;
    say("Order placed. Type track for delivery progress."); return refreshCart();
  }
  if (/^track$/i.test(text) && orderId) {
    const order = await tool("track_order",{order_id:orderId});
    const timeline = order.events.map(event => event.status.replaceAll("_"," ")).join(" → ");
    return say(timeline + (order.status === "DELIVERED" || order.status === "CANCELLED" ? "" : estimateText(order.eta)));
  }
  if (/^(cancel|no|no thanks)$/i.test(text) && quote) {
    quote = null;
    return say("Checkout cancelled. Your cart is still available.");
  }
  if (/^(review|checkout)$/i.test(text)) return preview();
  const quantity = text.match(/^(?:make it|quantity|set quantity to)\s+(\d+|two|three|one)$/i);
  if (quantity) {
    const items = await tool("view_cart");
    if (items.length !== 1) return say("Which cart item should I change? Use the item ID and quantity.");
    const words = {one:1,two:2,three:3};
    const count = words[quantity[1].toLowerCase()] ?? Number(quantity[1]);
    await tool("set_cart_quantity",{dish_id:items[0].dishId,quantity:count});
    quote = null;
    await refreshCart();
    return say("Cart updated. Review again before ordering.");
  }
  const edit = text.match(/^set\s+(D\d+)\s+(\d+)$/i);
  if (edit) {
    await tool("set_cart_quantity",{dish_id:edit[1].toUpperCase(),quantity:Number(edit[2])});
    quote = null;
    await refreshCart();
    return say("Cart updated.");
  }
  const add = text.match(/^add\s+([1-3])$/i);
  if (add) {
    const dish = choices[Number(add[1])-1];
    if (!dish) return say("Search first and choose one of the listed dishes.");
    await tool("add_to_cart",{dish_id:dish.id,quantity:1,...searchConstraints}); quote = null;
    await refreshCart(); return say("Added " + dish.name + ".");
  }
  const response = await fetch("/api/genie/search", {
    method:"POST", headers:{"Content-Type":"application/json",Authorization:"Bearer " + token},
    body:JSON.stringify({text})
  });
  if (!response.ok) throw Error("Search failed.");
  const plan = await response.json();
  choices = [];
  searchConstraints = plan.constraints ?? {};
  if (plan.question) return say(plan.question);
  byId("tools").textContent = plan.tools.join(" · ");
  const rows = plan.rows;
  choices = rows.flatMap(row => row.dishes).slice(0,3);
  choices.forEach(d => labels.set(d.id,d.name));
  say(choices.map((d,i) => (i+1)+". "+d.name+" · ₹"+d.price+estimateText(d.eta)).join(" / ") || "No matching dishes.");
  if (choices.length) say("Type add followed by the item number.");
}
// Wait for negotiation before sending commerce requests. Both buttons read
// server state again after mutation so an external client can share the cart.
const ready = start();
const run = action => ready.then(action).catch(e => say(e.message));
window.ask = () => run(ask);
window.preview = () => run(preview);
byId("q").addEventListener("keydown", e => { if(e.key === "Enter") window.ask(); });
ready.catch(e => say(e.message));
