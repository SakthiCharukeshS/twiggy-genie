import test from "node:test";
import assert from "node:assert/strict";
import {planSearch} from "./genie.js";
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
