import mongoose from "mongoose";

const schema = new mongoose.Schema({
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    from: { type: String, enum: ["restaurant", "customer"], required: true },
    kind: { type: String, enum: ["message", "reminder", "update", "gift"], default: "message" },
    subject: { type: String, default: "" },
    body: { type: String, required: true },
    couponCode: { type: String, default: "" },
    readAt: { type: Date, default: null }
}, { timestamps: true });

schema.index({ customerId: 1, createdAt: -1 });

export default mongoose.model("customerMessage", schema);
