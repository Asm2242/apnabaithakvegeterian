import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import DairyProduct from "../models/dairyProductModel.js";
import User from "../models/userModel.js";
import router from "../routes/dairyRoute.js";

test("public and admin dairy workflows use the correct data and permissions", async (t) => {
  const secret = "local-dairy-test-secret";
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });
  const admin = jwt.sign({ id: "test-admin" }, secret);
  const shopper = jwt.sign({ id: "test-shopper" }, secret);
  t.mock.method(User, "findById", async (id) => ({ active: true, role: id === "test-admin" ? "admin" : "user" }));
  const rows = [];
  const validId = "000000000000000000000001";
  const query = (data) => ({ select() { return this; }, sort() { return this; }, lean: async () => data });
  t.mock.method(DairyProduct, "find", (filter) =>
    query(filter?.published ? rows.filter((row) => row.published) : rows));
  t.mock.method(DairyProduct, "create", async (fields) => {
    const row = { ...fields, _id: validId };
    rows.push(row);
    return row;
  });
  t.mock.method(DairyProduct, "findByIdAndUpdate", (id, update) => {
    const row = rows.find((entry) => entry._id === id);
    return query(row ? Object.assign(row, update.$set) : null);
  });
  const app = express();
  app.use(express.json());
  app.use("/api/dairy", router);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const root = "http://127.0.0.1:" + server.address().port + "/api/dairy";
  const example = { name: "Amul Taaza", pack: "500 ml", pricePaise: 2800, stock: 2, published: false };
  const request = async (path, method = "GET", token, body) => {
    const result = await fetch(root + path, {
      method, headers: { ...(token && { token }), ...(body && { "content-type": "application/json" }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: result.status, json: await result.json() };
  };
  assert.equal((await request("/admin/products", "GET")).json.success, false);
  assert.equal((await request("/admin/products", "POST", shopper, example)).json.success, false);
  assert.equal(rows.length, 0);
  assert.equal((await request("/admin/products", "POST", admin, example)).status, 201);
  assert.equal((await request("/admin/products", "GET", admin)).json.data[0].stock, 2);
  assert.deepEqual((await request("/products")).json.data, []);
  assert.equal((await request("/admin/products/" + validId, "PATCH", admin, { ...example, stock: -2 })).status, 400);
  assert.equal((await request("/admin/products/" + validId, "PATCH", admin, { ...example, published: true })).json.success, true);
  let [shown] = (await request("/products")).json.data;
  assert.equal(shown.pricePaise, 2800);
  assert.equal(shown.inStock, true);
  assert.equal(shown.stock, undefined);
  await request("/admin/products/" + validId, "PATCH", admin, { ...example, stock: 0, published: true });
  [shown] = (await request("/products")).json.data;
  assert.equal(shown.inStock, false);
});
