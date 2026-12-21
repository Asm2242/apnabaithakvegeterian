import {test} from "node:test";
import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import Order from "../models/orderModel.js";

test("delivery holds require an admin decision on the current report",async t=>{
 process.env.JWT_SECRET="dispatch-fixture";
 process.env.RAZORPAY_KEY_ID="fixture";
 process.env.RAZORPAY_SECRET="fixture";
 const {default:router}=await import("../routes/riderRoute.js");
 const app=express();
 app.use(express.json(),router);
 const server=app.listen(0,"127.0.0.1");
 t.after(()=>server.close());
 await new Promise(resolve=>server.once("listening",resolve));
 const post=async(path,id,params)=>{
   const res=await fetch("http://127.0.0.1:"+server.address().port+path,{method:"POST",headers:{"content-type":"application/json",token:jwt.sign({id},process.env.JWT_SECRET)},body:JSON.stringify({orderId:"test",...params})});
   return res.json();
 };
 t.mock.method(User,"findById",async role=>({role,active:true}));
 const report={riderIssue:"Customer unreachable",riderIssueAt:"2026-12-20T18:30:00.000Z"};
 t.mock.method(Order,"findOne",async()=>({...report,status:"OUT_FOR_DELIVERY",paymentStatus:"PAID"}));
 let writes=0;
 t.mock.method(Order,"updateOne",async(q,u)=>{
   writes++;
   assert.equal(q.status,"OUT_FOR_DELIVERY");
   assert.equal(q.riderIssue,report.riderIssue);
   assert.equal(u.$set.riderIssue,"");
   assert.equal(u.$push.dispatchDecisions.approvedBy,"admin");
   return {modifiedCount:Number(q.riderIssueAt===report.riderIssueAt)};
 });
 assert.equal((await post("/issue","rider",{riderIssue:""})).success,false);
 assert.equal((await post("/status","rider",{status:"DELIVERED"})).success,false);
 assert.equal((await post("/resolve-issue","rider",report)).success,false);
 assert.equal(writes,0);
 assert.equal((await post("/resolve-issue","admin",{...report,riderIssueAt:null})).success,false);
 assert.equal((await post("/resolve-issue","admin",report)).success,true);
 assert.equal(writes,2);
});
