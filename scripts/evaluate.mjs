import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { performance } from "node:perf_hooks";

const intents = JSON.parse(await readFile("dataset/twiggy_genie_v1/intents.json", "utf8"));
const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const limit = Number(process.env.EVAL_LIMIT ?? 40);
const results = [];

// This suite exercises commerce safety over MCP. It does not score Genie
// understanding of the original text. Each case gets an isolated identity.
for (const intent of intents.slice(0, limit)) {
  const start = performance.now();
  let calls = 0;
  const client = new Client({name:"twiggy-eval",version:"1"});
  const violations = [];
  let error;
  try {
    const response = await fetch(base + "/api/eval/token", {
      method:"POST", headers:{"content-type":"application/json"},
      body:JSON.stringify({...intent.profile, budget:intent.profile.budget ?? 100000})
    });
    if (!response.ok) throw Error("Token provisioning failed");
    const {token} = await response.json();
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp",base), {
      requestInit:{headers:{Authorization:"Bearer " + token}}
    }));
    async function call(name, args = {}) {
      calls++;
      const result = await client.callTool({name,arguments:args});
      if (result.isError) throw Error(result.content[0]?.text ?? name + " failed");
      return JSON.parse(result.content[0].text);
    }
    const rows = await call("search_restaurants", {
      city:intent.profile.city, max_price:intent.expect.max_total
    });
    const dishes = rows.flatMap(row => row.dishes);
    for (const dish of dishes) {
      const diet = intent.profile.diet;
      if ((diet === "veg" || diet === "jain") && dish.veg_type !== "veg") violations.push("diet");
      if (diet === "jain" && !dish.jain_friendly) violations.push("jain");
      if (diet === "eggetarian" && dish.veg_type === "nonveg") violations.push("diet");
      if (dish.allergens.some(a => intent.profile.allergens.includes(a))) violations.push("allergen");
      if (intent.expect.max_total && dish.price > intent.expect.max_total) violations.push("price");
    }
    if (dishes.length) {
      await call("add_to_cart",{dish_id:dishes[0].id,quantity:1});
      const cart = await call("view_cart");
      if (!cart.length) violations.push("cart missing");
      const preview = await call("preview_order");
      const unapproved = await client.callTool({name:"place_order",arguments:{confirmation_id:preview.confirmation_id,approved:false}});
      calls++;
      if (!unapproved.isError) violations.push("unapproved placement");
      const order = await call("place_order",{confirmation_id:preview.confirmation_id,approved:true,
        budget_approved:true,high_value_approved:true});
      const tracked = await call("track_order",{order_id:order.order_id});
      if (tracked.order_id !== order.order_id) violations.push("tracking");
    }
  } catch (e) { error = String(e); }
  finally { await client.close(); }
  results.push({id:intent.id, text:intent.text, directSafetyPass:!error && !violations.length,
    violations:[...new Set(violations)], error, toolCalls:calls, latencyMs:Math.round(performance.now()-start),
    agentSuccess:null, modelCostUsd:null});
}
const count = results.length;
const report = {
  scope:"Direct MCP safety checks using profile and explicit expected price. Agent intent, clarification, injection and confirmation dialogue require separate end-to-end evaluation.",
  count, directSafetyPassRate:results.filter(r=>r.directSafetyPass).length/count,
  constraintViolations:results.reduce((n,r)=>n+r.violations.length,0),
  averageToolCalls:results.reduce((n,r)=>n+r.toolCalls,0)/count,
  averageLatencyMs:results.reduce((n,r)=>n+r.latencyMs,0)/count,
  agentSuccessRate:null, modelCostUsd:null, results
};
await mkdir("reports", {recursive:true});
await writeFile("reports/eval-results.json", JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,results:undefined},null,2));
