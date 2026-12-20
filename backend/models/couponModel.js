import mongoose from "mongoose";

// For a gift, value is the upper bound on the chosen menu price.
const couponSchema = new mongoose.Schema({
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: "" },
    type: { type: String, enum: ["flat", "percent", "gift"], default: "flat" },
    value: { type: Number, required: true },
    minItemPrice: { type: Number, default: 0, min: 0 },
    inclusive: { type: Boolean, default: false },
    repeatEvery: { type: Number, default: 0, min: 0 },
    repeatValue: { type: Number, default: 0, min: 0 },
    minOrder: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: null },
    firstOrderOnly: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null }
}, { timestamps: true })

const couponModel = mongoose.models.coupon || mongoose.model("coupon", couponSchema);
export default couponModel;
