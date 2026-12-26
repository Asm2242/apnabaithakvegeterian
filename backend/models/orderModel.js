import mongoose from "mongoose";

const orderSchema = new mongoose.Schema({
    riderIssue:String, riderIssueAt:Date,
    dispatchDecisions:{type:[{issue:String,reportedAt:Date,approvedBy:String,at:Date}],select:false},
    secureDrop:Boolean, dropBlockedUntil:Date,
    attemptKey:{type:String,unique:true,sparse:true},
    userId: { type: String, required: true },
    customerName: { type: String, default: "" },
    phone: { type: String, default: "" },
    items: { type: Array, required: true },
    amount: { type: Number, required: true },
    subtotal: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    walletUsed: { type: Number, default: 0, min: 0 },
    walletCredit: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, default: "" },
    deliveryCharge: { type: Number, default: 0 },
    address: { type: Object, required: true },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    landmark: { type: String, default: "" },
    notes: { type: String, default: "" },
    scheduledFor:Date, deliveryNote:String, contactless:Boolean,
    mode: { type: String, enum: ["delivery", "takeaway"], default: "delivery" },
    // PLACED -> CONFIRMED -> PREPARING -> READY -> OUT_FOR_DELIVERY -> DELIVERED
    // CANCELLED anytime
    status: { type: String, default: "PLACED" },
    date: { type: Date, default: Date.now },
    statusTimes: { type: Map, of: Date },
    // online (Razorpay) or COD
    paymentMethod: { type: String, enum: ["online", "cod", "wallet"], default: "online" },
    // PENDING / PAID / COD / FAILED / REFUNDED
    paymentStatus: { type: String, default: "PENDING" },
    payment: { type: Boolean, default: false },
    // rider confirms cash received on COD delivery
    cashCollected: { type: Boolean, default: false },
    razorpayOrderId: { type: String, default: "" },
    razorpayPaymentId: { type: String, default: "" },
    refundState:String, refundId:String, refundApprovedBy:String,
    // doorstep Razorpay payment link (rider QR)
    razorpayLinkId: { type: String, default: "" },
    razorpayLinkUrl: { type: String, default: "" },
    // assigned delivery partner (users._id with role=rider)
    riderId: { type: String, default: "" },
    otpVerified: { type: Boolean, default: false }
})

orderSchema.index({riderId: 1, date: -1});
orderSchema.index({date: -1});
orderSchema.index({status: 1, paymentStatus: 1, date: -1});
orderSchema.index({userId: 1, date: -1});
const orderModel = mongoose.models.order || mongoose.model("order", orderSchema);
export default orderModel;
