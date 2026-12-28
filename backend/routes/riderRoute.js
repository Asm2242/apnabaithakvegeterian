import Subscription from "../models/pushSubscriptionModel.js";
import { pushKeys, validatePushSubscription } from "../utils/customerPush.js";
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
    if(!["Customer unreachable","Delivery blocked","Need assistance"].includes(riderIssue)) return res.json({success:false,message:"Invalid report"});
    const result=await Order.updateOne({_id:orderId,riderId:req.body.userId,status:"OUT_FOR_DELIVERY",riderIssue:{$in:[null,""]}},{$set:{riderIssue,riderIssueAt:new Date()}});
    res.json({success:!!result.matchedCount,message:result.matchedCount?"Updated":"Check assignment"});
  }catch{res.status(400).json({success:false,message:"Unable to report"});}
});
riderRouter.post("/resolve-issue",adminAuth,async(req,res)=>{
  const {orderId,riderIssue,riderIssueAt}=req.body;
  if(typeof orderId!=="string" || typeof riderIssue!=="string" || !riderIssue || (riderIssueAt!=null && typeof riderIssueAt!=="string"))
    return res.status(400).json({success:false,message:"Invalid report"});
  try{
    const result=await Order.updateOne({_id:orderId,status:"OUT_FOR_DELIVERY",riderIssue,riderIssueAt:riderIssueAt??null},
      {$set:{riderIssue:""},$push:{dispatchDecisions:{issue:riderIssue,reportedAt:riderIssueAt,approvedBy:req.body.userId,at:new Date()}}});
    res.json({success:!!result.modifiedCount,message:result.modifiedCount?"Rider can continue":"Report changed. Refresh the order."});
  }catch{res.status(400).json({success:false,message:"Unable to resolve report"});}
});
riderRouter.post("/location", riderAuth, updateLocation);
riderRouter.post("/collect", riderAuth, collectCash);
riderRouter.post("/paylink", riderAuth, payLink);
riderRouter.post("/paycheck", riderAuth, payCheck);
// admin: all riders
riderRouter.get("/list", adminAuth, listRiders);



riderRouter.get("/push/key", riderAuth, async (_req,res) => {
  try { res.json({success:true, publicKey:(await pushKeys()).publicKey}); }
  catch { res.status(503).json({success:false}); }
});
riderRouter.post("/push/subscribe", riderAuth, rateLimit({windowMs:60000,max:12}), async (req,res) => {
  const {subscription,userId} = req.body;
  if (!validatePushSubscription(subscription)) return res.status(400).json({success:false});
  const {endpoint,keys:{p256dh,auth}} = subscription;
  try {
    await Subscription.updateOne({endpoint},{$set:{customerId:userId,keys:{p256dh,auth},menuUpdates:false,riderAlerts:true}},{upsert:true});
    res.json({success:true});
  } catch { res.status(503).json({success:false}); }
});
riderRouter.post("/push/unsubscribe", riderAuth, async (req,res) => {
  if (typeof req.body.endpoint !== "string") return res.sendStatus(400);
  try {
    await Subscription.deleteOne({endpoint:req.body.endpoint,customerId:req.body.userId,riderAlerts:true});
    res.json({success:true});
  } catch { res.status(503).json({success:false}); }
});

export default riderRouter;
