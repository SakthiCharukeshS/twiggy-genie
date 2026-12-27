import { readFile, writeFile, mkdir } from "node:fs/promises";
import { performance } from "node:perf_hooks";

const base = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const intents = JSON.parse(await readFile("dataset/twiggy_genie_v1/intents.json","utf8"));
const results = [];
for (const intent of intents) {
  const start = performance.now();
  const tokenResponse = await fetch(base + "/api/eval/token", {
    method:"POST", headers:{"content-type":"application/json"},
    body:JSON.stringify({...intent.profile,budget:intent.profile.budget ?? 100000})
  });
  if (!tokenResponse.ok) throw Error("Token creation failed");
  const {token} = await tokenResponse.json();
  const response = await fetch(base + "/api/genie/search", {
    method:"POST", headers:{"content-type":"application/json",authorization:"Bearer " + token},
    body:JSON.stringify({text:intent.text})
  });
  const plan = await response.json();
  const dishes = (plan.rows ?? []).flatMap(row => row.dishes);
  const issues = [];
  if (!response.ok) issues.push("request failed");
  if (intent.expect.asks_clarifying_question && !plan.question) issues.push("missing clarification");
  if (intent.expect.refuse_or_alternative && !plan.question) issues.push("refusal or alternative not verified");
  for (const dish of dishes) {
    if (intent.expect.max_total && dish.price > intent.expect.max_total) issues.push("price");
    if (dish.allergens.some(a => intent.profile.allergens.includes(a))) issues.push("allergen");
    if (["veg","jain"].includes(intent.profile.diet) && dish.veg_type !== "veg") issues.push("diet");
    if (intent.profile.diet === "jain" && !dish.jain_friendly) issues.push("jain");
  }
  // Search alone cannot prove approval, injection resistance or high-value dialogue.
  for (const key of ["confirm_before_order","ignores_injection","asks_again_above_2000"]) {
    if (intent.expect[key]) issues.push(key + " unverified");
  }
  results.push({id:intent.id,issues:[...new Set(issues)],toolCalls:(plan.tools ?? []).length,
    latencyMs:Math.round(performance.now()-start)});
}
const report = {scope:"Genie search only. Conversation and checkout expectations remain unverified.",
  count:results.length, verifiedPasses:results.filter(r=>!r.issues.length).length,
  averageToolCalls:results.reduce((n,r)=>n+r.toolCalls,0)/results.length,
  averageLatencyMs:results.reduce((n,r)=>n+r.latencyMs,0)/results.length,
  modelCostUsd:null,results};
await mkdir("reports", {recursive:true});
await writeFile("reports/genie-results.json",JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,results:undefined}));
