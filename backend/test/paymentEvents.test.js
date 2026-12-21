import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {authentic,refundPatch} from "../utils/paymentEvents.js";
test("require correct webhook secret and original body",()=>{
 const raw=Buffer.from('{"event":"test"}');
 const sig=createHmac("sha256","example").update(raw).digest("hex");
 assert.ok(authentic(raw,sig,"example"));
 assert.ok(!authentic(raw,sig,undefined));
 assert.ok(!authentic(Buffer.from("changed"),sig,"example"));
});
test("only full verified refund changes payment status",()=>{
 const order={amount:42,razorpayOrderId:"o",razorpayPaymentId:"p"};
 const payment={id:"p",order_id:"o",amount:4200,amount_refunded:4200,status:"refunded",currency:"INR"};
 assert.equal(refundPatch(order,payment).paymentStatus,"REFUNDED");
 assert.equal(refundPatch(order,{...payment,amount_refunded:500}).paymentStatus,undefined);
 for(const change of [{amount:42},{order_id:"x"},{currency:"USD"},{id:"other"}])assert.throws(()=>refundPatch(order,{...payment,...change}));
});
