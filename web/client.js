const byId = id => document.getElementById(id);
const activeRestaurantId = () => {
  if (typeof location === "undefined") return undefined;
  const params = new URLSearchParams(location.search);
  return location.pathname === "/restaurant" ? params.get("id") ?? undefined :
    location.pathname === "/voice" ? params.get("restaurant") ?? undefined : undefined;
};

async function setupVoiceRestaurant() {
  const picker = byId("restaurant-picker"), context = byId("restaurant-context");
  const [catalogResponse, profileResponse] = await Promise.all([
    fetch("/api/catalog"),fetch("/api/account/profile",{headers:{Authorization:"Bearer " + token}})
  ]);
  if (!catalogResponse.ok || !profileResponse.ok) throw Error("Could not load restaurants. Refresh to try again.");
  const {restaurants} = await catalogResponse.json();
  const {profile} = await profileResponse.json();
  const selected = restaurants.find(restaurant=>restaurant.id===activeRestaurantId());
  const canOrder = selected?.is_open && selected.city===profile.city;
  byId("voice-order").disabled = !canOrder;
  byId("q").disabled = !canOrder;
  if (selected) {
    context.hidden = false;
    context.textContent = selected.name + " · " + selected.cuisine + " · " + selected.city + ". ";
    const link = document.createElement("a");
    link.href = "/restaurant?id=" + encodeURIComponent(selected.id);
    link.textContent = "View this menu →";
    context.append(link);
    byId("counter-title").textContent = "Order from " + selected.name;
    byId("voice-status").textContent = canOrder ? "Tap the mic, speak your order, then tap again." :
      selected.city !== profile.city ? "Set your delivery city to " + selected.city + " before ordering here." :
        "This restaurant is closed. Choose another kitchen.";
    if (canOrder) return;
  }
  byId("counter-title").textContent = "Choose a restaurant first";
  picker.hidden = false;
  const heading = document.createElement("p");
  heading.textContent = "Open kitchens in " + profile.city + ":";
  picker.append(heading);
  for (const restaurant of restaurants.filter(row=>row.city===profile.city && row.is_open)
    .sort((a,b)=>b.rating-a.rating).slice(0,8)) {
    const link = document.createElement("a");
    link.href = "/voice?restaurant=" + encodeURIComponent(restaurant.id);
    link.textContent = restaurant.name + " · " + restaurant.cuisine + " · ★ " + restaurant.rating;
    picker.append(link);
  }
  const more = document.createElement("a");
  more.href = "/menu?city=" + encodeURIComponent(profile.city) + "&mode=restaurants";
  more.textContent = "Browse all restaurants →";
  picker.append(more);
  if (!selected) byId("voice-status").textContent = "Choose a restaurant above before speaking.";
}

window.addEventListener?.("twiggy-ready", async () => {
  const form = byId("browse-form");
  const path = location.pathname;
  if (path === "/voice") {
    try { await setupVoiceRestaurant(); }
    catch (error) { byId("voice-status").textContent = error.message; byId("voice-order").disabled = true; }
    return;
  }
  if (path === "/orders") {
    const panel = byId("checkout");
    const response = await fetch("/api/orders",{headers:{Authorization:"Bearer " + token}});
    if (!response.ok) { panel.textContent = "Could not load your orders. Refresh to try again."; return; }
    const history = await response.json();
    panel.textContent = history.length ? "" : "Your first order is waiting. Browse the menu to begin.";
    for (const order of history.reverse()) {
      const card = document.createElement("article");
      card.className = "browse-card";
      const heading = document.createElement("h3");
      heading.textContent = order.status.replaceAll("_"," ");
      const detail = document.createElement("p");
      detail.textContent = new Date(order.createdAt).toLocaleString() + " · " + order.items.map(item => item.quantity + " × " + item.name).join(", ");
      card.append(heading,detail,button("Track this order",async () => { orderId = order.order_id; await track(); }));
      panel.append(card);
    }
    return;
  }
  if (!form || !["/app", "/menu", "/restaurant", "/checkout"].includes(path)) return;
  if (path === "/checkout") {
    if (!cart.length && orderId) {
      await track();
      return;
    }
    try { await preview(); }
    catch (error) { byId("checkout").textContent = error.message; }
    return;
  }
  const params = new URLSearchParams(location.search);
  const collection = params.get("cuisine") || params.get("q");
  if (collection) byId("browse-title").textContent = collection + " · Collection";
  const list = byId("browse-list"), status = byId("browse-status");
  for (const field of form.elements) {
    if (field.type === "checkbox") field.checked = params.has(field.name);
    else if (field.name && params.has(field.name)) field.value = params.get(field.name);
  }
  try {
    const response = await fetch("/api/catalog");
    if (!response.ok) throw Error("Could not load the menu. Please refresh to try again.");
    const {restaurants, dishes} = await response.json();
    if (path === "/app") {
      document.body.classList.add("discovery-page");
      const collections = document.querySelector(".collection-strip");
      collections.replaceChildren();
      const foods = [["Dosa","dosa"],["Idli","idli"],["Biryani","biryani"],["Dhokla","dhokla"],["Samosa","samosa"],["Gulab jamun","gulab"],["Paneer tikka","paneer"],["Dal makhani","dal"],["Pav bhaji","pav"],["Chole bhature","chole"],["Medu vada","vada"],["Fish curry","fish"],["Naan","naan"],["Lemon rice","rice"],["Rasmalai","rasmalai"],["Chocolate brownie","brownie"],["Paratha","paratha"],["Bread & curry","bread-curry"]];
      for (const [name,key] of foods) {
        const link = document.createElement("a");
        link.href = "/menu?q=" + encodeURIComponent(name === "Bread & curry" ? "naan" : name);
        const image = document.createElement("img");
        image.src = "/photo-" + key + ".webp";
        image.alt = name;
        image.loading = "lazy";
        link.append(image,document.createTextNode(name));
        collections.append(link);
      }
      byId("browse-title").textContent = "What are you craving today?";
      const ranked = [...restaurants].filter(restaurant => restaurant.is_open).sort((a,b) => b.rating-a.rating);
      const best = ranked.filter((restaurant,index) => ranked.findIndex(other => other.city === restaurant.city) === index);
      for (const city of ["Mumbai","Bengaluru"]) {
        const extra = ranked.find(restaurant => restaurant.city === city && !best.includes(restaurant));
        if (extra) best.push(extra);
      }
      const collectionHeading = document.createElement("h2");
      collectionHeading.className = "collection-heading";
      collectionHeading.textContent = "Find your next favourite";
      collections.before(collectionHeading);
      const heading = document.createElement("h2");
      heading.textContent = "Well-loved kitchens";
      list.before(heading);
      for (const restaurant of best) {
        const link = document.createElement("a");
        link.className = "browse-card kitchen-card";
        const photoKey = best.indexOf(restaurant) >= 6 ? restaurant.city + "-extra" : restaurant.city;
        link.style.backgroundImage = 'linear-gradient(0deg,rgba(24,13,7,.95),rgba(24,13,7,.15)),url("/photo-' + photoKey + '.webp")';
        link.href = "/restaurant?id=" + restaurant.id;
        const title = document.createElement("h3");
        title.textContent = restaurant.name;
        const detail = document.createElement("p");
        detail.textContent = restaurant.cuisine + " · " + restaurant.city + " · ★ " + restaurant.rating;
        link.append(title,detail);
        list.append(link);
      }
      const cities = document.createElement("nav");
      cities.className = "city-links";
      cities.setAttribute("aria-label","Order by city");
      for (const city of [...new Set(restaurants.map(restaurant => restaurant.city))]) {
        const link = document.createElement("a");
        link.href = "/menu?city=" + encodeURIComponent(city);
        link.textContent = "📍 " + city;
        cities.append(link);
      }
      list.after(cities);
      return;
    }
    const selected = restaurants.find(r => r.id === params.get("id"));
    if (path === "/restaurant" && !selected) throw Error("Restaurant not found.");
    let deliveryProfile = null;
    if (selected) {
      document.body.classList.add("restaurant-page");
      form.hidden = true;
      byId("browse-title").textContent = selected.name + " · Menu";
      byId("counter-title").textContent = "Order from " + selected.name;
      const detail = document.createElement("p");
      detail.className = "restaurant-summary";
      detail.textContent = selected.cuisine + " · " + selected.city + " · ★ " + selected.rating + " · " + (selected.is_open ? "Open" : "Closed") + " · " + selected.open_hours;
      byId("browse-title").after(detail);
      detail.after(document.querySelector(".counter"));
      byId("restaurant-context").hidden = false;
      byId("restaurant-context").textContent = "Genie searches only " + selected.name + "'s menu. Review matches and the total before checkout.";
      const profileResponse = await fetch("/api/account/profile",{headers:{Authorization:"Bearer " + token}});
      deliveryProfile = profileResponse.ok ? (await profileResponse.json()).profile : null;
      if (deliveryProfile) {
        const preference = document.createElement("p");
        preference.className = "restaurant-preference";
        preference.textContent = "Ordering preferences: " + deliveryProfile.diet +
          (deliveryProfile.allergens.length ? " · avoid " + deliveryProfile.allergens.join(", ") : "") + ". ";
        const editLink = document.createElement("a");
        editLink.href = "/profile";
        editLink.textContent = "Edit preferences or delivery city →";
        preference.append(editLink);
        byId("restaurant-context").after(preference);
      }
      if (!selected.is_open || deliveryProfile?.city !== selected.city) {
        byId("voice-order").disabled = true;
        byId("q").disabled = true;
        byId("restaurant-context").textContent = selected.is_open
          ? "Delivery is set to " + (deliveryProfile?.city ?? "another city") + ". Set it to " + selected.city + " before ordering here."
          : "This restaurant is closed. Choose another kitchen.";
      }
      byId("q").placeholder = "Try: two masala dosas, no peanuts";
      const voiceEntry = document.querySelector(".voice-entry");
      voiceEntry.href = "/voice?restaurant=" + encodeURIComponent(selected.id);
      voiceEntry.textContent = "🎙 Open " + selected.name + " voice ordering";
      document.querySelector(".quick-picks").hidden = true;
      const search = document.createElement("input");
      search.type = "search";
      search.placeholder = "Search this restaurant’s menu";
      search.setAttribute("aria-label","Search this restaurant’s menu");
      const categories = document.createElement("nav");
      categories.className = "menu-categories";
      categories.setAttribute("aria-label","Menu categories");
      let category = "";
      const filterMenu = () => {
        const query = search.value.trim().toLowerCase();
        for (const card of list.querySelectorAll(".browse-card")) {
          card.hidden = !card.textContent.toLowerCase().includes(query) || Boolean(category && card.dataset.diet !== category);
        }
        for (const section of list.querySelectorAll(".menu-section")) {
          section.hidden = ![...section.querySelectorAll(".browse-card")].some(card => !card.hidden);
        }
      };
      for (const [label,value] of [["All dishes",""],["Vegetarian","veg"],["Egg","egg"],["Non-vegetarian","nonveg"]]) {
        const control = document.createElement("button");
        control.type = "button";
        control.textContent = label;
        control.onclick = () => { category = value; filterMenu(); };
        categories.append(control);
      }
      search.addEventListener("input",filterMenu);
      list.before(categories,search);
    }
    const words = (params.get("q") ?? "").toLowerCase().trim().split(/\s+/).filter(Boolean);
    const matches = name => words.every(word => name.toLowerCase().includes(word));
    const cities = restaurants.filter(r => selected ? r.id === selected.id :
      (!params.get("city") || r.city === params.get("city")) &&
      (!params.get("cuisine") || r.cuisine.toLowerCase().includes(params.get("cuisine").toLowerCase())) &&
      (!params.has("open") || r.is_open));
    const owners = new Map(cities.map(r => [r.id,r]));
    const filtered = dishes.filter(d => owners.has(d.restaurant_id) &&
      matches(d.name) &&
      (!params.get("price") || d.price <= Number(params.get("price"))) &&
      (!params.get("diet") || (params.get("diet") === "jain" ? d.jain_friendly : d.veg_type === params.get("diet"))));
    const showDishes = selected || (params.get("mode") !== "restaurants" && (words.length || params.get("price") || params.get("diet")));
    const rows = showDishes ? filtered : cities.filter(r => matches(r.name));
    status.textContent = rows.length ? rows.length + (showDishes ? " dishes" : " restaurants") : "No matches. Try a different dish or loosen a filter.";
    let offset = 0;
    const more = document.createElement("button");
    more.textContent = "Show more";
    const render = () => {
      for (const row of rows.slice(offset, offset + 24)) {
        const restaurant = showDishes ? owners.get(row.restaurant_id) : row;
        const card = document.createElement("article");
        card.className = "browse-card";
        if (showDishes) card.dataset.diet = row.veg_type;
        const heading = document.createElement("h3");
        heading.textContent = row.name;
        const detail = document.createElement("p");
        detail.textContent = showDishes ? "₹" + row.price + " · " + row.veg_type + " · " + restaurant.name + " · " + restaurant.city :
          restaurant.city + " · " + restaurant.cuisine + " · ★ " + restaurant.rating;
        const dishPhoto = "";
        if (dishPhoto) {
          const photo = document.createElement("img");
          photo.src = "/photo-" + dishPhoto + ".webp";
          photo.alt = dishPhoto + " · representative dish photo";
          photo.loading = "lazy";
          card.append(photo);
        }
        const marker = document.createElement("span");
        marker.className = "food-marker " + (showDishes ? row.veg_type : "kitchen");
        marker.textContent = showDishes ? (row.veg_type === "veg" ? "▣ Vegetarian" : row.veg_type === "egg" ? "▣ Contains egg" : "▣ Non-vegetarian") : "🍽 Kitchen";
        card.append(marker);
        card.append(heading, detail);
        if (!selected) {
          const link = document.createElement("a");
          link.href = "/restaurant?id=" + encodeURIComponent(restaurant.id);
          link.textContent = "View menu →";
          card.append(link);
        }
        if (showDishes) {
          const add = document.createElement("button");
          const profileBlocked = selected && deliveryProfile && (
            (deliveryProfile.diet === "veg" && row.veg_type !== "veg") ||
            (deliveryProfile.diet === "eggetarian" && row.veg_type === "nonveg") ||
            (deliveryProfile.diet === "jain" && (row.veg_type !== "veg" || !row.jain_friendly)) ||
            (deliveryProfile.allergens ?? []).some(allergen => row.allergens?.some(value => value.toLowerCase() === allergen.toLowerCase()))
          );
          add.textContent = !restaurant.is_open ? "Closed" : profileBlocked ? "Blocked by your preferences" : "Add to order note";
          add.disabled = !restaurant.is_open || Boolean(profileBlocked);
          add.onclick = async () => {
            add.disabled = true;
            try {
              if (group && !group.host) await tool("add_group_item", {group_id:group.group_id,dish_id:row.id,quantity:1});
              else await tool("add_to_cart", {dish_id:row.id,quantity:1});
              clearQuote();
              await refreshCart();
              status.textContent = "Added " + row.name + " to your order note.";
            } catch (error) { status.textContent = error.message; }
            finally { add.disabled = false; }
          };
          card.append(add);
        }
        list.append(card);
      }
      offset += 24;
      more.hidden = offset >= rows.length;
    };
    more.onclick = render;
    list.after(more);
    render();
    if (selected) while (offset < rows.length) render();
    if (selected) {
      const sections = new Map();
      const categoryFor = name => {
        if (/juice|lassi|coffee|tea\b|shake|lemonade/i.test(name)) return "Drinks";
        if (/gulab|rasmalai|brownie|ice cream|dessert|sweet/i.test(name)) return "Desserts";
        if (/samosa|tikka|pakora|vada|dhokla|chaat|salad|kebab/i.test(name)) return "Starters & snacks";
        if (/dosa|idli|upma|poori|puri|pongal/i.test(name)) return "Breakfast & tiffin";
        if (/naan|roti|paratha|kulcha|bread/i.test(name)) return "Breads";
        if (/thali|rice|biryani|pulao/i.test(name)) return "Lunch";
        return "Dinner";
      };
      const sectionNav = document.createElement("nav");
      sectionNav.className = "menu-section-nav";
      sectionNav.setAttribute("aria-label","Restaurant menu sections");
      for (const card of [...list.children]) {
        const categoryName = categoryFor(card.querySelector("h3").textContent);
        if (!sections.has(categoryName)) {
          const section = document.createElement("section");
          section.className = "menu-section";
          section.id = "menu-section-" + sections.size;
          const heading = document.createElement("h2");
          heading.textContent = categoryName;
          section.append(heading);
          sections.set(categoryName,section);
        }
        sections.get(categoryName).append(card);
      }
      for (const [name,section] of sections) {
        const link = document.createElement("a");
        link.href = "#" + section.id;
        link.textContent = name + " (" + section.querySelectorAll(".browse-card").length + ")";
        sectionNav.append(link);
      }
      list.replaceChildren(...sections.values());
      const layout = document.createElement("div");
      layout.className = "restaurant-menu-layout";
      list.before(layout);
      layout.append(sectionNav,list);
    }
  } catch (error) { status.textContent = error.message; }
});
let token, version, quote, choices = [], orderId = sessionStorage.getItem("twiggy.order");
const labels = new Map();
let cart = [], lastSearch = "", replacementId, selectedId;
let group;
let speakReplies = false;
let activeRecognition;
let microphoneStopped = false;
let voiceSubmitPending = false;
let microphoneStarting = false;
let lastSpokenReply = "Hello from Twiggy Genie. Your speaker test is working.";
function estimateText(eta) {
  if (!eta) return "";
  return " · est. " + eta.minutes + " min" + (eta.basis === "city_center" ? " to city centre" : "");
}
let searchConstraints = {};
let searchQuantity = 1;
function say(text, who = "bot") {
  const line = document.createElement("p");
  line.className = "msg " + who;
  line.textContent = text;
  const messages = byId("messages");
  messages.append(line);
  messages.scrollTop = messages.scrollHeight;
  if (who === "bot") {
    lastSpokenReply = text;
    if (speakReplies) speak(text);
    const waiter = document.querySelector?.(".waiter-avatar");
    if (waiter && /^(?:Added|Replaced)\b/.test(text)) {
      waiter.classList.add("is-done");
      window.setTimeout?.(() => waiter.classList.remove("is-done"),2200);
    }
  }
}
function speak(text) {
  const status = byId("playback-status");
  const engine = window.speechSynthesis;
  if (!engine) {
    status.textContent = "Speech playback is unavailable in this browser.";
    return;
  }
  const language = byId("voice-language").value;
  const voices = engine.getVoices?.() ?? [];
  const voice = voices.find(candidate=>candidate.lang.toLowerCase()===language.toLowerCase()) ??
    voices.find(candidate=>candidate.lang.split("-")[0]===language.split("-")[0]);
  const utterance = new SpeechSynthesisUtterance(text);
  // When the selected language is missing, let the installed default voice
  // speak the text instead of requesting an unavailable voice.
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }
  engine.cancel();
  status.textContent = "Starting speech playback…";
  const timer = setTimeout(()=>{
    if (status.textContent === "Starting speech playback…") {
      status.textContent = "Playback did not start. Try the speaker test in Chrome or Edge.";
    }
  },3500);
  utterance.onstart = () => { clearTimeout(timer); status.textContent = "Speaking…"; };
  utterance.onend = () => { clearTimeout(timer); status.textContent = "Playback finished."; };
  utterance.onerror = event => {
    clearTimeout(timer);
    if (event.error === "canceled" || event.error === "interrupted") return;
    status.textContent = "Speech playback failed (" + (event.error ?? "unknown") + "). Try Chrome or Edge with an installed voice.";
  };
  engine.speak(utterance);
}
function activity(name,state) {
  const line = document.createElement("div");
  line.textContent = name.replaceAll("_"," ") + " · " + state;
  const log = byId("tools");
  log.append(line);
  if (log.children?.length > 30) log.firstElementChild.remove();
}
function button(text,action) {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = text;
  control.addEventListener?.("click",() => run(action));
  return control;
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
  activity(name,"running");
  try {
    const result = await rpc("tools/call", {name, arguments:args});
    if (result.isError) throw Error(result.content[0].text);
    const data = JSON.parse(result.content[0].text);
    activity(name,"done");
    return data;
  } catch (error) {
    activity(name,"failed");
    throw error;
  }
}
async function refreshCart() {
  if (group) {
    try {
      group = await tool("view_group_cart",{group_id:group.group_id});
      cart = group.items;
    } catch {
      group = undefined;
      byId("group-status").textContent = "This shared cart has closed. Your personal cart is shown.";
      cart = await tool("view_cart");
    }
  } else cart = await tool("view_cart");
  const panel = byId("cart");
  panel.textContent = cart.length ? "" : "Your cart is empty.";
  for (const item of cart) {
    const line = document.createElement("div");
    line.className = "cartline";
    const name = item.name ?? labels.get(item.dishId) ?? item.dishId;
    const label = document.createElement("span");
    label.textContent = name + " × " + item.quantity;
    const price = document.createElement("strong");
    price.className = "cart-price";
    price.textContent = item.price == null ? "" : "₹" + (item.price * item.quantity).toFixed(2);
    line.append(price);
    if (group && !group.host) line.append?.(label);
    else line.append?.(label,
      button("−",()=>editQuantity(item.dishId,item.quantity-1)),
      button("+",()=>editQuantity(item.dishId,item.quantity+1)),
      button("Replace",()=>{
        if (document.body.classList?.contains("catalog-page")) {
          location.assign("/voice");
          return;
        }
        replacementId = item.dishId;
        choices = [];
        byId("results").textContent = "";
        say("What should replace " + name + "?");
      }));
    panel.append(line);
  }
  if (cart.every(item => Number.isFinite(item.price))) {
    const total = document.createElement("strong");
    total.className = "note-total";
    const response = await fetch("/api/cart/bill" + (group ? "?group=" + encodeURIComponent(group.group_id) : ""),{headers:{Authorization:"Bearer " + token}});
    if (!response.ok) throw Error("Could not calculate the final bill.");
    const billing = await response.json();
    const money = amount => "₹" + amount.toFixed(2);
    const bill = document.createElement("dl");
    bill.className = "cart-bill";
    for (const [label,amount] of [["Item total",money(billing.subtotal)],["Delivery fee",money(billing.delivery_fee)],["Platform fee",money(billing.platform_fee)],["Demo GST (5%)",money(billing.gst)]]) {
      const term = document.createElement("dt");
      const value = document.createElement("dd");
      term.textContent = label;
      value.textContent = amount;
      bill.append(term,value);
    }
    panel.append(bill);
    total.textContent = "Total   " + money(billing.total);
    panel.append(total);
    const note = document.createElement("small");
    note.className = "billing-note";
    note.textContent = "Simulated billing · ₹25 delivery + ₹5 platform fee + illustrative 5% GST on food.";
    panel.append(note);
  }
}
function clearQuote() {
  quote = null;
  byId("checkout").textContent = "";
}
async function editQuantity(dishId,count) {
  await tool("set_cart_quantity",{dish_id:dishId,quantity:count});
  selectedId = count ? dishId : undefined;
  clearQuote();
  await refreshCart();
  say("Cart updated. Review again before ordering.");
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
  showTracking();
  window.dispatchEvent?.(new Event("twiggy-ready"));
}
async function preview() {
  if (group && !group.host) return say("Only the group host can check out.");
  quote = await tool("preview_order");
  const limits = quote.max_total == null ? "" : " Your spending limit is ₹" + quote.max_total + ".";
  const extra = quote.requires_high_value_approval ? " This order requires a second approval." : "";
  const delivery = [quote.delivery?.addressLabel,quote.delivery?.city].filter(Boolean).join(", ");
  say(quote.items.map(i => i.quantity + " × " + i.dish.name).join(", ") + ". Total ₹" + quote.total + estimateText(quote.eta) + "." +
    (delivery ? " Delivery: " + delivery + "." : "") + limits + extra + " Type confirm to approve this cart.");
  const panel = byId("checkout");
  panel.textContent = "Review total ₹" + quote.total + estimateText(quote.eta) + (delivery ? " · " + delivery : "") + " · Simulated checkout, no payment collected.";
  panel.append(button("Confirm order",confirmOrder),button("Keep editing",cancelPreview));
}
async function confirmOrder() {
  if (!quote) return say("Review your cart first.");
  if (quote.requires_budget_approval && !window.confirm("Approve ₹" + quote.total + " above your default budget?")) return;
  if (quote.requires_high_value_approval && !window.confirm("Confirm this high-value order for ₹" + quote.total + "?")) return;
  const result = await tool("place_order",{confirmation_id:quote.confirmation_id,approved:true,
    budget_approved:quote.requires_budget_approval,high_value_approved:quote.requires_high_value_approval});
  orderId = result.order_id;
  if (group) {
    group = undefined;
    byId("group-status").textContent = "Group order placed. This invite is closed.";
  }
  sessionStorage.setItem("twiggy.order",orderId);
  replacementId = selectedId = undefined;
  clearQuote();
  showTracking();
  say("Order placed. Type track for delivery progress.");
  await refreshCart();
}
async function track() {
  if (!orderId) return say("Place an order to track it.");
  const order = await tool("track_order",{order_id:orderId});
  const timeline = order.events.map(event => event.status.replaceAll("_"," ")).join(" → ");
  const trackingPanel = byId("tracking");
  trackingPanel.textContent = "Order " + orderId + " · " + timeline +
    (["DELIVERED","CANCELLED"].includes(order.status) ? "" : estimateText(order.eta));
  trackingPanel.append(button("Refresh tracking",track));
  say(timeline + (order.status === "DELIVERED" || order.status === "CANCELLED" ? "" : estimateText(order.eta)));
}
function showTracking() {
  byId("tracking").textContent = "";
  if (orderId) byId("tracking").append(button("Track order",track));
}
function cancelPreview() {
  clearQuote();
  say("Checkout cancelled. Your cart is still available.");
}
async function ask() {
  const text = byId("q").value.trim();
  if (!text) return;
  byId("q").value = ""; say(text,"user");
  if (/^(?:confirm|yes|yes please|haan|haan order karo|order confirm karo)[.!]?$/i.test(text)) return confirmOrder();
  if (/^(?:track|order track karo|order kahan hai)[.!]?$/i.test(text)) return track();
  if (/^(?:cancel|no|no thanks|nahi|mat karo)[.!]?$/i.test(text) && quote) return cancelPreview();
  if (/^(?:review|checkout|checkout karo|cart dikhao|bill dikhao)[.!]?$/i.test(text)) return preview();
  const quantity = text.match(/^(?:make it|quantity|set quantity to)\s+(\d+|two|three|one)$/i) ??
    text.match(/^(ek|do|teen|chaar|\d+)\s+kar do$/i);
  if (quantity) {
    if (group && !group.host) return say("Ask the host to edit quantities in the shared cart.");
    const items = await tool("view_cart");
    const item = items.find(i=>i.dishId===selectedId) ?? (items.length === 1 ? items[0] : undefined);
    if (!item) return say("Which cart item should I change? Use its quantity buttons.");
    const words = {one:1,two:2,three:3,ek:1,do:2,teen:3,chaar:4};
    const count = words[quantity[1].toLowerCase()] ?? Number(quantity[1]);
    return editQuantity(item.dishId,count);
  }
  const edit = text.match(/^set\s+(D\d+)\s+(\d+)$/i);
  if (edit) {
    if (group && !group.host) return say("Ask the host to edit quantities in the shared cart.");
    return editQuantity(edit[1].toUpperCase(),Number(edit[2]));
  }
  const pick = text.match(/^(add|replace)\s+(1[0-2]|[1-9])$/i);
  if (pick) {
    if (pick[1].toLowerCase() === "replace" && !replacementId) return say("Select Replace beside a cart item first.");
    return choose(Number(pick[2])-1);
  }
  const named = choices.length && text.match(/^(?:add|choose|select)\s+(?:(one|two|three|four|\d+)\s+)?(.+?)(?:\s+(?:karo|please))?[.!]?$/i);
  if (named) {
    const normalized = value=>value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
    const name = normalized(named[2]);
    const exact = choices.map((dish,index)=>({dish,index})).filter(({dish})=>normalized(dish.name)===name);
    const candidates = exact.length ? exact : choices.map((dish,index)=>({dish,index}))
      .filter(({dish})=>normalized(dish.name).includes(name));
    if (candidates.length > 1) return say("I found several versions. Say add followed by the option number shown beside the dish.");
    if (candidates.length === 1) {
      const words = {one:1,two:2,three:3,four:4};
      const amount = named[1] ? words[named[1].toLowerCase()] ?? Number(named[1]) : undefined;
      if (amount !== undefined && (!Number.isInteger(amount) || amount < 1 || amount > 100)) return say("Choose between 1 and 100 portions.");
      return choose(candidates[0].index,amount);
    }
    // A different dish was requested mid-conversation; look it up in the
    // selected restaurant rather than rejecting a valid menu item.
    if (activeRestaurantId()) return search(named[2]);
    return say("I don't see that dish in these results. Tell me the dish name to search again.");
  }
  // Speech often wraps the dish in polite words. Strip those words and show
  // menu variants for explicit selection before any cart mutation.
  const spokenAdd = text.match(/^(?:(?:bro|hey|genie)[,\s]+)?(?:can you |could you |please )?(?:add|put|give me|get me|order)\s+(.+)$/i);
  if (spokenAdd && activeRestaurantId()) {
    const request = spokenAdd[1].replace(/\s+(?:to|in|into)\s+my\s+(?:cart|order)\s*[.!?]*$/i,"")
      .replace(/\s+please[.!?]*$/i,"").replace(/[.!?]+$/g,"").trim();
    if (!request) return say("Tell me which dish you want from this restaurant.");
    await search(request);
    if (choices.length) say("Choose the matching version by number or name, and I'll add it to your cart.");
    return;
  }
  const substitute = text.match(/^(?:replace|swap)\s+(.+?)\s+(?:with|for)\s+(.+)$/i);
  if (substitute) {
    if (group && !group.host) return say("Ask the host to replace a shared cart item.");
    const reference = substitute[1].replace(/^the\s+/i,"").toLowerCase();
    const relevant = reference === "it" ? [] : cart.filter(item=>item.name?.toLowerCase().includes(reference));
    const target = reference === "it" ? cart.find(item => item.dishId === selectedId) ??
      (cart.length === 1 ? cart[0] : undefined) : relevant.length === 1 ? relevant[0] : undefined;
    if (!target) return say("Which cart item should I replace? Use Replace beside that item.");
    replacementId = target.dishId;
    return search(substitute[2]);
  }
  if (/^cancel replacement$/i.test(text)) {
    replacementId = undefined;
    byId("results").textContent = "";
    choices = [];
    return say("Replacement cancelled.");
  }
  const refinement = /^(?:under|below|less than|budget|no |without |within |in \d+)/i.test(text);
  return search(refinement && lastSearch ? lastSearch + " " + text : text);
}

async function choose(index,requestedQuantity) {
  const dish = choices[index];
  if (!dish) return say("Choose one of the listed dishes.");
  if (replacementId) {
    await tool("replace_cart_item",{dish_id:replacementId,replacement_id:dish.id,...searchConstraints});
    replacementId = undefined;
    choices = [];
    byId("results").textContent = "";
    say("Replaced with " + dish.name + ".");
  } else {
    const quantity = requestedQuantity ?? dish.quantity ?? searchQuantity;
    await tool(group ? "add_group_item" : "add_to_cart",{dish_id:dish.id,quantity,
      ...searchConstraints,...(group ? {group_id:group.group_id} : {})});
    say("Added " + (quantity > 1 ? quantity + " × " : "") + dish.name + ".");
  }
  selectedId = dish.id;
  clearQuote();
  await refreshCart();
}

async function search(text) {
  if (typeof location !== "undefined" && location.pathname === "/voice" && !activeRestaurantId()) {
    return say("Choose a restaurant first, then tell me what you want from its menu.");
  }
  choices = [];
  byId("results").textContent = "";
  if (typeof location !== "undefined" && ["/voice","/restaurant"].includes(location.pathname)) {
    const trace = byId("tools").closest?.("details");
    if (trace) trace.open = true;
  }
  const response = await fetch("/api/genie/search", {
    method:"POST", headers:{"Content-Type":"application/json",Accept:"application/x-ndjson",Authorization:"Bearer " + token},
    body:JSON.stringify({text,group_id:group?.group_id,restaurant_id:activeRestaurantId()})
  });
  if (!response.ok) throw Error((await response.json().catch(()=>({}))).error ?? "Search failed.");
  if (!response.body) throw Error("Search failed.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", plan;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    buffer += decoder.decode(value,{stream:true});
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const event = JSON.parse(line);
      if (event.type === "tool") activity(event.name,event.detail ? event.state + " · " + event.detail : event.state);
      if (event.type === "result") plan = event.data;
    }
  }
  if (!plan || plan.error) throw Error(plan?.error ?? "Search did not return a result.");
  searchConstraints = plan.constraints ?? {};
  searchQuantity = plan.quantity ?? 1;
  if (plan.question) return say(plan.question);
  lastSearch = text;
  if (plan.groups) {
    const missing = [];
    choices = plan.groups.flatMap(group => {
      const matches = group.rows.flatMap(row => row.dishes.map(dish => ({
        ...dish,restaurant:row.name,requested:group.name,quantity:group.quantity
      }))).filter(dish => dish.id !== replacementId).slice(0,Math.max(1,Math.floor(12/plan.groups.length)));
      if (!matches.length) missing.push(group.name);
      return matches;
    });
    renderChoices();
    if (missing.length) say("I couldn't find " + missing.join(", ") + " on this menu. Please choose another dish or restaurant.");
    if (choices.length) say("I found these menu options. Choose the right version of each dish; I'll add the quantities you asked for. Then review the total before confirming.");
    return;
  }
  choices = plan.rows.flatMap(row => row.dishes.map(dish => ({...dish,restaurant:row.name})))
    .filter(dish => dish.id !== replacementId).slice(0,6);
  renderChoices();
  say(choices.length ? "Choose a dish below or type " + (replacementId ? "replace 1." : "add 1.") :
    plan.emptyMessage ?? "No matching dishes.");
}
function renderChoices() {
  const panel = byId("results");
  panel.textContent = "";
  let lastRequested;
  choices.forEach((dish,index) => {
    if (dish.requested && dish.requested !== lastRequested) {
      const heading = document.createElement("h3");
      heading.className = "requested-dish-heading";
      heading.textContent = (dish.quantity ?? 1) + " × " + dish.requested;
      panel.append(heading);
      lastRequested = dish.requested;
    }
    labels.set(dish.id,dish.name);
    const card = document.createElement("article");
    card.className = "dish-card";
    const label = document.createElement("h3");
    label.textContent = (index+1) + ". " + dish.name;
    const meta = document.createElement("p");
    meta.className = "dish-meta";
    meta.textContent = (dish.restaurant ?? "") + estimateText(dish.eta);
    const price = document.createElement("span");
    price.className = "dish-price";
    price.textContent = "₹" + dish.price;
    const quantity = dish.quantity ?? searchQuantity;
    const action = replacementId ? "Replace with " : quantity > 1 ? "Add " + quantity + " × " : "Add ";
    card.append(label,meta,price,button(action + dish.name,()=>choose(index)));
    panel.append(card);
  });
}

async function enterGroup(id) {
  group = await tool("join_group_order",{group_id:id});
  clearQuote();
  choices = [];
  replacementId = selectedId = undefined;
  renderChoices();
  byId("group-status").textContent = group.host
    ? "You host this shared cart. Only you can check out."
    : "Joined shared cart in " + group.city + ". Add dishes or refresh to see updates.";
  await refreshCart();
}
window.createGroup = () => run(async () => {
  const invite = await tool("create_group_order");
  await enterGroup(invite.group_id);
  byId("share-link").value = new URL(invite.invite_link,location.origin).href;
  byId("share-link").hidden = false;
  byId("share-link").select();
});
window.joinGroup = () => run(async () => {
  const id = new URLSearchParams(location.hash.slice(1)).get("group");
  if (!id) return say("Open a group invite link first.");
  await enterGroup(id);
});
window.refreshGroup = () => run(refreshCart);
window.suggestMeal = () => run(async () => {
  const useWeather = byId("use-weather").checked;
  const suggestion = await tool("suggest_dishes",{use_weather:useWeather,...(group ? {city:group.city} : {})});
  choices = suggestion.dishes.filter(d=>d.id!==replacementId);
  searchConstraints = {};
  searchQuantity = 1;
  renderChoices();
  say(suggestion.reason + (suggestion.weatherAvailable ? " · Weather: " + suggestion.weather :
    useWeather ? " · Weather unavailable, showing time-based suggestions" : "") + ".");
});

window.listenForOrder = async () => {
  const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  const status = byId("voice-status");
  const control = byId("voice-order");
  if (microphoneStarting) return;
  if (activeRecognition) {
    microphoneStopped = true;
    voiceSubmitPending = true;
    status.textContent = "Processing your order…";
    try { activeRecognition.stop(); }
    catch { activeRecognition.onend?.(); }
    return;
  }
  if (!Recognition) {
    status.textContent = "Speech recognition is unavailable here. Open in Chrome or Edge, or type your order.";
    return;
  }
  if (window.isSecureContext === false) {
    status.textContent = "Microphone access needs HTTPS. Open the secure site in Chrome or Edge.";
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    status.textContent = "This browser cannot open the microphone. Try Chrome or Edge with microphone permission.";
    return;
  }
  microphoneStarting = true;
  control.disabled = true;
  status.textContent = "Opening microphone…";
  window.speechSynthesis?.cancel();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio:true});
    stream.getTracks().forEach(track=>track.stop());
  } catch (error) {
    status.textContent = error.name === "NotAllowedError" ?
      "Microphone blocked. Allow it in your browser's site settings, then tap the mic again." :
      error.name === "NotFoundError" ? "No microphone found. Connect or select an input device." :
      "Could not open the microphone (" + (error.name ?? "unknown") + "). Check your input device.";
    microphoneStarting = false;
    control.disabled = false;
    return;
  }
  const recognition = new Recognition();
  microphoneStopped = false;
  voiceSubmitPending = false;
  let transcriptParts = [], interimTranscript = "", recognitionFailure = false, resultCursor = 0;
  activeRecognition = recognition;
  recognition.lang = byId("voice-language").value;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => {
    document.querySelector?.(".waiter-avatar")?.classList.add("is-listening");
    control.innerHTML = '<span aria-hidden="true">■</span>';
    control.setAttribute?.("aria-pressed","true");
    control.setAttribute?.("aria-label","Stop and send voice order");
    control.title = "Stop and send voice order";
    status.textContent = "Listening… Tap the square to send your order.";
  };
  recognition.onresult = event => {
    const final = [], interim = [];
    const start = Number.isInteger(event.resultIndex) ? event.resultIndex : resultCursor;
    for (let index = start; index < event.results.length; index++) {
      const result = event.results[index];
      const phrase = result[0]?.transcript?.trim();
      if (phrase) (result.isFinal ? final : interim).push(phrase);
    }
    if (final.length) transcriptParts.push(...final);
    interimTranscript = interim.join(" ").trim();
    resultCursor = event.results.length;
    byId("q").value = [...transcriptParts,interimTranscript].filter(Boolean).join(" ").trim();
    status.textContent = "Listening… " + (byId("q").value || "Speak your order.");
  };
  recognition.onerror = event => {
    if (event.error === "no-speech" && !microphoneStopped) {
      status.textContent = "Still listening… Speak clearly, then tap the square to send.";
      return;
    }
    microphoneStopped = true;
    voiceSubmitPending = false;
    recognitionFailure = true;
    const messages = {
      "not-allowed":"Microphone permission was denied. Allow it in site settings or type instead.",
      "service-not-allowed":"This browser blocks its speech service. Open the app in Chrome or Edge.",
      "audio-capture":"No microphone was detected. Check your input device or type instead.",
      "network":"The browser speech service could not connect. Try Chrome or Edge, or type instead.",
      "no-speech":"No speech detected. Try again or type instead.",
      "language-not-supported":"This browser does not support the selected recognition language."
    };
    status.textContent = messages[event.error] ?? "Speech recognition failed (" + (event.error ?? "unknown") + "). You can still type.";
  };
  recognition.onend = () => {
    if (!microphoneStopped) {
      interimTranscript = "";
      resultCursor = 0;
      try { recognition.start(); return; }
      catch { microphoneStopped = true; }
    }
    activeRecognition = undefined;
    document.querySelector?.(".waiter-avatar")?.classList.remove("is-listening");
    control.innerHTML = '<span aria-hidden="true">🎙</span>';
    control.setAttribute?.("aria-pressed","false");
    control.setAttribute?.("aria-label","Start voice order");
    control.title = "Start voice order";
    if (recognitionFailure) return;
    const transcript = transcriptParts.join(" ").trim();
    if (voiceSubmitPending && transcript) {
      voiceSubmitPending = false;
      byId("q").value = transcript;
      status.textContent = "Heard: “" + transcript + "”. Finding your order…";
      run(ask);
    } else {
      voiceSubmitPending = false;
      status.textContent = transcript ? "Recording stopped. Edit the text or press Search." :
        "No speech was captured. Try again or type your order.";
    }
  };
  try {
    status.textContent = "Starting speech recognition…";
    recognition.start();
  } catch {
    activeRecognition = undefined;
    status.textContent = "Speech recognition could not start. Try Chrome or Edge, or type your order.";
  } finally {
    microphoneStarting = false;
    control.disabled = false;
  }
};
window.testSpeaker = () => speak("Hello from Twiggy Genie. Your speaker test is working.");
window.replayReply = () => speak(lastSpokenReply);
window.toggleReplies = () => {
  const control = byId("spoken-replies");
  if (!window.speechSynthesis) {
    control.checked = false;
    byId("voice-status").textContent = "Speech playback is unavailable here.";
    return;
  }
  speakReplies = control.checked;
  if (speakReplies) byId("playback-status").textContent = "Spoken replies on.";
  else window.speechSynthesis.cancel();
};
// Wait for negotiation before sending commerce requests. Both buttons read
// server state again after mutation so an external client can share the cart.
const ready = start();
let pending = ready.catch(()=>{});
const run = action => {
  pending = pending.then(() => ready).then(action).catch(e => say(e.message));
  return pending;
};
window.ask = () => run(ask);
window.preview = () => run(preview);
window.quickSearch = text => run(() => {
  byId("q").value = text;
  return ask();
});
ready.catch(e => say(e.message));
