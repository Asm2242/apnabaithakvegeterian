import test from "node:test";
import assert from "node:assert/strict";
import Food from "../models/foodModel.js";
import Setting from "../models/settingModel.js";
import { chilledMenu, installChilledMenu } from "../seed/chilledMenu.js";
import { menuPrice } from "../utils/delivery.js";

test("each fridge pack can be ordered independently at its menu price", () => {
  assert.equal(new Set(chilledMenu.map(p => p.name)).size,16);
  for (const item of chilledMenu) {
    const food = new Food(item);
    assert.equal(food.validateSync(), undefined);
    assert.equal(menuPrice(food, "Regular"), item.price);
    assert.equal(menuPrice(food, "Half"), null);
  }
  const prices = prefix => chilledMenu.filter(item => item.name.startsWith(prefix)).map(item => item.price).sort((a,b) => a-b);
  assert.deepEqual(prices("Kinley"), [10,20,30]);
  assert.deepEqual(prices("Amul Masti"), [10,37]);
  assert.deepEqual(prices("Amul Rabdi"), [30]);
});

test("onboarding adds packs once without changing existing menu entries", async t => {
  const previous = process.env.RENDER;
  process.env.RENDER = "true";
  t.after(() => { if (previous === undefined) delete process.env.RENDER; else process.env.RENDER = previous; });
  let complete = false;
  t.mock.method(Setting,"exists",async () => complete);
  t.mock.method(Food,"exists",async () => true);
  t.mock.method(Setting,"updateOne",async () => { complete = true; });
  const writes = t.mock.method(Food.collection,"bulkWrite",async ops => {
    assert.equal(ops.length,16);
    assert.equal(new Set(ops.map(op => String(op.updateOne.update.$setOnInsert._id))).size,16);
    for (const { updateOne } of ops) {
      assert.ok(updateOne.upsert);
      assert.equal(updateOne.filter.name,updateOne.update.$setOnInsert.name);
      assert.deepEqual(Object.keys(updateOne.update), ["$setOnInsert"]);
    }
    return { acknowledged:true };
  });
  await installChilledMenu();
  await installChilledMenu();
  assert.equal(writes.mock.callCount(),1);
});
