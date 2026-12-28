import express from "express";
import mongoose from "mongoose";
import { adminAuth, roleMiddleware } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import Message from "../models/customerMessageModel.js";
import PushSubscription from "../models/pushSubscriptionModel.js";
import User from "../models/userModel.js";
import Coupon from "../models/couponModel.js";
import { pushKeys, sendCustomerPush, validatePushSubscription } from "../utils/customerPush.js";

const router = express.Router();
const customerAuth = roleMiddleware(["customer"]);
const sendLimit = rateLimit({ windowMs: 60000, max: 25 });
const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

const handle = (handler) => async (req, res) => {
    try { await handler(req, res); }
    catch (error) {
        console.error("Customer inbox request failed", error.name);
        res.status(500).json({ success: false, message: "Could not complete the inbox request." });
    }
};

const list = (customerId) => Message.find({ customerId }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();

router.get("/unread", customerAuth, handle(async (req, res) => {
    const unread = await Message.countDocuments({ customerId: req.body.userId, from: "restaurant", readAt: null });
    res.json({ success: true, unread });
}));

router.get("/mine", customerAuth, handle(async (req, res) => {
    const customerId = req.body.userId;
    const [messages, unread] = await Promise.all([
        list(customerId), Message.countDocuments({ customerId, from: "restaurant", readAt: null })
    ]);
    res.json({ success: true, messages, unread });
}));

router.post("/mine/read", customerAuth, handle(async (req, res) => {
    const through = req.body.through;
    if (!mongoose.isObjectIdOrHexString(through)) return res.status(400).json({ success: false });
    await Message.updateMany(
        { customerId: req.body.userId, from: "restaurant", readAt: null, _id: { $lte: through } },
        { $set: { readAt: new Date() } }
    );
    res.json({ success: true });
}));

router.post("/mine/reply", customerAuth, sendLimit, handle(async (req, res) => {
    const body = text(req.body.body, 1000);
    if (!body) return res.status(400).json({ success: false, message: "Write a message first." });
    const message = await Message.create({ customerId: req.body.userId, from: "customer", body });
    res.json({ success: true, message });
}));

router.get("/admin/threads", adminAuth, handle(async (_req, res) => {
    const threads = await Message.aggregate([
        { $sort: { createdAt: -1 } },
        { $group: {
            _id: "$customerId",
            latest: { $first: "$createdAt" },
            unread: { $sum: { $cond: [{ $and: [{ $eq: ["$from", "customer"] }, { $eq: ["$readAt", null] }] }, 1, 0] } }
        } },
        { $sort: { latest: -1 } }, { $limit: 200 }
    ]);
    if(_req.query?.desk==="1"){
        const users=await User.find({_id:{$in:threads.map(t=>t._id)}}).select("name").lean();
        const names=new Map(users.map(u=>[String(u._id),u.name]));
        for(const t of threads)t.name=names.get(String(t._id))||"Customer";
    }
    res.json({ success: true, threads });
}));

router.get("/admin/thread/:id", adminAuth, handle(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(400).json({ success: false });
    const messages = await list(req.params.id);
    res.json({ success: true, messages });
}));

router.post("/admin/thread/:id/read", adminAuth, handle(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id) || !mongoose.isObjectIdOrHexString(req.body.through)) return res.status(400).json({ success: false });
    await Message.updateMany(
        { customerId: req.params.id, from: "customer", readAt: null, _id: { $lte: req.body.through } },
        { $set: { readAt: new Date() } }
    );
    res.json({ success: true });
}));

router.post("/admin/send", adminAuth, sendLimit, handle(async (req, res) => {
    const { customerId, kind } = req.body;
    const body = text(req.body.body, 1000);
    const subject = text(req.body.subject, 100);
    if (!mongoose.isObjectIdOrHexString(customerId) || !body || !["message", "reminder", "update", "gift"].includes(kind)) {
        return res.status(400).json({ success: false, message: "Choose a customer and write a message." });
    }
    if (!await User.exists({ _id: customerId, role: "customer", active: true })) {
        return res.status(404).json({ success: false, message: "Active customer not found." });
    }
    let couponCode = "";
    if (kind === "gift") {
        const coupon = await Coupon.findOne({
            code: text(req.body.couponCode, 50).toUpperCase(), active: true,
            $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }]
        }).select("code").lean();
        if (!coupon) return res.status(400).json({ success: false, message: "Choose an active coupon for this gift." });
        couponCode = coupon.code;
    }
    const message = await Message.create({ customerId, from: "restaurant", kind, subject, body, couponCode });
    res.json({ success: true, message });
    sendCustomerPush({ customerId }, {
        title: "Apna Baithak", body: "You have a new message in your inbox.", url: "/inbox", tag: "apna-inbox"
    }).catch((error) => console.error("Inbox push failed", error.name));
}));

router.get("/push/key", customerAuth, handle(async (_req, res) => {
    const keys = await pushKeys();
    res.json({ success: true, publicKey: keys.publicKey });
}));

router.post("/push/subscribe", customerAuth, sendLimit, handle(async (req, res) => {
    const { subscription, menuUpdates } = req.body;
    if (!validatePushSubscription(subscription)) return res.status(400).json({ success: false, message: "Unsupported notification subscription." });
    const { endpoint, keys } = subscription;
    await PushSubscription.updateOne({ endpoint }, { $set: {
        customerId: req.body.userId, riderAlerts:false, keys: { p256dh: keys.p256dh, auth: keys.auth }, menuUpdates: menuUpdates !== false
    } }, { upsert: true });
    res.json({ success: true });
}));

router.post("/push/unsubscribe", customerAuth, handle(async (req, res) => {
    if (typeof req.body.endpoint !== "string" || req.body.endpoint.length > 2048) return res.status(400).json({ success: false });
    await PushSubscription.deleteOne({ endpoint: req.body.endpoint, customerId: req.body.userId });
    res.json({ success: true });
}));

export default router;
