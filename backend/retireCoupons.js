import Coupon from "./models/couponModel.js";
import Message from "./models/customerMessageModel.js";

// One-off production cleanup. Match the observed catalogue and exclude later creations/edits.
export async function retireCoupons() {
  if (process.env.RENDER !== "true") return;
  const anchor = { _id: "6aad8a3de3287fae9f764720", code: "BAITHAK10" };
  const cutoff = new Date("2026-12-20T07:39:15Z");
  const old = { createdAt: { $lte: cutoff }, updatedAt: { $lte: cutoff } };
  if (!await Coupon.exists({ ...anchor, ...old })) return;
  // Detach only coupon cards. Preserve chat text, read status and the order ledger.
  const detached = await Message.updateMany({
    from: "restaurant", kind: "gift", couponCode: { $type: "string", $ne: "" },
    createdAt: { $lte: cutoff }
  }, { $set: { couponCode: "", kind: "message" } });
  const removed = await Coupon.deleteMany(old);
  console.log("Retired old coupons", removed.deletedCount, "Detached gift cards", detached.modifiedCount);
}
