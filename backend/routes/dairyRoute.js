import express from "express";
import mongoose from "mongoose";
import DairyProduct from "../models/dairyProductModel.js";
import { adminAuth } from "../middleware/auth.js";
import { publicDairyProduct, readDairyProduct } from "../utils/dairyCatalog.js";

const router = express.Router();
const readError = (res) => res.status(503).json({ success: false, message: "Dairy catalogue unavailable. Please try again." });

router.get("/products", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const rows = await DairyProduct.find({ published: true })
      .select("name pack description pricePaise stock").sort({ name: 1, pack: 1 }).lean();
    return res.json({ success: true, data: rows.map(publicDairyProduct) });
  } catch { return readError(res); }
});

router.use("/admin", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  req.body ||= {};
  next();
}, adminAuth);

router.get("/admin/products", async (_req, res) => {
  try {
    const rows = await DairyProduct.find().sort({ name: 1, pack: 1 }).lean();
    return res.json({ success: true, data: rows });
  } catch { return readError(res); }
});

router.post("/admin/products", async (req, res) => {
  const fields = readDairyProduct(req.body);
  if (!fields) return res.status(400).json({ success: false, message: "Check the product, pack, price and stock fields." });
  try {
    const row = await DairyProduct.create(fields);
    return res.status(201).json({ success: true, data: row });
  } catch { return readError(res); }
});

router.patch("/admin/products/:id", async (req, res) => {
  const { id } = req.params;
  const fields = readDairyProduct(req.body);
  if (!mongoose.isObjectIdOrHexString(id) || !fields) {
    return res.status(400).json({ success: false, message: "Check the product ID, pack, price and stock fields." });
  }
  try {
    const row = await DairyProduct.findByIdAndUpdate(id, { $set: fields }, { new: true, runValidators: true }).lean();
    if (!row) return res.status(404).json({ success: false, message: "Product not found." });
    return res.json({ success: true, data: row });
  } catch { return readError(res); }
});

export default router;
