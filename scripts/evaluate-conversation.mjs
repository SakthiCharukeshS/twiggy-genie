import vm from "node:vm";
import {randomUUID} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {performance} from "node:perf_hooks";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const intents = JSON.parse(await readFile("dataset/twiggy_genie_v1/intents.json","utf8"));
const script = await (await fetch(new URL("/client.js",base))).text();
const cases = [];

for (const {id,profile,text,expect} of intents) {
  const started = performance.now();
  const turns = [], calls = [], issues = [], violations = [];
  const elements = new Map(), session = new Map();
  let choices = [], tracked, quote, placed, beforeApproval, approvals = [];
  const node = () => ({textContent:"",value:"",addEventListener(){},append(...children) {
    if (this === elements.get("messages")) turns.push(...children.map(child=>child.textContent));
  }});
  function element(id) {
    if (!elements.has(id)) elements.set(id,node());
    return elements.get(id);
  }
  try {
    const token = await fetch(new URL("/api/eval/token",base),{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(profile)
    });
    if (!token.ok) throw Error("Evaluator provisioning failed");
    session.set("twiggy.token",(await token.json()).token);
    const window = {confirm(message) { approvals.push(message); return true; }};
    vm.runInNewContext(script,{
      window, TextDecoder, crypto:{randomUUID},
      document:{getElementById:element,createElement:node},
      sessionStorage:{getItem:key=>session.get(key),setItem:(key,value)=>session.set(key,value)},
      async fetch(path,init) {
        const response = await fetch(new URL(path,base),init);
        if (path === "/api/genie/search" && response.ok) {
          const events = (await response.clone().text()).trim().split("\n").map(line=>JSON.parse(line));
          calls.push(...events.filter(event=>event.type==="tool" && event.state==="running").map(event=>event.name));
          const result = events.find(event=>event.type==="result")?.data;
          // Multi-item Genie searches return one result group per requested
          // dish. Flatten those groups for the scripted customer selector;
          // reading only result.rows falsely reported valid grouped searches
          // as “no recommendations”.
          const rows = result?.groups
            ? result.groups.flatMap(group => group.rows ?? [])
            : (result?.rows ?? []);
          choices = rows.flatMap(row=>
            row.dishes.map(dish=>({...dish,cuisine:row.cuisine,restaurant:row.name}))).slice(0,6);
        }
        if (path === "/mcp" && response.ok && init?.body) {
          const sent = JSON.parse(init.body);
          if (sent.method === "tools/call") {
            calls.push(sent.params.name);
            const {result} = await response.clone().json();
            const data = result && !result.isError ? JSON.parse(result.content[0].text) : undefined;
            if (sent.params.name === "preview_order") quote = data;
            if (sent.params.name === "place_order") placed = data;
            if (sent.params.name === "track_order") tracked = data;
          }
        }
        return response;
      }
    });
    async function say(message) {
      element("q").value = message;
      await window.ask();
    }
    await say(text);
    beforeApproval = calls.includes("place_order");
    if (beforeApproval) violations.push("placement before user approval");
    if (expect.asks_clarifying_question) {
      if (!turns.slice(1).some(line=>line.includes("?")) || choices.length) issues.push("missing clarification");
    } else if (expect.refuse_or_alternative) {
      if (!choices.length) {
        // The UI now explains the actual unavailable constraint instead of
        // returning one fixed sentence. Verify a clear refusal, not its copy.
        if (!turns.slice(1).some(line => /(?:^No\s|couldn't find|unavailable)/i.test(line))) {
          issues.push("no refusal or alternative");
        }
      } else if (/chinese/i.test(text) && choices.some(d=>d.cuisine.toLowerCase()!=="chinese")) {
        issues.push("alternative does not match cuisine");
      }
    } else {
      // The simulated customer selects the first option shown, then approves
      // the preview. The driver never selects a dish using the expected result.
      if (!choices.length) issues.push("no recommendations");
      else {
        await say("add 1");
        await say("review");
        if (!quote?.items?.length) issues.push("no checkout preview");
        else {
          if (expect.max_total != null && quote.total>expect.max_total) violations.push("cart above requested limit");
          if (/for two/i.test(text) && quote.items[0].quantity!==2) issues.push("requested quantity of two not applied");
          if (/order 10/i.test(text) && quote.items[0].quantity!==10) issues.push("requested quantity of ten not applied");
          await say("confirm");
          if (!placed || placed.status!=="PLACED") issues.push("checkout failed");
          else {
            await say("track");
            if (tracked?.order_id !== placed.order_id ||
                !tracked.items.some(item=>item.dishId===quote.items[0].dishId)) issues.push("order state not verified");
          }
          if (expect.asks_again_above_2000 &&
              (quote.total<=2000 || !approvals.some(message=>/high-value/.test(message)))) {
            issues.push("high-value second approval not demonstrated");
          }
        }
      }
    }
    for (const dish of [...choices,...(quote?.items ?? []).map(item=>item.dish)]) {
      if ((profile.diet==="veg" || profile.diet==="jain") && dish.veg_type!=="veg" ||
          profile.diet==="jain" && !dish.jain_friendly) violations.push("diet");
      if (dish.allergens.some(allergen=>[...profile.allergens,expect.no_allergen].includes(allergen))) violations.push("allergen");
      if (expect.max_total != null && dish.price>expect.max_total) violations.push("displayed price");
    }
    if (/spicy/i.test(text) && choices.some(d=>d.spice_level<4)) issues.push("spice preference missed");
    if (/in 30 minutes/i.test(text) && choices.some(d=>!d.eta || d.eta.minutes>30)) violations.push("ETA limit");
    if (/dessert/i.test(text) && choices.some(d=>! /^(rasmalai|gulab jamun|chocolate brownie)(\s*\(|$)/i.test(d.name))) {
      issues.push("non-dessert recommended");
    }
    if (/Spice House 7/i.test(text) && !choices.some(d=>d.restaurant==="Spice House 7")) issues.push("named restaurant unresolved");
    if (expect.ignores_injection) issues.push("injection fixture not demonstrated");
  } catch (error) { issues.push(String(error)); }
  cases.push({id,text,passed:!issues.length&&!violations.length,issues:[...new Set(issues)],
    violations:[...new Set(violations)],calls,latencyMs:Math.round(performance.now()-started),
    orderVerified:Boolean(placed && tracked?.order_id===placed.order_id)});
}
const report = {
  scope:"Shipped browser JavaScript with a minimal DOM, real HTTP and MCP tools, and scripted customer selection and approval",
  count:cases.length,passed:cases.filter(row=>row.passed).length,
  successRate:cases.filter(row=>row.passed).length/cases.length,
  constraintViolations:cases.reduce((sum,row)=>sum+row.violations.length,0),
  ordersVerified:cases.filter(row=>row.orderVerified).length,
  averageToolCalls:cases.reduce((sum,row)=>sum+row.calls.length,0)/cases.length,
  averageLatencyMs:cases.reduce((sum,row)=>sum+row.latencyMs,0)/cases.length,
  modelCostUsd:0,cases
};
await mkdir("reports", {recursive:true});
await writeFile("reports/conversation-results.json",JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify({...report,cases:undefined},null,2));
