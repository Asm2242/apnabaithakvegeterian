import express from "express";
import mongoose from "mongoose";
import {adminAuth} from "../middleware/auth.js";
import Order from "../models/orderModel.js";

const router=express.Router();
const Entry=mongoose.model("OperationEntry",new mongoose.Schema({
  _id:String, day:{type:String,index:true}, operator:String, label:String, unit:String, value:Number
},{timestamps:true}));
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
const units=["₹","kg","L","pcs"];
router.post("/",adminAuth,async(req,res)=>{
  const {id,label,unit,value}=req.body;
  if(typeof id!=="string" || !/^[0-9a-f-]{36}$/i.test(id) || typeof label!=="string" || !label.trim() || label.length>70 ||
    !units.includes(unit) || !Number.isFinite(value) || (!value || Math.abs(value)>1e7) || (unit==="pcs"&&!Number.isInteger(value)))
    return res.status(400).json({message:"Check entry details"});
  try{
    await Entry.updateOne({_id:String(id)},{$setOnInsert:{day:today(),operator:req.user.id,label:label.trim(),unit,value:Math.round(value*(unit==="₹"?100:1000))}},{upsert:true});
    res.json({success:true});
  }catch{res.status(503).json({message:"Save failed"});}
});
router.get("/",adminAuth,async(req,res)=>{
  const day=req.query.day||today();
  const start=new Date(day+"T00:00:00+05:30");
  if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(+start))return res.sendStatus(400);
  try{
    const [entries,stock,sales]=await Promise.all([
      Entry.find({day}).sort({createdAt:-1}).select("-operator").lean(),
      Entry.aggregate([{$match:{unit:{$ne:"₹"},day:{$lte:day}}},{$group:{_id:{name:{$toLower:"$label"},unit:"$unit"},qty:{$sum:"$value"}}},{$sort:{"_id.name":1}}]),
      Order.aggregate([{$match:{status:"DELIVERED","statusTimes.DELIVERED":{$gte:start,$lt:new Date(+start+86400000)},$or:[{paymentStatus:"PAID"},{paymentStatus:"COD",cashCollected:true}]}},
        {$group:{_id:"$riderId",orders:{$sum:1},cash:{$sum:{$cond:[{$eq:["$paymentStatus","COD"]},"$amount",0]}},collected:{$sum:"$amount"},wallet:{$sum:"$walletUsed"}}}])
    ]);
    res.json({day,entries,stock,sales});
  }catch{res.sendStatus(503);}
});
export default router;
