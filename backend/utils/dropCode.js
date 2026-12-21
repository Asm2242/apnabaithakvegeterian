import {createHmac} from "node:crypto";
import Order from "../models/orderModel.js";

export function dropCode(order) {
  if (!order.secureDrop || order.status!=="OUT_FOR_DELIVERY") return null;
  return String(createHmac("sha256",process.env.JWT_SECRET)
    .update("drop-v1:"+order._id+":"+order.riderId).digest().readUInt32BE(0)%1000000).padStart(6,"0");
}

export async function checkDrop(order, code) {
  if (!order.secureDrop) return true;
  if (!code || code!==dropCode(order)) {
    await Order.updateOne({_id:order._id,status:"OUT_FOR_DELIVERY"},{$set:{dropBlockedUntil:new Date(Date.now()+10000)}});
    return false;
  }
  return !await Order.exists({_id:order._id,dropBlockedUntil:{$gt:new Date()}});
}
