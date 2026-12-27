import test from "node:test";
import assert from "node:assert/strict";
import { featuredMenu } from "../../frontend/src/lib/menuOrder.js";

test("featured menu keeps related dishes together, preserving source and search relevance", () => {
  const dishes = ["Rice", "Veg Noodles", "Paneer Pizza", "Fried Rice", "Butter Noodles", "Onion Pizza", "New"].map(name => ({
    name, category: name.includes("Pizza") ? "Pizza" : name === "New" ? "Other" : "Chinese"
  }));
  const names = scores => featuredMenu(dishes, scores).map(dish => dish.name);
  assert.deepEqual(names(new Map()), ["Onion Pizza", "Paneer Pizza", "Veg Noodles", "Butter Noodles", "Fried Rice", "Rice", "New"]);
  assert.equal(dishes[0].name, "Rice");
  assert.equal(names(new Map([[dishes[0], 3]]))[0], "Rice");
  dishes[5].available = false;
  assert.equal(names(new Map()).at(-1), "Onion Pizza");
});
