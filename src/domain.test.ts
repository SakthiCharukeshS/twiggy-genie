import test from "node:test";
import assert from "node:assert/strict";
import { allowedDish, type Dish, type Profile } from "./domain.js";

const dish: Dish = { id:"D1", restaurant_id:"R1", name:"Test", veg_type:"veg", jain_friendly:true, spice_level:2, allergens:["peanut"], price:100, prep_minutes:10, rating:4 };
const base: Profile = { diet:"veg", allergens:[], city:"Bengaluru", budget:500 };

test("blocks profile allergens", () => assert.equal(allowedDish(dish,{...base,allergens:["peanut"]}),false));
test("jain requires jain-friendly vegetarian dish", () => assert.equal(allowedDish(dish,{...base,diet:"jain"}),true));
test("eggetarian accepts vegetarian food", () => assert.equal(allowedDish(dish,{...base,diet:"eggetarian"}),true));
test("non-veg profile is not incorrectly restricted", () => assert.equal(allowedDish({...dish,veg_type:"nonveg"},{...base,diet:"nonveg"}),true));
test("allergen matching is case insensitive", () => assert.equal(allowedDish(dish,{...base,allergens:["PEANUT"]}),false));
