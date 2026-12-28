import foodModel from "../models/foodModel.js";
import { applyPriceBatch, PriceBatchError } from "../utils/bulkPrices.js";

export async function bulkPrices(req,res) {
  try {
    const result = await applyPriceBatch(foodModel,req.body?.updates);
    return res.json({success:true,...result});
  } catch (error) {
    if (error instanceof PriceBatchError)
      return res.status(error.status).json({success:false,message:error.message});
    console.error("Bulk price update failed",error.name);
    // A transaction failure must never fall back to individual writes.
    return res.status(503).json({success:false,message:"Could not complete the atomic price batch. Refresh before retrying."});
  }
}
