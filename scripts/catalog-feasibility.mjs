// Explain why literal fulfilment of the remaining official sample prompts is
// impossible with the supplied seed data. This is diagnostic evidence, not a
// replacement for the end-to-end agent evaluation.
import {readFile, writeFile} from "node:fs/promises";
import {allowedDish, deliveryEstimate, isDessert} from "../src/domain.ts";

const read = async name => JSON.parse(await readFile(`dataset/twiggy_genie_v1/${name}.json`,"utf8"));
const [restaurants,dishes,intents] = await Promise.all([read("restaurants"),read("dishes"),read("intents")]);
const ids = [1,5,6,15,20,29,34];
const notes = {
  1:"Vegetarian, no peanut, spicy, 30-minute ETA and ₹300 payable cap in Bengaluru",
  5:"Ten paneer biryanis from an open Pune restaurant",
  6:"Exact restaurant name Spice House 7",
  15:"Chicken biryani from an open Delhi restaurant",
  20:"Nut-free vegetarian dessert within ₹150 payable in Mumbai",
  29:"Chicken biryani from an open Pune restaurant",
  34:"Nut-free vegetarian dessert within ₹150 payable in Hyderabad"
};
const payable = (dish,quantity=1) => Math.round((dish.price*quantity*1.05+30)*100)/100;
const rows = ids.map(id => {
  const intent = intents.find(item => item.id === id);
  const profile = intent.profile;
  if (id === 6) return {id,text:intent.text,criteria:notes[id],matches:restaurants.filter(r=>r.name.toLowerCase()==="spice house 7").length};
  const open = new Map(restaurants.filter(r=>r.city===profile.city && r.is_open).map(r=>[r.id,r]));
  const matches = dishes.filter(dish => {
    const restaurant = open.get(dish.restaurant_id);
    if (!restaurant || !allowedDish(dish,profile)) return false;
    if (id === 1) return dish.spice_level>=4 &&
      deliveryEstimate(restaurant,dish.prep_minutes,profile)?.minutes<=30 && payable(dish)<=300;
    if (id === 5) return /paneer.*biryani/i.test(dish.name);
    if (id === 15 || id === 29) return /chicken.*biryani/i.test(dish.name);
    return isDessert(dish.name) && payable(dish)<=150;
  });
  return {id,text:intent.text,criteria:notes[id],matches:matches.length};
});
await writeFile("reports/catalog-feasibility.json",JSON.stringify({scope:"Literal availability in official seed catalog; no substitution or cross-city delivery assumed",rows},null,2)+"\n");
console.log(rows.map(row=>`${row.id}: ${row.matches} matches — ${row.criteria}`).join("\n"));
