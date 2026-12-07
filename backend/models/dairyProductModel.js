import mongoose from "mongoose";

const dairyProductSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  pack: { type: String, required: true, trim: true, maxlength: 40 },
  description: { type: String, trim: true, maxlength: 300, default: "" },
  pricePaise: { type: Number, default: null, min: 0, max: 10000000 },
  stock: { type: Number, required: true, min: 0, max: 100000 },
  published: { type: Boolean, default: false },
}, { timestamps: true });

export default mongoose.models.DairyProduct || mongoose.model("DairyProduct", dairyProductSchema);
