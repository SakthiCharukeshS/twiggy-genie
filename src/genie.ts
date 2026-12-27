import type { Diet, Profile } from "./domain.js";

// Browser hi-IN recognition often returns Devanagari even for a mixed Hindi
// and English order. Normalize common food-order words before intent parsing.
// Unknown words are preserved, so they cannot silently become another dish.
export function normalizeHinglish(text:string) {
  const words:Record<string,string> = {
    "पनीर बटर मसाला":"paneer butter masala", "मसाला डोसा":"masala dosa",
    "चिकन बिरयानी":"chicken biryani", "पनीर बिरयानी":"paneer biryani",
    "मूंगफली मत":"no peanut", "बिना मूंगफली":"no peanut",
    "मूंगफली नहीं":"no peanut", "के अंदर":"ke andar",
    "मुझे":"mujhe", "चाहिए":"chahiye", "एक":"ek", "दो":"do",
    "तीन":"teen", "चार":"chaar", "डोसा":"dosa", "इडली":"idli",
    "बिरयानी":"biryani", "शाकाहारी":"vegetarian", "जैन":"jain",
    "तीखा":"spicy", "रुपये":"rupees"
  };
  return Object.entries(words).reduce((value,[from,to])=>value.replaceAll(from,to),text)
    .replace(/\bplane roast\b/gi,"plain roast")
    .replace(/\bplain (?:rose|rows)(?:\s+roast)?\b/gi,"plain roast")
    .replace(/\bplain roast(?:\s+roast)+\b/gi,"plain roast");
}

export function requestedDishList(text:string) {
  text = normalizeHinglish(text).replace(/\bmasal\s+dosa\b/gi,"masala dosa")
    .replace(/\b(ek|do|teen)\s+(?=masala|plain|paneer|chicken|egg|prawn|idli)/gi,
      (_,word:string) => ({ek:"one",do:"two",teen:"three"}[word.toLowerCase()] + " "));
  const phrase = /\b(?:(one|two|three|[0-9]{1,3})\s+(?:normal\s+)?)?(masala dosa|plain (?:roast|dosa)|paneer butter masala|chicken biryani|paneer biryani|egg fried rice|prawn curry|idli|rasmalai|gulab jamun|samosa|dhokla)\b/gi;
  const words:Record<string,number> = {one:1,two:2,three:3};
  const matches = [...text.matchAll(phrase)].map(([,count,name])=>({
    name:name.toLowerCase(),
    keyword:name.toLowerCase(),
    quantity:count ? words[count.toLowerCase()] ?? Number(count) : 1
  }));
  // A speaker may correct a misheard dish or quantity. The last mention wins
  // rather than ordering both the first attempt and its correction.
  const corrected = [...new Map(matches.map(item=>[item.name,item])).values()];
  return corrected.length > 1 ? corrected : [];
}

// Interpret user text conservatively. Profile restrictions remain authoritative
// and checkout requires a separate explicit action through MCP.
export function planSearch(text: string, profile: Profile) {
  text = normalizeHinglish(text);
  const query = text.toLowerCase()
    .replace(/\b(\d+)\s*(?:rupaye|rupees|rs)?\s*(?:ke?\s+)?(?:andar|se kam)\b/g,"under $1")
    .replace(/\b(moongfali|mungfali)\s+(?:mat|nahi)\b/g,"no peanut")
    .replace(/\bpeanuts?\s+(?:mat|nahi)\b/g,"no peanut")
    .replace(/\bteekha\b/g,"spicy");
  if (/^(something nice|make it two|order|help)[.! ]*$/.test(query)) {
    return { question: "What dish or cuisine would you like?" };
  }
  const prices = [...query.matchAll(/(?:under|below|less than|budget)\s*₹?\s*(\d+)/g)];
  const maxTotal = prices.length ? Math.min(...prices.map(price => Number(price[1]))) : undefined;
  const eta = query.match(/(?:in|within)\s+(\d+)\s*(?:minutes?|mins?)\b/);
  const numericQuantity = query.match(/^(?:order|get me|add|mujhe)\s+(\d+)\b/);
  const portions = query.match(/\bfor (two|three|four)\b/);
  const hinglishCount = query.match(/^(?:mujhe\s+)?(ek|do|teen|chaar)\s+(?=masala|paneer|chicken|dosa|biryani|idli)/);
  const hindiCounts = {ek:1,do:2,teen:3,chaar:4} as const;
  const counts = {two:2,three:3,four:4} as const;
  const quantity = numericQuantity ? Number(numericQuantity[1]) :
    hinglishCount ? hindiCounts[hinglishCount[1] as keyof typeof hindiCounts] :
    portions ? counts[portions[1] as keyof typeof counts] : 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return {question:"How many portions would you like? Choose between 1 and 100."};
  }
  const cuisine = ["south indian","north indian","chinese","continental","street food"]
    .find(name => query.includes(name));
  const requestedDiet: Diet | undefined = /\bjain\b/.test(query) ? "jain" :
    /\beggetarian\b/.test(query) ? "eggetarian" :
    /\bnon[-\s]?veg(?:etarian)?\b/.test(query) ? "nonveg" :
    /\b(?:veg|vegetarian|meat[-\s]?free)\b/.test(query) ? "veg" : undefined;
  const restaurantName = text.match(/\b(?:order|food)\s+from\s+([^,?.!]+)/i)?.[1].trim();
  const allergens = ["peanut", "dairy", "gluten", "shellfish", "soy", "egg", "tree_nut"]
    .filter(name => new RegExp(name + "s?\\s*(?:free|mat|avoid)").test(query) ||
      new RegExp("(?:without|no|avoid|allergic to)\\s+" + name).test(query));
  const foods = ["prawn", "egg", "chicken", "biryani", "dosa", "paneer", "rice", "curry","idli"];
  return {
    // The profile budget is a soft approval threshold at checkout. Only a
    // spending limit stated in this request may constrain discovery.
    search: { city: profile.city, diet:requestedDiet,
      max_price: maxTotal == null ? undefined : maxTotal / quantity,
      category:/\bdesserts?\b/.test(query) ? "dessert" : undefined, restaurant_name:restaurantName,
      min_spice_level:/\bspicy\b/.test(query) && !/\b(?:not|less) spicy\b/.test(query) ? 4 : undefined,
      max_spice_level:/\b(?:mild|less spicy|not spicy)\b/.test(query) ? 2 : undefined,
      max_eta_minutes:eta && Number(eta[1]) > 0 ? Number(eta[1]) : undefined, cuisine, allergens },
    keywords: foods.filter(food => query.includes(food)),
    maxTotal,quantity,requestedDiet
  };
}
