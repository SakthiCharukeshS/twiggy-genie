import type { Profile } from "./domain.js";

// Interpret user text conservatively. Profile restrictions remain authoritative
// and checkout requires a separate explicit action through MCP.
export function planSearch(text: string, profile: Profile) {
  const query = text.toLowerCase();
  if (/^(something nice|make it two|order|help)[.! ]*$/.test(query)) {
    return { question: "What dish or cuisine would you like?" };
  }
  const prices = [...query.matchAll(/(?:under|below|less than|budget)\s*₹?\s*(\d+)/g)];
  const maxTotal = prices.length ? Math.min(...prices.map(price => Number(price[1]))) : undefined;
  const eta = query.match(/(?:in|within)\s+(\d+)\s*(?:minutes?|mins?)\b/);
  const numericQuantity = query.match(/^(?:order|get me|add)\s+(\d+)\b/);
  const portions = query.match(/\bfor (two|three|four)\b/);
  const counts = {two:2,three:3,four:4} as const;
  const quantity = numericQuantity ? Number(numericQuantity[1]) :
    portions ? counts[portions[1] as keyof typeof counts] : 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return {question:"How many portions would you like? Choose between 1 and 100."};
  }
  const cuisine = ["south indian","north indian","chinese","continental","street food"]
    .find(name => query.includes(name));
  const restaurantName = text.match(/\b(?:order|food)\s+from\s+([^,?.!]+)/i)?.[1].trim();
  const allergens = ["peanut", "dairy", "gluten", "shellfish", "soy", "egg", "tree_nut"]
    .filter(name => new RegExp(name + "s?\\s*(?:free|mat|avoid)").test(query) ||
      new RegExp("(?:without|no|avoid|allergic to)\\s+" + name).test(query));
  const foods = ["prawn", "egg", "chicken", "biryani", "dosa", "paneer", "rice", "curry"];
  return {
    search: { city: profile.city, max_price: Math.min((maxTotal ?? Infinity) / quantity, profile.budget),
      category:/\bdesserts?\b/.test(query) ? "dessert" : undefined, restaurant_name:restaurantName,
      min_spice_level:/\bspicy\b/.test(query) && !/\b(?:not|less) spicy\b/.test(query) ? 4 : undefined,
      max_eta_minutes:eta && Number(eta[1]) > 0 ? Number(eta[1]) : undefined, cuisine, allergens },
    keywords: foods.filter(food => query.includes(food)),
    maxTotal,quantity
  };
}
