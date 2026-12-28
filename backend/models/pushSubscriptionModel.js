import mongoose from "mongoose";

const schema = new mongoose.Schema({
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
        p256dh: { type: String, required: true },
        auth: { type: String, required: true }
    },
    riderAlerts: {type:Boolean,default:false},
    menuUpdates: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("pushSubscription", schema);
