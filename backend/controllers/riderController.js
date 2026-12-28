import {dispatchWindow} from "../utils/dispatchWindow.js";
import {checkDrop} from "../utils/dropCode.js";
import { validateHandoff } from "../utils/checkoutSafety.js";
import { orderStatusUpdate } from "../utils/orderProgress.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import Razorpay from "razorpay";
import userModel from "../models/userModel.js";
import riderModel from "../models/riderModel.js";
import orderModel from "../models/orderModel.js";
import { isOnlinePaymentOn } from "../utils/settings.js";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_SECRET,
});

const createToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

// Admin creates a rider account (name, email, password, phone, vehicle)
const createRider = async (req, res) => {
    try {
        const { name, email, password, phone, vehicle } = req.body;
        if (!name || !email || !password) {
            return res.json({ success: false, message: "Name, email, password required" });
        }
        const exists = await userModel.findOne({ email });
        if (exists) return res.json({ success: false, message: "User already exists" });
        const hashed = await bcrypt.hash(password, await bcrypt.genSalt(10));
        const user = await new userModel({
            name, email, password: hashed, role: "rider", phone: phone || undefined
        }).save();
        await new riderModel({ userId: user._id, vehicle: vehicle || "Bike" }).save();
        res.json({ success: true, message: "Rider created", riderId: user._id });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// Rider login (email + password, role must be rider)
const loginRider = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await userModel.findOne({ email, role: "rider", active: true });
        if (!user) return res.json({ success: false, message: "Rider not found" });
        const ok = await bcrypt.compare(password, user.password);
        if (!ok) return res.json({ success: false, message: "Invalid credentials" });
        res.json({ success: true, token: createToken(user._id), name: user.name });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// Orders assigned to this rider (OUT_FOR_DELIVERY + recent delivered)
const myOrders = async (req, res) => {
    try {
        const orders = await dispatchWindow(orderModel, { riderId: req.body.userId, paymentStatus: { $in: ["PAID", "COD"] }, mode: { $ne: "takeaway" } }, 50);
        res.json({ success: true, data: orders });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// Rider updates delivery status + optional live location
// allowed: OUT_FOR_DELIVERY -> DELIVERED
const updateDeliveryStatus = async (req, res) => {
    try {
        const { orderId, status } = req.body;
        const order = await orderModel.findOne({ _id: orderId, riderId: req.body.userId });
        if (!order) return res.json({ success: false, message: "Order not assigned to you" });
        if (!["PAID", "COD"].includes(order.paymentStatus) || order.mode === "takeaway") {
            return res.json({ success: false, message: "This order is not eligible for delivery." });
        }
        if (status === "REACHED") {
            const result = await orderModel.updateOne({
                _id:order._id, riderId:req.body.userId, status:"OUT_FOR_DELIVERY",
                paymentStatus:order.paymentStatus, riderIssue:{$in:[null,""]}, "statusTimes.REACHED":{$exists:false}
            }, {$set:{"statusTimes.REACHED":new Date()}});
            return res.json({success:!!result.modifiedCount,message:result.modifiedCount?"Arrival shared":"Check your assignment."});
        }
        if (!["OUT_FOR_DELIVERY", "DELIVERED"].includes(status)) {
            return res.json({ success: false, message: "Invalid status" });
        }
        // no reopening of closed orders, no duplicate delivery count
        if (["DELIVERED", "CANCELLED"].includes(order.status)) {
            return res.json({ success: false, message: "Order already closed" });
        }
        if (status === "DELIVERED") {
            if(order.riderIssue) return res.json({success:false,message:"Waiting for dispatch approval."});
            if (!await checkDrop(order,req.body.dropCode)) return res.json({success:false,message:"Check delivery code and retry in 10 seconds."});
            const error = validateHandoff(order);
            if (error) return res.json({ success: false, message: error });
        }
        if (status === "OUT_FOR_DELIVERY" && !["READY", "OUT_FOR_DELIVERY"].includes(order.status)) {
            return res.json({ success: false, message: "Order is not ready for pickup" });
        }
        if (order.status === status) return res.json({ success: true, message: "Status updated" });
        const result = await orderModel.updateOne(
            { _id: order._id, riderId: req.body.userId, status: order.status, riderIssue:{$in:[null,""]}, paymentStatus: order.paymentStatus,
              ...(status === "DELIVERED" && order.paymentStatus === "COD" && { cashCollected: true }) },
            { $set: orderStatusUpdate(status) }
        );
        if (!result.modifiedCount) {
            return res.json({ success: false, message: "Order changed. Refresh your assignments." });
        }
        if (status === "DELIVERED") {
            await riderModel.updateOne({ userId: req.body.userId }, { $inc: { totalDeliveries: 1 } });
        }
        res.json({ success: true, message: "Status updated" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// Rider: Razorpay payment link for doorstep QR (create once, reuse)
const payLink = async (req, res) => {
    try {
        const order = await orderModel.findOne({ _id: req.body.orderId, riderId: req.body.userId });
        if (!order) return res.json({ success: false, message: "Order not assigned to you" });
        if (order.paymentStatus === "PAID") {
            return res.json({ success: true, paid: true, message: "Already paid" });
        }
        if (order.status !== "OUT_FOR_DELIVERY" || order.paymentStatus !== "COD" || order.cashCollected) {
            return res.json({success:false, message:"This order does not need a payment link."});
        }
        if (order.razorpayLinkUrl) {
            return res.json({ success: true, short_url: order.razorpayLinkUrl });
        }
        if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_SECRET) {
            return res.json({ success: false, message: "Online payment not configured" });
        }
        if (!(await isOnlinePaymentOn())) {
            return res.json({ success: false, message: "Online payment admin ne band kar diya hai" });
        }
        const link = await razorpay.paymentLink.create({
            amount: Math.round(order.amount * 100),
            currency: "INR",
            description: `Apna Baithak order Rs.${order.amount}`,
            customer: {
                name: (order.customerName || "Customer").slice(0, 50),
                contact: order.phone || undefined
            },
            notify: { sms: false, email: false },
            notes: { orderId: String(order._id) }
        });
        order.razorpayLinkId = link.id;
        order.razorpayLinkUrl = link.short_url;
        await order.save();
        res.json({ success: true, short_url: link.short_url });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Link create fail" });
    }
};

// Rider: check if Razorpay link got paid -> mark PAID
const payCheck = async (req, res) => {
    try {
        const order = await orderModel.findOne({ _id: req.body.orderId, riderId: req.body.userId });
        if (!order) return res.json({ success: false, message: "Order not assigned to you" });
        if (order.paymentStatus === "PAID") return res.json({ success: true, paid: true });
        if (!order.razorpayLinkId) return res.json({ success: true, paid: false });
        const link = await razorpay.paymentLink.fetch(order.razorpayLinkId);
        if (link.status === "paid") {
            order.paymentStatus = "PAID";
            order.payment = true;
            await order.save();
            return res.json({ success: true, paid: true, message: "Payment received ✓" });
        }
        res.json({ success: true, paid: false, message: "Not paid yet" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Check fail" });
    }
};
const collectCash = async (req, res) => {
    try {
        const result = await orderModel.updateOne({
            _id:req.body.orderId, riderId:req.body.userId, paymentMethod:"cod",
            paymentStatus:"COD", status:{$in:["OUT_FOR_DELIVERY","DELIVERED"]}, cashCollected:{$ne:true},
        }, {$set:{cashCollected:true}});
        if (!result.modifiedCount) return res.json({success:false, message:"Check the order and payment status before collecting cash."});
        res.json({ success: true, message: "Cash collected ✓" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
};
const updateLocation = async (req, res) => {
    try {
        const { lat, lng, accuracy, onDuty } = req.body;
        const hasCoordinates = lat != null || lng != null;
        if (hasCoordinates && (!Number.isFinite(lat) || Math.abs(lat) > 90 ||
            !Number.isFinite(lng) || Math.abs(lng) > 180 ||
            (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0)))) {
            return res.status(400).json({ success: false, message: "Invalid GPS coordinates" });
        }
        if (onDuty != null && typeof onDuty !== "boolean") {
            return res.status(400).json({ success: false, message: "Invalid duty status" });
        }
        if (!hasCoordinates && onDuty == null) {
            return res.status(400).json({ success: false, message: "Send location or duty status" });
        }
        const match = { userId: req.body.userId, ...(onDuty == null ? { onDuty: true } : {}) };
        const patch = {};
        if (onDuty != null) patch.onDuty = onDuty;
        if (onDuty === false) {
            Object.assign(patch, { lat: null, lng: null, accuracy: null, locationUpdatedAt: null });
        } else if (hasCoordinates) {
            Object.assign(patch, { lat, lng, accuracy: accuracy == null ? null : Math.round(accuracy), locationUpdatedAt: new Date() });
        }
        const result = await riderModel.updateOne(match, { $set: patch });
        if (!result.matchedCount) {
            return res.status(409).json({ success: false, message: "Rider must be on duty to share GPS" });
        }
        res.json({ success: true });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// Admin: list all riders with profiles
const listRiders = async (req, res) => {
    try {
        const riders = await userModel.find({ role: "rider" }).select("name email phone active");
        const profiles = await riderModel.find({});
        const byUser = Object.fromEntries(profiles.map(p => [String(p.userId), p]));
        res.json({
            success: true,
            data: riders.map(r => ({ ...r.toObject(), profile: byUser[String(r._id)] || null }))
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { createRider, loginRider, myOrders, updateDeliveryStatus, updateLocation, listRiders, collectCash, payLink, payCheck };
