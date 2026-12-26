import {refund} from "../controllers/settlements.js";
import operations from "./operations.js";
import express from 'express';
import { listCustomers, setCustomerActive, stats, new20Stats, getSettings, updateSettings } from '../controllers/adminController.js';
import { chat } from '../controllers/botController.js';
import { adminAuth } from '../middleware/auth.js';

import Order from "../models/orderModel.js";
const adminRouter = express.Router();
adminRouter.post("/refund",adminAuth,refund);
adminRouter.use("/operations",operations);
adminRouter.get("/rewards",adminAuth,async(req,res)=>{
  try {
    const [totals]=await Order.aggregate([
      {$match:{status:"DELIVERED",$or:[{paymentStatus:"PAID"},{paymentStatus:"COD",cashCollected:true}]}},
      {$group:{_id:null,discount:{$sum:"$discount"},issued:{$sum:"$walletCredit"},used:{$sum:"$walletUsed"}}}
    ]);
    res.json(totals||{discount:0,issued:0,used:0});
  } catch { res.status(503).json({message:"Report unavailable"}); }
});

// customer management
adminRouter.get("/customers", adminAuth, listCustomers);
adminRouter.post("/customer/active", adminAuth, setCustomerActive);
// dashboard counters
adminRouter.get("/stats", adminAuth, stats);
adminRouter.get("/campaign/new20", adminAuth, new20Stats);
// AI helper chat
adminRouter.post("/bot", adminAuth, chat);
// shop switches (online payment on/off)
adminRouter.get("/settings", adminAuth, getSettings);
adminRouter.post("/settings", adminAuth, updateSettings);

export default adminRouter;
