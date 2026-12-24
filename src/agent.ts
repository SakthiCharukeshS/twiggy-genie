export type Intent = { text:string; city?:string; diet?:"veg"|"jain"|"eggetarian"|"nonveg"; maxPrice?:number; allergens:string[]; quantity?:number; wantsOrder:boolean; needsClarification:boolean };

// This is deliberately a small, deterministic pre-parser. A future LLM provider may enrich it,
// but never bypasses the typed commerce guardrails after parsing.
export function parseIntent(text:string): Intent {
  const lower=text.toLowerCase();
  const quantity=(lower.match(/(?:x|add|make it|do|give me)\s*(\d+)/)||[])[1];
  const budget=(lower.match(/(?:under|below|max(?:imum)?|budget)\s*₹?\s*(\d+)/)||[])[1];
  const cities=["bengaluru","mumbai","delhi","hyderabad","chennai","pune"].find(c=>lower.includes(c));
  const diet=lower.includes("jain") ? "jain" : lower.includes("non[- ]?veg") || lower.includes("chicken") || lower.includes("mutton") ? "nonveg" : lower.includes("egg") || lower.includes("eggetarian") ? "eggetarian" : lower.includes("veg") || lower.includes("vegetarian") ? "veg" : undefined;
  const allergens=["peanut","peanuts","groundnut","cashew","almond","dairy","milk","gluten","shellfish"].filter(a=>lower.includes(a));
  const wantsOrder=/\b(order|place|send|checkout|book)\b/.test(lower);
  return { text, city:cities, diet, maxPrice:budget?Number(budget):undefined, allergens, quantity:quantity?Number(quantity):undefined, wantsOrder, needsClarification:/^(make it two|add \d+|order)$/i.test(text.trim()) };
}

export function nextAction(intent:Intent) {
  if (intent.needsClarification) return { type:"clarify", question:"Which dish or restaurant should I update?" } as const;
  if (intent.wantsOrder) return { type:"search_then_confirm" } as const;
  return { type:"search" } as const;
}
