import mongoose from "mongoose";

// Each Razorpay order can fund the wallet once. Unpaid intents have no value.
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  amountPaise: { type: Number, required: true },
  paymentId: { type: String, unique: true, sparse: true },
  paidAt: Date,
}, { timestamps: true });
schema.index({ userId: 1, paidAt: 1, createdAt: -1 });
export default mongoose.models.WalletTopUp || mongoose.model("WalletTopUp", schema);
