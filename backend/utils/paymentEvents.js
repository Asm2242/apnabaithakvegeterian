import crypto from "node:crypto";
export function authentic(raw,signature,secret){
 if(!secret||!Buffer.isBuffer(raw)||!/^\w{64}$/.test(signature||""))return false;
 const expected=crypto.createHmac("sha256",secret).update(raw).digest("hex");
 return crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(signature));
}
export function matchesPayment(o,p){
 return !!o.razorpayOrderId && !!p?.id && p.order_id===o.razorpayOrderId &&
  (!o.razorpayPaymentId||o.razorpayPaymentId===p.id) && p.currency==="INR" &&
  p.amount===Math.round(o.amount*100) && p.amount>0;
}
export function refundPatch(o,p){
 if(!matchesPayment(o,p)||!o.razorpayPaymentId)throw Error("Payment mismatch");
 if(p.status==="refunded"&&p.amount_refunded===p.amount)return {refundState:"Processed",paymentStatus:"REFUNDED"};
 if(p.amount_refunded>0)return {refundState:"Partial refund — review"};
 return {};
}
