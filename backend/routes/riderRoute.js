import Order from "../models/orderModel.js";
import express from 'express';
import {
    createRider, loginRider, myOrders,
    updateDeliveryStatus, updateLocation, listRiders, collectCash,
    payLink, payCheck
} from '../controllers/riderController.js';
import { adminAuth, riderAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const riderRouter = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15 });

// admin creates rider accounts
riderRouter.post("/create", adminAuth, createRider);
// rider login (public — role checked inside)
riderRouter.post("/login", loginLimiter, loginRider);
// rider's assigned orders + status + location
riderRouter.get("/myorders", riderAuth, myOrders);
riderRouter.post("/status", riderAuth, updateDeliveryStatus);
riderRouter.post("/issue",riderAuth,async(req,res)=>{
  try{
    const {orderId,riderIssue}=req.body;
    if(!["Customer unreachable","Delivery blocked","Need assistance",""].includes(riderIssue)) return res.json({success:false,message:"Invalid report"});
    const result=await Order.updateOne({_id:orderId,riderId:req.body.userId,status:"OUT_FOR_DELIVERY"},{$set:{riderIssue}});
    res.json({success:!!result.matchedCount,message:result.matchedCount?"Updated":"Check assignment"});
  }catch{res.status(400).json({success:false,message:"Unable to report"});}
});
riderRouter.post("/location", riderAuth, updateLocation);
riderRouter.post("/collect", riderAuth, collectCash);
riderRouter.post("/paylink", riderAuth, payLink);
riderRouter.post("/paycheck", riderAuth, payCheck);
// admin: all riders
riderRouter.get("/list", adminAuth, listRiders);

export default riderRouter;
