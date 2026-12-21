import Razorpay from "razorpay";
import { randomUUID } from "node:crypto";
import TopUp from "../models/walletTopUp.js";
import { getSetting,isOnlinePaymentOn } from "../utils/settings.js";

const gateway = () => new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_SECRET,
});

export function topUpAmount(rupees) {
  return Number.isSafeInteger(rupees) && rupees >= 1 && rupees <= 5000 ? rupees * 100 : null;
}

export async function startTopUp(req, res) {
  const amount = topUpAmount(req.body.amount);
  if (!amount) return res.status(400).json({success:false, message:"Enter ₹1 to ₹5,000 in whole rupees."});
  try {
    if (!req.user.phoneVerified || await getSetting("pauseTopUps") || !await isOnlinePaymentOn() ||
        !process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_SECRET)
      return res.status(403).json({success:false, message:"Online top-ups are currently unavailable."});
    const order = await gateway().orders.create({ currency:"INR", amount, receipt:"wal_" + randomUUID() });
    await TopUp.create({ _id:order.id, userId:req.user._id, amountPaise:amount });
    res.json({ success:true, orderId:order.id, amount, key:process.env.RAZORPAY_KEY_ID });
  } catch {
    res.status(503).json({success:false, message:"Could not start the top-up. Please retry."});
  }
}

// Verify directly with Razorpay using our saved order, including after a lost callback.
// A repeat or concurrent callback reads the same ledger row, never increments a counter.
export async function reconcile(userId, orderId, fetchPayments, model = TopUp) {
  const match = { _id:orderId, userId };
  const row = await model.findOne(match).lean();
  if (!row) return "unknown";
  if (row.paidAt) return "credited";
  const result = await fetchPayments(row._id);
  const payment = result.items.find(p => p.order_id === row._id && p.amount === row.amountPaise &&
    p.currency === "INR" && p.status === "captured" && p.captured === true &&
    p.amount_refunded === 0 && typeof p.id === "string" && p.id);
  if (!payment) return "pending";
  const { modifiedCount } = await model.updateOne({...match, paidAt:null},
    { $set:{ paymentId:payment.id, paidAt:new Date() } });
  if (modifiedCount || await model.exists({...match, paymentId:payment.id})) return "credited";
  return "pending";
}

export async function verifyTopUp(req, res) {
  const id = req.body.orderId;
  if (typeof id !== "string" || !/^order_[A-Za-z0-9]{1,64}$/.test(id))
    return res.status(400).json({success:false, message:"Invalid top-up reference."});
  try {
    const state = await reconcile(req.user._id, id, key => gateway().orders.fetchPayments(key));
    if (state === "unknown") return res.status(404).json({success:false, message:"Top-up not found."});
    res.json({success:true, credited:state === "credited"});
  } catch {
    res.status(503).json({success:false, message:"Could not check this payment. Please check again before paying."});
  }
}
