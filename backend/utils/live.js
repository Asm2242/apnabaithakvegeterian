import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import Message from "../models/customerMessageModel.js";
import Setting from "../models/settingModel.js";
import TopUp from "../models/walletTopUp.js";
import Coupon from "../models/couponModel.js";
import User from "../models/userModel.js";
import Order from "../models/orderModel.js";
import Food from "../models/foodModel.js";
import Rider from "../models/riderModel.js";
import Request from "../models/orderRequestModel.js";
import { menuView } from "./dishOptions.js";
import { sendCustomerPush } from "./customerPush.js";

const clients = new Set();
let online = false, menu, expires = 0;
const invalidate = () => { menu = undefined; };

export function menuSnapshot() {
  const read = () => Food.find({}).lean().then(rows => rows.map(menuView));
  if (!online) return read();
  if (!menu || Date.now() >= expires) {
    expires = Date.now() + 60000;
    const pending = read().catch(error => {
      if (menu === pending) invalidate();
      throw error;
    });
    menu = pending;
  }
  return menu;
}

function write(client, event) {
  const { res } = client;
  if (res.destroyed || res.writableEnded) return;
  // Slow clients reconnect and resnapshot instead of queuing unbounded PII.
  if (res.writableLength > 256 * 1024) return res.destroy();
  res.write("data: " + JSON.stringify(event) + "\n\n");
}

export async function live(req, res) {
  const { audience } = req.query;
  const { token } = req.headers;
  if (!["customer","admin","rider"].includes(audience)) return res.sendStatus(400);
  if (!token && audience !== "customer") return res.sendStatus(401);
  let id, exp;
  if (token) {
    let claims;
    try { claims = jwt.verify(token, process.env.JWT_SECRET); }
    catch { return res.sendStatus(401); }
    if (claims.kitchen || !mongoose.isObjectIdOrHexString(claims.id)) return res.sendStatus(403);
    let user;
    try { user = await User.findById(claims.id).select("active role").lean(); }
    catch { return res.sendStatus(503); }
    if (!user || user.active===false || user.role === "kitchen" ||
        (audience !== "customer" && user.role !== audience)) return res.sendStatus(403);
    id = String(user._id);
    exp = claims.exp;
  }
  if (!online) return res.sendStatus(503);
  if (res.destroyed) return;
  res.set({"Content-Type":"text/event-stream","Cache-Control":"private, no-store, no-transform","X-Accel-Buffering":"no"});
  const client = { res, id, audience };
  clients.add(client);
  const expiry = exp && setTimeout(() => res.end(), Math.min(2147483647, Math.max(1,exp*1000-Date.now())));
  res.on("close", () => { clients.delete(client); clearTimeout(expiry); });
  write(client, {type:"ready"});
}

const common = "_id status statusTimes rejectedByAdmin amount paymentMethod paymentStatus cashCollected mode date riderId items".split(" ");
const dispatch = [...common,"refundState","discount","subtotal","walletUsed","walletCredit","deliveryCharge","couponCode","customerName","phone","address","landmark","lat","lng","notes","scheduledFor","deliveryNote","contactless","secureDrop","riderIssue","riderIssueAt"];
const eligible = o => ["PAID","COD"].includes(o.paymentStatus) && o.mode !== "takeaway";
export function orderEvent(o, client, changed, inserted) {
  const { id, audience } = client;
  if (audience === "customer" && (!id || id !== o.userId)) return;
  if (audience === "rider" && (!id || id !== o.riderId || !eligible(o))) {
    // The previous assignee must discard a reassigned order without seeing the new details.
    if (!inserted && ("riderId" in changed || id === o.riderId))
      return {type:"resync"};
    return;
  }
  const keys = audience === "customer" ? [...common,"riderIssue","refundState"] : dispatch;
  const order = Object.fromEntries(keys.map(key => [key,o[key]]));
  if (audience==="admin") {
    order.userId = o.userId;
    order.hasPaymentReference = Boolean(o.razorpayPaymentId);
  }
  return {type:"order",order,inserted};
}

export function pickupAlert(o, changed, inserted) {
  return Boolean(eligible(o) && o.riderId && !["DELIVERED","CANCELLED","OUT_FOR_DELIVERY"].includes(o.status) &&
    (inserted || "riderId" in changed || "paymentStatus" in changed || ["CONFIRMED","READY"].includes(changed.status)));
}

async function notifyRider(o, change) {
  // Only one process sends a push for a given change stream token.
  const claim = await mongoose.connection.db.collection("pickupNotices").updateOne(
    {_id:change._id._data}, {$setOnInsert:{at:new Date()}}, {upsert:true});
  if (!claim.upsertedCount) return;
  await sendCustomerPush({customerId:o.riderId, riderAlerts:true}, {
    title:o.status === "READY" ? "Ready for pickup" : "Delivery assigned",
    body:"Open Apna Baithak Rider to review your delivery.", tag:"pickup-"+o._id
  }, {TTL:300,urgency:"high"});
}

async function publish(change) {
  const { fullDocument:o, ns, operationType, documentKey } = change;
  const inserted = operationType === "insert";
  const changed = change.updateDescription?.updatedFields || {};
  for (const key of change.updateDescription?.removedFields || []) changed[key] = null;
  if (ns.coll === Food.collection.name) {
    invalidate();
    const event = {type:"menu",id:String(documentKey._id),food:o && !o.archived ? menuView(o) : null};
    for (const c of clients) if (c.audience !== "rider") write(c,event);
  } else if (ns.coll === User.collection.name) {
    if (operationType === "update" && !("role" in changed || "active" in changed || "password" in changed)) return;
    for (const c of clients) if (c.id === String(documentKey._id)) c.res.end();
  } else if (ns.coll === Order.collection.name) {
    const delta = operationType === "replace" ? {riderId:o?.riderId} : changed;
    for (const c of clients) {
      if (!o) { if (c.id) write(c,{type:"resync"}); continue; }
      const event = orderEvent(o,c,delta,inserted);
      if (event) write(c,event);
    }
    if (o && pickupAlert(o,delta,inserted)) await notifyRider(o,change);
  } else if (ns.coll === Request.collection.name) {
    for (const c of clients) if (c.audience === "admin" || (c.id && c.id === o?.userId)) write(c,{type:"request"});
  } else if (ns.coll === Message.collection.name) {
    for (const c of clients) if (c.audience === "admin" || (c.id && c.id === String(o?.customerId))) write(c,{type:"message"});
  } else if (ns.coll === Setting.collection.name || ns.coll === Coupon.collection.name) {
    const type = ns.coll === Setting.collection.name ? "config" : "offers";
    for (const c of clients) if (c.audience === "customer") write(c,{type});
  } else if (ns.coll === TopUp.collection.name) {
    for (const c of clients) if (c.id && c.id === String(o?.userId) && c.audience === "customer") write(c,{type:"wallet"});
  } else if (ns.coll === Rider.collection.name && o) {
    for (const c of clients) if (c.audience === "admin") write(c,{type:"gps"});
    if (![...clients].some(c => c.id && c.audience === "customer")) return;
    const trips = await Order.find({riderId:String(o.userId),status:"OUT_FOR_DELIVERY"}).select("userId").lean();
    for (const trip of trips) for (const c of clients)
      if (c.id && c.id === trip.userId && c.audience === "customer") write(c,{type:"gps",id:String(trip._id)});
  }
}

export function startLive() {
  const db = mongoose.connection.db;
  const collections = [Food,Order,User,Rider,Request,Message,Setting,TopUp,Coupon].map(model => model.collection.name);
  let stopped = false, stream, retry, delay = 500;
  const heartbeat = setInterval(() => { for (const c of clients) write(c,{type:"ping"}); },15000);
  heartbeat.unref();
  db.collection("pickupNotices").createIndex({at:1},{expireAfterSeconds:86400}).catch(() => console.warn("Pickup notice TTL unavailable"));
  function emit(change) {
    publish(change).catch(e => console.warn("Live event failed",e.name));
  }
  async function run() {
    try {
      stream = db.watch([{$match:{"ns.coll":{$in:collections},operationType:{$in:["insert","update","replace","delete"]}}}],
        {fullDocument:"updateLookup",maxAwaitTimeMS:500});
      const first = await stream.tryNext();
      if (stopped) return;
      if (first) emit(first);
      invalidate();
      online = true;
      delay = 500;
      for await (const change of stream) emit(change);
    } catch (error) {
      if (!stopped) console.error("Live sync unavailable. Check replica set and changeStream permissions.",error.code);
    } finally {
      online = false;
      invalidate();
      for (const c of clients) c.res.end();
      await stream?.close().catch(()=>{});
      if (!stopped) {
        retry = setTimeout(run,delay);
        delay = Math.min(30000,delay*2);
      }
    }
  }
  run();
  return async () => {
    stopped = true;
    clearTimeout(retry);
    clearInterval(heartbeat);
    for (const c of clients) c.res.end();
    await stream?.close();
  };
}
