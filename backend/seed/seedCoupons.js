// Seed default coupons:  node seed/seedCoupons.js
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import couponModel from "../models/couponModel.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  // Create the campaign once. Later admin edits are never overwritten by rerunning this script.
  await couponModel.updateOne({code:"NEW20"},{$setOnInsert:{
    code:"NEW20", description:"20% off your first order, up to Rs.500. Food subtotal Rs.100 minimum.",
    type:"percent",value:20,minOrder:100,maxDiscount:500,firstOrderOnly:true,active:true
  }},{upsert:true});
  console.log("NEW20 campaign is present; existing campaigns were not changed.");
  await mongoose.disconnect();
};

run().catch((e) => { console.error(e.message); process.exit(1); });
