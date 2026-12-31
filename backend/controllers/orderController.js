import {confirmedFailure} from "../utils/paymentFailure.js";
import {consumeCart} from "../utils/consumeCart.js";
import {dispatchWindow} from "../utils/dispatchWindow.js";
import {matchesPayment} from "../utils/paymentEvents.js";
import Message from "../models/customerMessageModel.js";
import OrderRequest from "../models/orderRequestModel.js";
import {sendCustomerPush} from "../utils/customerPush.js";
import {dropCode,checkDrop} from "../utils/dropCode.js";
import { fulfilment } from "../utils/fulfilment.js";
import { orderingState } from "../utils/shopHours.js";
import { needsCash, validateHandoff } from "../utils/checkoutSafety.js";
import { orderStatusUpdate } from "../utils/orderProgress.js";
import Razorpay from "razorpay";
import crypto from "crypto";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import foodModel from "../models/foodModel.js";
import riderModel from "../models/riderModel.js";
import { couponDiscount } from "./couponController.js";
import { notifyOwnerNewOrder, notifyCustomer } from "../utils/notify.js";
import { paise, withWallet } from "../utils/wallet.js";
import { priceGifts } from "../utils/freeItems.js";
import { configuredPrice } from "../utils/dishOptions.js";
import { deliveryZone, menuPrice } from "../utils/delivery.js";
import { loadDeliveryZone, getAllSettings, getSetting, isOnlinePaymentOn } from "../utils/settings.js";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_SECRET,
});

const currency = "INR";

const DELIVERY_FEE = 39;

const isIndianMobile = (phone) => /^[6-9]\d{9}$/.test(phone || "");

const outOfRange = "Delivery is available only within 5 km by road from Eldeco City main gate. Change your pin or choose takeaway.";

async function getZone(pin, res) {
  try {
    return await deliveryZone(await loadDeliveryZone(), pin);
  } catch {
    res.status(503).json({ success: false, code: "ZONE_CHANGED",
      message: "Cannot check the road route. Retry or choose takeaway." });
    return null;
  }
}

function zoneError(zone) {
  if (zone.area === "outside") return outOfRange;
  if (zone.area === "unreachable") return "No road route found. Move your pin closer to a road or choose takeaway.";
  if (!Number.isFinite(zone.target)) return "Select a valid delivery pin.";
}

export async function checkDelivery(req, res) {
  res.set("Cache-Control", "no-store");
  const data = await getZone(req.body, res);
  if (data) res.json({ success: true, data });
}

// GET /api/order/config — public shop config for checkout (no auth needed)
const getConfig = async (req, res) => {
  try {
    res.set("Cache-Control", "no-store");
    const settings = await getAllSettings();
    res.json({
      success: true,
      data: {
        onlinePayment: Boolean(settings.onlinePayment),
        programmes:settings.programmes?.filter(p=>p.visible),
        ...orderingState(settings.acceptingOrders),
        // key_id is public by design — frontend reads it from here so
        // test/live mismatch between deploy envs can never happen again
        razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
      },
    });
  } catch (error) {
    res.json({ success: true, data: { onlinePayment: false, razorpayKeyId: "" } });
  }
};

// POST /api/order/place (auth) — supports online (Razorpay) + COD
const placeOrder = async (req, res) => {
  try {
    const { userId, items, address, landmark, notes, mode, paymentMethod, couponCode, lat, lng } = req.body;

    const key=req.body.attemptKey;
    if(key!==undefined && (typeof key!=="string" || !/^[a-f0-9]{32}$/.test(key)))return res.status(400).json({success:false,message:"Refresh checkout."});
    const attemptKey=key && userId+"-"+key;
    if(attemptKey && await orderModel.exists({attemptKey})){
      return res.json({success:false,message:"Already submitted. Check My Orders before paying again."});
    }
    const state = orderingState(await getSetting("acceptingOrders"));
    if (!state.acceptingOrders) {
      return res.status(409).json({
        success: false,
        code: "ORDERS_PAUSED",
        closedForHours: state.closedForHours,
        message: state.closedForHours ? "We take orders daily from 7:30 AM to 11 PM IST." : "The kitchen is temporarily paused. Please try again shortly."
      });
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
      return res.json({ success: false, message: "Cart is empty" });
    }
    if (paymentMethod !== "cod" && paymentMethod !== "online") {
      return res.json({ success: false, message: "Choose Online or COD" });
    }
    // admin ne online payment band kiya hua hai — sirf COD allowed
    if (paymentMethod === "online" && !(await isOnlinePaymentOn())) {
      return res.json({ success: false, message: "Online payment abhi available nahi hai. Cash on Delivery chuno." });
    }
    const user = await userModel.findById(userId);
    if (!user || !user.active) {
      return res.json({ success: false, message: "Account disabled" });
    }
    if (user.role !== "customer" || !user.phoneVerified) {
      return res.json({ success: false, message: "Sign in with your verified mobile number to order." });
    }
    const addr = typeof address === "string" ? { street: address } : (address || {});
    if (mode !== "takeaway" && String(addr.street || "").trim().length < 10) {
      return res.json({ success: false, message: "Give full delivery address" });
    }

    const zone = mode === "takeaway" ? { area: "pickup", target: 0 }
      : await getZone({ lat, lng }, res);
    if (!zone) return;
    const errorMessage = zoneError(zone);
    if (errorMessage) return res.json({ success: false, code: "ZONE_CHANGED", message: errorMessage });

    // price every line from DB
    let subtotal = 0;
    const lines = [];
    for (const line of items) {
      const food = await foodModel.findById(line.foodId || line._id);
      if (!food || !food.available) {
        return res.json({ success: false, message: `${line.name || "A dish"} is unavailable` });
      }
      const qty = Math.max(1, Math.min(50, Math.round(line.qty || 1)));
      const price = configuredPrice(food, line.size || "Regular", menuPrice);
      if (!Number.isFinite(qty) || !Number.isFinite(price) || price < 0) {
        return res.json({ success: false, message: "Check your item quantities and sizes." });
      }
      subtotal += price * qty;
      lines.push({ foodId: String(food._id), name: food.name, size: line.size || "Regular", qty, price });
    }
    const deliveryCharge = subtotal >= zone.target ? 0 : DELIVERY_FEE;
    // coupon / first-order offer (server-side, never trust frontend)
    const { discount, coupon, error: couponError } = await couponDiscount(couponCode, subtotal, userId);
    if (couponCode && couponError) {
      return res.json({ success: false, code: "COUPON_CHANGED", message: couponError });
    }
    const purchasedLines = [...lines];
    const { gift, gifts = gift ? [gift] : [], expectedTotal, walletUsed = 0 } = req.body;
    let walletCredit = 0;
    if (coupon?.type === "gift") {
      const reject = () => res.json({ success: false, code:"GIFT_CHANGED", message:"Review your gift items and wallet credit." });
      if (!Array.isArray(gifts) || !gifts.length || gifts.length > 100 ||
          !gifts.every(g => typeof g?.foodId === "string" && /^[a-f0-9]{24}$/i.test(g.foodId))) return reject();
      const foods = await foodModel.find({_id: {$in: gifts.map(g => g.foodId)}});
      const selection = priceGifts(coupon, subtotal, gifts, foods);
      if (!selection || selection.credit !== req.body.expectedCredit) return reject();
      walletCredit = selection.credit;
      lines.push(...selection.lines);
    } else if (gift || !Array.isArray(gifts) || gifts.length) {
      return res.json({success:false, code:"COUPON_CHANGED", message:"Select a valid gift coupon."});
    }
    // customer dropped pin (validated ranges) — rider navigates here
    const pinLat = lat;
    const pinLng = lng;
    const hasPin =
      Number.isFinite(pinLat) && Number.isFinite(pinLng) &&
      pinLat >= -90 && pinLat <= 90 && pinLng >= -180 && pinLng <= 180;
    const contactName = String(addr.name || user.name || "").trim().slice(0, 150);
    const contactPhone = isIndianMobile(addr.phone) ? addr.phone : (user.phone || "");
    const due = paise(Math.max(0, subtotal - discount) + deliveryCharge);
    if (!Number.isFinite(walletUsed) || walletUsed < 0 || paise(walletUsed) / 100 !== walletUsed || paise(walletUsed) > due) {
      return res.json({success:false, code:"WALLET_CHANGED", message:"Review your wallet amount."});
    }
    const amount = (due - paise(walletUsed)) / 100;
    if (expectedTotal !== undefined && expectedTotal !== amount) {
      return res.json({ success: false, code: "ZONE_CHANGED", message: "Your bill changed. Review the updated total before placing the order." });
    }

    const prepaid = amount === 0;
    let handoff;
    try { handoff=fulfilment({...req.body,expectedTotal:amount}); }
    catch (err) { return res.json({success:false,message:err.message}); }
    const online = paymentMethod === "online" && !prepaid;
    const order = new orderModel({
      ...handoff,attemptKey,
      secureDrop:mode==="delivery" && !handoff.contactless && req.body.secureDrop===true,
      userId, customerName: contactName, phone: contactPhone, items: lines,
      amount, subtotal, discount, walletCredit, walletUsed,
      couponCode: coupon?.code || "", deliveryCharge,
      address: { ...addr, deliveryArea: zone.area, gateMetres: zone.metres, distanceBasis: zone.distanceBasis },
      landmark: landmark || "", notes: notes || "", mode: mode || "delivery",
      status: "PLACED", paymentMethod: prepaid ? "wallet" : paymentMethod,
      paymentStatus: prepaid ? "PAID" : online ? "PENDING" : "COD",
      payment: prepaid,
      ...(hasPin && mode !== "takeaway" ? {lat:pinLat, lng:pinLng} : {}),
      otpVerified: true
    });
    await withWallet(order, session => order.save({session}), false, !!coupon?.firstOrderOnly);
    if (!online) {
      try { await consumeCart(userId, purchasedLines); } catch (error) { console.error("Could not sync ordered cart", error); }
      notifyOwnerNewOrder(order);
      const message = prepaid ? "Nothing due" : "Pay cash on delivery";
      notifyCustomer(user.phone, `Apna Baithak: order placed Rs.${amount}. ${message}. Track: my orders page.`);
      return res.json({success:true, cod:!prepaid, prepaid, orderId:order._id, amount, message});
    }

    let razorpayOrder;
    try {
      razorpayOrder = await razorpay.orders.create({
        amount: paise(amount), currency, receipt: order._id.toString(),
      });
      order.razorpayOrderId = razorpayOrder.id;
      await order.save();
    } catch (error) {
      await orderModel.updateOne({_id:order._id, paymentStatus:"PENDING"}, {$set:{paymentStatus:"FAILED"}});
      throw error;
    }
    try { await consumeCart(userId, purchasedLines); } catch (error) { console.error("Could not sync ordered cart", error); }
    res.json({
      success: true,
      razorpayOrderId: razorpayOrder.id,
      orderId: order._id,
      amount: paise(amount),
      currency,
    });
  } catch (error) {
    if(error.code===11000)return res.json({success:false,message:"Order already submitted. Check My Orders."});
    if (error.code === "WALLET_CHANGED") return res.json({success:false, code:error.code, message:"Wallet balance changed. Review your bill."});
    if (error.code === "COUPON_CHANGED") return res.json({success:false, code:error.code, message:"First order offer changed. Review your bill."});
    console.log(error);
    res.json({ success: false, message: "Order creation failed" });
  }
};

// POST /api/order/verify — HMAC check, mark PAID (never trust frontend)
// Security: signed-in user only, order must match both the user and the
// Razorpay order id, signature compared in constant time, replay blocked.
const verifyOrder = async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;
  const userId = req.body.userId; // injected by authMiddleware
  try {
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !orderId) {
      return res.json({ success: false, message: "Missing payment details" });
    }

    const order = await orderModel.findOne({
      _id: orderId,
      userId,
      razorpayOrderId: razorpay_order_id
    });
    if (!order) return res.json({ success: false, message: "Order not found" });
    if (order.paymentStatus === "PAID") {
      return res.json({ success: true, message: "Payment already verified" });
    }

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_SECRET || "")
      .update(razorpay_order_id + "|" + razorpay_payment_id)
      .digest("hex");
    const a = Buffer.from(generatedSignature, "utf8");
    const b = Buffer.from(String(razorpay_signature), "utf8");
    const signatureOk = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!signatureOk) {
      return res.json({ success: false, message: "Payment verification failed" });
    }

    const captured = await razorpay.payments.fetch(razorpay_payment_id);
    if (!matchesPayment(order,captured) || captured.status !== "captured" || captured.amount_refunded !== 0) {
      return res.json({success:false,message:"Payment capture not confirmed. Check My orders before paying again."});
    }
    const paid = await withWallet(order, session => orderModel.findOneAndUpdate({
      _id: order._id, status: {$ne:"CANCELLED"}, paymentStatus: {$in:["PENDING","FAILED"]}
    }, {$set: {payment:true, paymentStatus:"PAID", razorpayPaymentId:razorpay_payment_id}}, {new:true, session}), true);
    if (!paid) return res.json({success:false, message:"Check payment status in My orders."});
    notifyOwnerNewOrder(paid);
    const u = await userModel.findById(order.userId).select("phone");
    notifyCustomer(u?.phone, `Apna Baithak: payment Rs.${order.amount} received. Cooking started!`);
    res.json({ success: true, message: "Payment verified" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: "Verification error" });
  }
};

// POST /api/order/failed — mark FAILED after cancelled Razorpay attempt (keeps order for retry)
const markFailed = async (req, res) => {
  try {
    const order = await orderModel.findOne({_id:req.body.orderId,userId:req.body.userId,paymentStatus:"PENDING"});
    if (!order) return res.json({success:false,message:"Check your order status in My Orders."});
    if (!order.razorpayOrderId) return res.json({success:false,message:"Payment order is still being prepared."});
    const payments = await razorpay.orders.fetchPayments(order.razorpayOrderId);
    if (!confirmedFailure(payments)) {
      return res.json({success:false,message:"Payment status is pending. Check My Orders before retrying."});
    }
    const updated = await orderModel.updateOne({_id:order._id,paymentStatus:"PENDING"},{$set:{paymentStatus:"FAILED"}});
    res.json({success:!!updated.modifiedCount,message:updated.modifiedCount?"Payment failed. You can retry.":"Check your latest order status."});
  } catch (error) {
    console.log(error);
    res.status(503).json({ success: false, message: "Could not confirm payment status. Check My Orders." });
  }
};

// Reuse the original provider order and food-price snapshot for a failed or
// pending payment. A retry never creates another restaurant order or coupon use.
const retryPayment = async (req, res) => {
  try {
    const order = await orderModel.findOne({_id:req.body.orderId,userId:req.body.userId,
      paymentMethod:"online",paymentStatus:{$in:["PENDING","FAILED"]},status:{$ne:"CANCELLED"}});
    if (!order?.razorpayOrderId) return res.json({success:false,message:"This order cannot be retried."});
    if (!(await isOnlinePaymentOn())) return res.json({success:false,message:"Online payments are unavailable right now."});
    const payments = await razorpay.orders.fetchPayments(order.razorpayOrderId);
    const captured=(payments?.items || []).find(payment=>payment.status==="captured" && matchesPayment(order,payment));
    if (captured) {
      const paid=await withWallet(order,session=>orderModel.findOneAndUpdate({
        _id:order._id,status:{$ne:"CANCELLED"},paymentStatus:{$in:["PENDING","FAILED"]}
      },{$set:{payment:true,paymentStatus:"PAID",razorpayPaymentId:captured.id}},{new:true,session}),true);
      if(paid) notifyOwnerNewOrder(paid);
      return res.set("Cache-Control","no-store").json({success:true,alreadyPaid:true});
    }
    if ((payments?.items || []).some(payment=>["authorized","captured"].includes(payment.status)))
      return res.json({success:false,message:"Payment is being confirmed. Check this order again shortly."});
    if (order.paymentStatus === "FAILED") {
      const update=await orderModel.updateOne({_id:order._id,paymentStatus:"FAILED"},{$set:{paymentStatus:"PENDING"}});
      if (!update.modifiedCount) return res.json({success:false,message:"Order status changed. Refresh this page."});
    }
    res.set("Cache-Control","no-store").json({success:true,orderId:order._id,
      razorpayOrderId:order.razorpayOrderId,amount:paise(order.amount),currency,
      razorpayKeyId:process.env.RAZORPAY_KEY_ID});
  } catch (error) {
    console.log(error);
    res.status(503).json({success:false,message:"Could not confirm payment status. Check My Orders."});
  }
};

const listOrders = async (req, res) => {
  try {
    const orders = await dispatchWindow(orderModel, {}, 200);
    res.set("Cache-Control", "no-store").json({ success: true, data: orders, syncedAt: new Date().toISOString() });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: "Error" });
  }
};

export const listOrderAlerts = async (_req, res) => {
  try {
    const data = await orderModel.find({
      paymentStatus: { $in: ["COD", "PAID"] },
      status: "PLACED"
    }).select("amount mode date status").sort({ date: -1, _id: -1 }).limit(100).lean();
    const extra={};
    if (_req.query?.dispatch === "1") {
      extra.issues = await orderModel.find({
        status:"OUT_FOR_DELIVERY", paymentStatus:{$in:["COD","PAID"]},
        riderIssue:{$in:["Customer unreachable","Delivery blocked","Need assistance"]}
      }).select("riderIssue riderIssueAt").sort({riderIssueAt:-1}).lean();
    }
    if(_req.query?.desk==="1"){
      const [messages,requests]=await Promise.all([
        Message.find({from:"customer",readAt:null}).select("_id").sort({_id:-1}).limit(200).lean(),
        OrderRequest.find({status:"pending"}).select("_id").sort({_id:-1}).limit(200).lean()
      ]);
      extra.messages=messages.map(m=>m._id);
      extra.requests=requests.map(r=>r._id);
    }
    res.set("Cache-Control", "no-store").json({ success: true, data,...extra });
  } catch {
    res.status(500).json({ success: false, message: "Could not check new orders" });
  }
};

const userOrders = async (req, res) => {
  try {
    const orders = await orderModel.find({ userId: req.body.userId }).sort({ date: -1 });
    res.json({ success: true, data: orders });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: "Error" });
  }
};

const ORDER_FLOW = ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];

// POST /api/order/status (admin) — status + optional rider assign
const updateStatus = async (req, res) => {
  try {
    if (!ORDER_FLOW.includes(req.body.status)) {
      return res.json({ success: false, message: "Invalid status" });
    }
    const order = await orderModel.findById(req.body.orderId);
    if (!order) return res.json({ success: false, message: "Order not found" });
    const { status, riderId, expectedStatus, expectedRiderId } = req.body;
    const prevStatus = order.status;
    const previousRider = order.riderId || "";
    const conflict = () => res.status(409).json({
      success: false, message: "This order changed. Refresh the dispatch queue and try again."
    });
    if ((expectedStatus !== undefined && expectedStatus !== prevStatus) ||
        (expectedRiderId !== undefined && expectedRiderId !== previousRider)) {
      return conflict();
    }
    if (["DELIVERED", "CANCELLED"].includes(prevStatus) && prevStatus !== status) {
      return res.json({ success: false, message: "Order already closed" });
    }
    const changingStatus = status !== prevStatus;
    const assigning = riderId && riderId !== previousRider;
    if (((changingStatus && status !== "CANCELLED") || assigning) && !["PAID", "COD"].includes(order.paymentStatus)) {
      return res.json({ success: false, message: "Wait for confirmed payment before fulfilling this order." });
    }

    const patch = changingStatus ? orderStatusUpdate(status) : {};
    if (changingStatus && status === "DELIVERED") {
      if (!await checkDrop(order,req.body.dropCode)) return res.json({success:false,message:"Check delivery code and retry in 10 seconds."});
      const error = validateHandoff(order, req.body.confirmPickupCash);
      if (error) return res.json({success:false, message:error});
      if (needsCash(order)) patch.cashCollected = true;
    }
    if (assigning) {
      if (order.mode === "takeaway" || ["DELIVERED", "CANCELLED"].includes(prevStatus) || status === "CANCELLED") {
        return res.json({ success: false, message: "Riders can only be assigned to active deliveries." });
      }
      const rider = await userModel.exists({ _id: riderId, role: "rider", active: true });
      if (!rider) return res.json({ success: false, message: "Choose an active rider." });
      patch.riderId = riderId;
    }
    if (changingStatus && status === "OUT_FOR_DELIVERY" && (!(patch.riderId || previousRider) || order.mode === "takeaway")) {
      return res.json({ success: false, message: "Assign a rider before starting delivery." });
    }
    if (changingStatus || assigning) {
      const result = await orderModel.updateOne({
        _id: order._id,
        status: prevStatus,
        ...(status === "DELIVERED" && order.paymentStatus === "COD" && order.mode !== "takeaway" && {cashCollected:true}),
        riderId: previousRider || { $in: ["", null] },
        ...((status !== "CANCELLED" || assigning) && { paymentStatus: order.paymentStatus })
      }, { $set: patch });
      if (!result.matchedCount) return conflict();
      if (assigning) sendCustomerPush({customerId:order.userId},{title:"Rider assigned",body:"Follow your delivery in Apna Baithak.",url:"/track/"+order._id,tag:"rider-"+order._id}).catch(()=>{});
    }
    if (changingStatus) {
      const u = await userModel.findById(order.userId).select("phone");
      const stepMsg = {
        CONFIRMED: "confirmed! Cooking will start soon.",
        PREPARING: "is being cooked fresh.",
        READY: order.mode === "takeaway" ? "is ready for pickup." : "is ready for rider pickup.",
        OUT_FOR_DELIVERY: "is on the way! Rider coming to you.",
        DELIVERED: order.mode === "takeaway" ? "was collected. Enjoy!" : "was delivered. Enjoy!",
        CANCELLED: "was cancelled. Call +91 94549 99442 for help."
      }[status];
      if (stepMsg) notifyCustomer(order.phone || u?.phone, `Apna Baithak: your order ${stepMsg}`);
    }
    res.json({ success: true, message: "Status Updated" });
  } catch (error) {
    res.json({ success: false, message: "Error" });
  }
};

// GET /api/order/track/:id (auth, own order) — order + rider live GPS
const trackOrder = async (req, res) => {
  try {
    const order = await orderModel.findOne({ _id: req.params.id, userId: req.body.userId });
    if (!order) return res.json({ success: false, message: "Order not found" });
    let rider = null;
    if (order.riderId && !["DELIVERED", "CANCELLED"].includes(order.status)) {
      const [ru, rp] = await Promise.all([
        userModel.findById(order.riderId).select("name phone"),
        riderModel.findOne({ userId: order.riderId })
      ]);
      if (ru) {
        const shareGps = order.status === "OUT_FOR_DELIVERY" && rp?.onDuty;
        rider = {
          name: ru.name, phone: ru.phone,
          lat: shareGps ? rp.lat : null, lng: shareGps ? rp.lng : null,
          accuracy: shareGps ? rp.accuracy : null,
          updatedAt: shareGps ? rp.locationUpdatedAt : null
        };
      }
    }
    res.json({ success: true, data: { order, rider, dropCode:dropCode(order) } });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: "Error" });
  }
};

// Customers can supply a missing pin for their own open delivery.
const setMissingDeliveryPin = async (req, res) => {
  try {
    const { lat, lng, userId } = req.body;
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) {
      return res.status(400).json({ success: false, message: "Select a valid delivery pin." });
    }
    const zone = await getZone({ lat, lng }, res);
    if (!zone) return;
    const message = zoneError(zone);
    if (message) return res.status(400).json({ success: false, message });
    const order = await orderModel.findOneAndUpdate(
      {
        _id: req.params.id,
        userId,
        mode: { $ne: "takeaway" },
        status: { $in: ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"] },
        paymentStatus: { $nin: ["FAILED", "REFUNDED"] },
        $or: [{ lat: null }, { lng: null }],
      },
      { $set: { lat, lng, "address.deliveryArea": zone.area,
        "address.gateMetres": zone.metres, "address.distanceBasis": zone.distanceBasis } },
      { new: true }
    );
    if (!order) return res.status(409).json({ success: false, message: "This order cannot accept a new pin." });
    res.json({ success: true, data: { lat: order.lat, lng: order.lng } });
  } catch {
    res.status(400).json({ success: false, message: "Could not save the delivery pin." });
  }
};

export { listOrders, placeOrder, updateStatus, userOrders, verifyOrder, markFailed, retryPayment, trackOrder, setMissingDeliveryPin, getConfig };
