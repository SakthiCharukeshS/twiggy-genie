import test from "node:test";
import assert from "node:assert/strict";
import {normalizeHinglish, planSearch, requestedDishList} from "./genie.js";
import type {Profile} from "./domain.js";

const profile:Profile = {diet:"nonveg",allergens:[],city:"Hyderabad",budget:500};

test("default budget asks for approval later instead of hiding a valid two-portion dish", () => {
  const plan = planSearch("chicken biryani for two",profile);
  assert.ok(plan.search);
  assert.equal(plan.quantity,2);
  assert.equal(plan.search.max_price,undefined);
  assert.equal(plan.maxTotal,undefined);
});

test("an explicit spending limit remains a hard discovery constraint", () => {
  const plan = planSearch("chicken biryani for two under 500",profile);
  assert.ok("search" in plan);
  assert.equal(plan.maxTotal,500);
  assert.equal(plan.search.max_price,250);
});

test("an explicit vegetarian request stays stricter than a non-veg profile", () => {
  const plan = planSearch("I am vegetarian, suggest dinner",profile);
  assert.ok("search" in plan);
  assert.equal(plan.search?.diet,"veg");
  assert.equal(plan.requestedDiet,"veg");
});

test("Hindi-script speech keeps dish names, quantities and an allergen restriction", () => {
  const spoken = "मुझे दो मसाला डोसा और एक इडली चाहिए, बिना मूंगफली";
  assert.deepEqual(requestedDishList(spoken).map(item=>[item.name,item.quantity]),
    [["masala dosa",2],["idli",1]]);
  assert.ok(planSearch(spoken,profile).search?.allergens.includes("peanut"));
  assert.match(normalizeHinglish("मुझे जैन खाना चाहिए"),/jain/);
});

test("a common Chrome speech homophone still resolves to the requested dish", () => {
  assert.deepEqual(requestedDishList("one masala dosa and one plane roast").map(item=>item.name),
    ["masala dosa","plain roast"]);
});

test("a spoken correction does not double the dish in a multi-item order", () => {
  const items = requestedDishList("One masala dosa, two plain rows roast roast, I mean two plain rose, and one rasmalai");
  assert.deepEqual(items.map(item=>[item.name,item.quantity]),
    [["masala dosa",1],["plain roast",2],["rasmalai",1]]);
});
