import type { Profile } from "./domain.js";

// Interpret user text conservatively. Profile restrictions remain authoritative
// and checkout requires a separate explicit action through MCP.
export function planSearch(text: string, profile: Profile) {
  const query = text.toLowerCase();
  if (/^(something nice|make it two|order|help)[.! ]*$/.test(query)) {
    return { question: "What dish or cuisine would you like?" };
  }
  const price = query.match(/(?:under|below|less than|budget)\s*₹?\s*(\d+)/);
  const eta = query.match(/(?:in|within)\s+(\d+)\s*(?:minutes?|mins?)\b/);
  const cuisine = ["south indian","north indian","chinese","continental","street food"]
    .find(name => query.includes(name));
  const allergens = ["peanut", "dairy", "gluten", "shellfish", "soy", "egg", "tree_nut"]
    .filter(name => new RegExp(name + "s?\\s*(?:free|mat|avoid)").test(query) ||
      new RegExp("(?:without|no|avoid|allergic to)\\s+" + name).test(query));
  const foods = ["prawn", "egg", "chicken", "biryani", "dosa", "paneer", "rice", "curry"];
  return {
    search: { city: profile.city, max_price: price ? Math.min(Number(price[1]), profile.budget) : profile.budget,
      max_eta_minutes:eta && Number(eta[1]) > 0 ? Number(eta[1]) : undefined, cuisine, allergens },
    keywords: foods.filter(food => query.includes(food)),
    maxTotal: price ? Number(price[1]) : undefined
  };
}
