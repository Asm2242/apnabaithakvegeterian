import express from "express";
import bcrypt from "bcrypt";
import {adminAuth,roleMiddleware} from "../middleware/auth.js";
import {orderStatusUpdate} from "../utils/orderProgress.js";
import Order from "../models/orderModel.js";
import User from "../models/userModel.js";

const shop=express.Router();
const staff=roleMiddleware(["admin","kitchen"]);
const wrap=fn=>async(req,res)=>{
 try{await fn(req,res);}
 catch(e){res.status(e.code===11000?409:400).json({success:false,message:e.code===11000?"Email already in use":"Unable to complete request"});}
};
shop.get("/staff",adminAuth,wrap(async(req,res)=>{
 const data=await User.find({role:"kitchen"}).select("name email active").lean();
 res.json({success:true,data});
}));
shop.post("/staff",adminAuth,wrap(async(req,res)=>{
 const {name,email,password}=req.body;
 if(typeof name!=="string"||!name.trim()||name.length>70||typeof email!=="string"||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=="string"||password.length<12||Buffer.byteLength(password)>72)return res.status(400).json({success:false,message:"Check details and use a password of 12–72 bytes."});
 await User.create({name:name.trim(),email:email.toLowerCase(),password:await bcrypt.hash(password,12),role:"kitchen"});
 res.json({success:true});
}));
shop.post("/disable",adminAuth,wrap(async(req,res)=>{
 const result=await User.updateOne({_id:req.body.id,role:"kitchen"},{$set:{active:false}});
 res.json({success:!!result.matchedCount});
}));
const open={paymentStatus:{$in:["COD","PAID"]}};
shop.get("/tickets",staff,wrap(async(req,res)=>{
 const rows=await Order.find({...open,status:{$in:["CONFIRMED","PREPARING","READY"]}})
  .select("date status mode items.name items.qty items.quantity items.size notes scheduledFor").sort({date:1}).lean();
 res.set("Cache-Control","no-store").json({success:true,data:rows});
}));
shop.post("/advance",staff,wrap(async(req,res)=>{
 const {id,status}=req.body;
 if(!["CONFIRMED","PREPARING"].includes(status))return res.sendStatus(400);
 const next=status==="CONFIRMED"?"PREPARING":"READY";
 const result=await Order.updateOne({...open,_id:id,status},{$set:orderStatusUpdate(next)});
 res.json({success:!!result.modifiedCount});
}));
export default shop;
