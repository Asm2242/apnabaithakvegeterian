import Order from "../models/orderModel.js";
import { homePipeline, homeInsights } from "../utils/homeInsights.js";

let snapshot;
let expires = 0;
let pending;

export async function getHome(req, res) {
  try {
    if (!snapshot || expires <= Date.now()) {
      pending ??= Order.aggregate(homePipeline()).option({ maxTimeMS: 5000 })
        .then(([result]) => {
          snapshot = homeInsights(result);
          expires = Date.now() + 300000;
        }).finally(() => { pending = null; });
      await pending;
    }
    res.set("Cache-Control", "public, max-age=60");
    res.json({ success:true, data:snapshot });
  } catch {
    res.status(503).json({ success:false, message:"Could not load restaurant highlights." });
  }
}
