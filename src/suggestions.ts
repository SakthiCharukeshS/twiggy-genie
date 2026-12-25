import {cityCenters, type Dish} from "./domain.js";

type Weather = {code:number; temperature:number};
const weatherCache = new Map<string,{until:number;value:Weather}>();

export async function cityWeather(city:string):Promise<Weather | undefined> {
  const coords = cityCenters[city];
  if (!coords) return;
  const cached = weatherCache.get(city);
  if (cached && cached.until > Date.now()) return cached.value;
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({latitude:String(coords.lat),longitude:String(coords.lng),
    current:"weather_code,temperature_2m"}).toString();
  try {
    const response = await fetch(url,{signal:AbortSignal.timeout(2500)});
    if (!response.ok) return;
    const {current} = await response.json();
    if (!Number.isFinite(current?.weather_code) || !Number.isFinite(current?.temperature_2m)) return;
    const value = {code:current.weather_code,temperature:current.temperature_2m};
    weatherCache.set(city,{value,until:Date.now()+900000});
    return value;
  } catch { return undefined; }
}

export function mealContext(now:Date, weather?:Weather) {
  const hour = Number(new Intl.DateTimeFormat("en-GB",{
    timeZone:"Asia/Kolkata",hour:"2-digit",hourCycle:"h23"
  }).format(now));
  const period = hour < 11 ? "breakfast" : hour < 16 ? "lunch" : hour < 19 ? "evening snack" : "dinner";
  const rainy = weather && weather.code >= 51;
  const hot = weather && weather.temperature >= 33;
  const preferred = rainy ? /chai|pakora|soup|samosa|curry/i :
    hot ? /lassi|juice|salad|curd/i :
    period === "breakfast" ? /dosa|idli|poha|upma|paratha/i :
    period === "evening snack" ? /chaat|samosa|pakora|sandwich/i : /rice|biryani|thali|curry|dal/i;
  return {period,weather:rainy ? "rain" : hot ? "hot" : weather ? "clear or mild" : null,
    priority:(dish:Dish)=>Number(preferred.test(dish.name))};
}
