import assert from "node:assert/strict";
import test from "node:test";
import { publicDairyProduct, readDairyProduct } from "../utils/dairyCatalog.js";

const item = {
  name: " Amul Taaza ", pack: " 500 ml ", description: " Milk ",
  pricePaise: 2800, stock: 5, published: false, unrelated: "ignored",
};

test("accepts controlled fields without changing money precision", () => {
  assert.deepEqual(readDairyProduct(item), {
    name: "Amul Taaza", pack: "500 ml", description: "Milk",
    pricePaise: 2800, stock: 5, published: false,
  });
});

test("rejects malformed stock, money and display status", () => {
  for (const extra of [
    { stock: -1 }, { stock: 1.5 }, { stock: "10" }, { stock: 100001 },
    { pricePaise: -1 }, { pricePaise: 2.5 }, { pricePaise: "2800" }, { pack: " " },
    { published: "true" }, { name: null }, { description: "x".repeat(301) },
  ]) assert.equal(readDairyProduct({ ...item, ...extra }), null);
});

test("allows an out-of-stock product without a listed price", () => {
  const saved = readDairyProduct({ ...item, pricePaise: null, stock: 0 });
  assert.ok(saved);
  assert.equal(saved.pricePaise, null);
  assert.equal(saved.stock, 0);
});

test("public catalogue exposes availability, not internal counts or flags", () => {
  const row = publicDairyProduct({ ...item, _id: 12 });
  assert.deepEqual(Object.keys(row).sort(), ["_id", "description", "inStock", "name", "pack", "pricePaise"]);
  assert.equal(row.inStock, true);
  assert.equal(publicDairyProduct({ ...item, stock: 0 }).inStock, false);
});
