import Razorpay from "razorpay";
import Order from "../models/orderModel.js";
import {authentic,matchesPayment,refundPatch} from "../utils/paymentEvents.js";
import {withWallet} from "../utils/wallet.js";
import {notifyOwnerNewOrder} from "../utils/notify.js";
const gateway=()=>new Razorpay({key_id:process.env.RAZORPAY_KEY_ID,key_secret:process.env.RAZORPAY_SECRET}).payments;
export async function refund(req,res){
 const {_id,approve}=req.body;
 const filter={_id,status:"CANCELLED",paymentStatus:"PAID",paymentMethod:"online"};
 let locked=false;
 try{
  const order=await Order.findOne(filter);
  if(!order?.razorpayPaymentId)return res.json({success:false,message:"Check payment manually in Razorpay."});
  const api=gateway(),p=await api.fetch(order.razorpayPaymentId);
  const patch=refundPatch(order,p);
  if(Object.keys(patch).length){
   await Order.updateOne(filter,{$set:patch});
   return res.json({success:true,message:patch.refundState});
  }
  if(approve!==true||p.status!=="captured"||p.amount_refunded!==0)
   return res.json({success:true,message:"Full refund not confirmed. Check Razorpay."});
  const result=await Order.updateOne({...filter,refundState:null,amount:order.amount,razorpayPaymentId:p.id},
   {$set:{refundState:"Submitted for review",refundApprovedBy:req.body.userId}});
  if(!result.modifiedCount)return res.json({success:false,message:"Already submitted. Check Razorpay."});
  locked=true;
  const r=await api.refund(p.id,{amount:p.amount,receipt:String(order._id)});
  if(!r.id||r.payment_id!==p.id||r.amount!==p.amount)throw Error();
  await Order.updateOne({...filter,refundState:"Submitted for review"},{$set:{refundId:r.id,refundState:r.status==="failed"?"Needs review":"Processing"}});
  res.json({success:true,message:"Refund submitted. Check status for confirmation."});
 }catch{
  res.json({success:false,message:locked?"Submission uncertain. Check Razorpay before any further action.":"Unable to confirm payment. Check Razorpay."});
 }
}
export async function webhook(req,res){
 if(!authentic(req.body,req.get("x-razorpay-signature"),process.env.RAZORPAY_WEBHOOK_SECRET))return res.sendStatus(401);
 try{
  const {event,payload}=JSON.parse(req.body);
  if(!["payment.captured","refund.processed","refund.failed"].includes(event))return res.sendStatus(200);
  const id=payload?.payment?.entity?.id||payload?.refund?.entity?.payment_id;
  if(!id)return res.sendStatus(400);
  const p=await gateway().fetch(id);
  if(!p.order_id)return res.sendStatus(200);
  const order=await Order.findOne({razorpayOrderId:p.order_id});
  if(!order)return res.sendStatus(200);
  if(!matchesPayment(order,p))return res.sendStatus(409);
  if(event==="payment.captured"&&p.status==="captured"&&p.amount_refunded===0&&["FAILED","PENDING"].includes(order.paymentStatus)){
   const filter={_id:order._id,paymentStatus:order.paymentStatus,status:order.status};
   const set={payment:true,paymentStatus:"PAID",razorpayPaymentId:p.id};
   if(order.status==="CANCELLED")await Order.updateOne(filter,{$set:set});
   else{
    const paid=await withWallet(order,session=>Order.findOneAndUpdate(filter,{$set:set},{new:true,session}),true);
    if(paid)notifyOwnerNewOrder(paid);
   }
  }else if(order.status==="CANCELLED"&&order.paymentStatus==="PAID"){
   const patch=refundPatch(order,p);
   if(!patch.refundState&&event==="refund.failed"&&order.refundId===payload.refund?.entity?.id)patch.refundState="Needs review";
   if(patch.refundState)await Order.updateOne({_id:order._id,paymentStatus:"PAID"},{$set:patch});
  }
  res.sendStatus(200);
 }catch{res.sendStatus(503);}
}
