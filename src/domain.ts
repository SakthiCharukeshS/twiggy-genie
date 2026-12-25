import { readFile } from "node:fs/promises";
import path from "node:path";

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Coordinates = { lat: number; lng: number };
export type Profile = { diet: Diet; allergens: string[]; city: string; budget: number; address?: Coordinates; addressLabel?: string };
export type Restaurant = { id:string; name:string; city:string; cuisine:string; description:string; lat:number; lng:number; rating:number; open_hours:string; is_open:boolean; price_band:number };
export type Dish = { id:string; restaurant_id:string; name:string; veg_type:"veg"|"egg"|"nonveg"; jain_friendly:boolean; spice_level:number; allergens:string[]; price:number; prep_minutes:number; rating:number };
export type User = { id:string; token:string; profile:Profile; account?: {email:string;salt:string;hash:string}; sessionExpires?:number };

// The supplied catalog has no category column. Match known dessert names
// and their catalog variants without assigning a category to other dishes.
export function isDessert(name: string) {
  return /^(?:rasmalai|gulab jamun|chocolate brownie)(?: \([^)]+\))?$/i.test(name);
}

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

export const cityCenters: Record<string, Coordinates> = {
  Bengaluru:{lat:12.9716,lng:77.5946}, Mumbai:{lat:19.076,lng:72.8777},
  Delhi:{lat:28.6139,lng:77.209}, Hyderabad:{lat:17.385,lng:78.4867},
  Chennai:{lat:13.0827,lng:80.2707}, Pune:{lat:18.5204,lng:73.8567}
};

export function deliveryEstimate(restaurant: Restaurant, prep: number, profile: Profile) {
  const address = restaurant.city === profile.city ? profile.address : undefined;
  const destination = address ?? cityCenters[restaurant.city];
  if (!destination) return undefined;
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const latDelta = radians(destination.lat - restaurant.lat);
  const lngDelta = radians(destination.lng - restaurant.lng);
  const a = Math.sin(latDelta / 2) ** 2 + Math.cos(radians(restaurant.lat)) *
    Math.cos(radians(destination.lat)) * Math.sin(lngDelta / 2) ** 2;
  const km = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1,a)));
  // A fixed road-distance multiplier and travel speed keep demo estimates reproducible.
  return {minutes: Math.ceil(prep + km * 1.3 * 60 / 22 + 5),
    basis: address ? "delivery_address" : "city_center"};
}
