import type { Profile } from "./domain.js";

// Interpret user text conservatively. Profile restrictions remain authoritative
// and checkout requires a separate explicit action through MCP.
export function planSearch(text: string, profile: Profile) {
  const query = text.toLowerCase();
  if (/^(something nice|make it two|order|help)[.! ]*$/.test(query)) {
    return { question: "What dish or cuisine would you like?" };
  }
  const price = query.match(/(?:under|below|less than|budget)\s*₹?\s*(\d+)/);
  const allergens = ["peanut", "dairy", "gluten", "shellfish", "soy", "egg", "tree_nut"]
    .filter(name => query.includes(name));
  const foods = ["prawn", "egg", "chicken", "biryani", "dosa", "paneer", "rice", "curry"];
  return {
    search: { city: profile.city, max_price: price ? Math.min(Number(price[1]), profile.budget) : profile.budget, allergens },
    keywords: foods.filter(food => query.includes(food))
  };
}
