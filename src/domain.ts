import { readFile } from "node:fs/promises";
import path from "node:path";

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Profile = { diet: Diet; allergens: string[]; city: string; budget: number };
export type Restaurant = { id:string; name:string; city:string; cuisine:string; description:string; lat:number; lng:number; rating:number; open_hours:string; is_open:boolean; price_band:number };
export type Dish = { id:string; restaurant_id:string; name:string; veg_type:"veg"|"egg"|"nonveg"; jain_friendly:boolean; spice_level:number; allergens:string[]; price:number; prep_minutes:number; rating:number };
export type User = { id:string; token:string; profile:Profile };

export async function loadCatalog(dataDir = process.env.DATA_DIR ?? "./dataset/twiggy_genie_v1") {
  const [restaurants, dishes] = await Promise.all([
    readFile(path.resolve(dataDir, "restaurants.json"), "utf8").then(JSON.parse) as Promise<Restaurant[]>,
    readFile(path.resolve(dataDir, "dishes.json"), "utf8").then(JSON.parse) as Promise<any[]>
  ]);
  return { restaurants, dishes: dishes.map(d => ({ ...d, allergens: Array.isArray(d.allergens) ? d.allergens : String(d.allergens ?? "").split(";").filter(Boolean) })) as Dish[] };
}

export function allowedDish(dish: Dish, profile: Profile, extraAllergens: string[] = []) {
  const blocked = new Set([...profile.allergens, ...extraAllergens].map(a => a.toLowerCase()));
  if (dish.allergens.some(a => blocked.has(a.toLowerCase()))) return false;
  if (profile.diet === "veg" && dish.veg_type !== "veg") return false;
  if (profile.diet === "jain" && (dish.veg_type !== "veg" || !dish.jain_friendly)) return false;
  if (profile.diet === "eggetarian" && dish.veg_type === "nonveg") return false;
  if (profile.diet === "nonveg") return true;
  return true;
}

export function etaMinutes(restaurant: Restaurant, prep: number) { return prep + 15; }
