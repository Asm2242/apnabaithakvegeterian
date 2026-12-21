import { orderStatusUpdate } from "../utils/orderProgress.js";
import orderModel from "../models/orderModel.js";
import orderRequestModel from "../models/orderRequestModel.js";
import { notifyCustomer } from "../utils/notify.js";

// POST /api/order/request (auth, own order) — cancel / remove / change requests
const createRequest = async (req, res) => {
    try {
        const { orderId, type, details } = req.body;
        const after=["missing_item","wrong_item","rating"].includes(type);
        if (!after && !["cancel", "remove_item", "change_item", "other"].includes(type)) {
            return res.json({ success: false, message: "Invalid request type" });
        }
        const order = await orderModel.findOne({ _id: orderId, userId: req.body.userId });
        if (!order) return res.json({ success: false, message: "Order not found" });
        if ((order.status==="DELIVERED")!==after || order.status==="CANCELLED") {
            return res.json({ success: false, message: "Order already closed" });
        }
        const {photo,stars,riderStars}=req.body;
        const valid=n=>Number.isInteger(n)&&n>=1&&n<=5;
        if (type==="rating" && (!valid(stars) || (riderStars && !valid(riderStars)))) return res.json({success:false,message:"Choose a rating."});
        if (photo && (typeof photo!=="string" || photo.length>75000 || !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(photo)))
          return res.json({success:false,message:"Please choose a smaller JPEG."});
        await new orderRequestModel({
            ...(after && photo && {photo}),
            ...(type==="rating" && {stars,riderStars:order.riderId?riderStars:undefined}),
            orderId,
            userId: req.body.userId,
            type,
            details: String(details || "").slice(0, 500)
        }).save();
        res.json({ success: true, message: "Request sent! Restaurant will respond soon." });
    } catch (error) {
        console.error(error.name);
        res.json({ success: false, message: "Error" });
    }
}

// GET /api/order/requests/:orderId (auth, own order) — my requests on this order
const myRequests = async (req, res) => {
    try {
        const list = await orderRequestModel.find({
            orderId: req.params.orderId, userId: req.body.userId
        }).sort({ createdAt: -1 });
        res.json({ success: true, data: list });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// GET /api/order/requests (admin) — all pending first
const listRequests = async (req, res) => {
    try {
        const list = await orderRequestModel.aggregate([
            ...(req.query?.desk==="1"?[{$match:{status:"pending"}}]:[]),
            { $sort: { createdAt: -1 } },
            { $limit: 200 },
            {
                $lookup: {
                    from: "orders", localField: "orderId",
                    foreignField: "_id", as: "order"
                }
            }
        ]);
        res.json({ success: true, data: list });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/order/request/resolve (admin) { id, action: resolved|rejected, adminNote }
// resolving a cancel request also cancels the order
const resolveRequest = async (req, res) => {
    try {
        const { id, action, adminNote } = req.body;
        if (!["resolved", "rejected"].includes(action)) {
            return res.json({ success: false, message: "Invalid action" });
        }
        const r = await orderRequestModel.findById(id);
        if (!r) return res.json({ success: false, message: "Not found" });
        if (r.status !== "pending") {
            return res.json({ success: false, message: "Request already handled" });
        }
        if (r.type === "cancel" && action === "resolved") {
            const order = await orderModel.findOneAndUpdate(
                { _id: r.orderId, status: { $nin: ["DELIVERED", "CANCELLED"] } },
                { $set: orderStatusUpdate("CANCELLED") },
                { new: true }
            );
            if (order) {
                const user = await (await import("../models/userModel.js")).default
                    .findById(order.userId).select("phone");
                notifyCustomer(order.phone || user?.phone, "Apna Baithak: your order was cancelled. Contact the restaurant if you have a payment question.");
            } else if (!await orderModel.exists({ _id: r.orderId, status: "CANCELLED" })) {
                return res.json({ success: false, message: "This order can no longer be cancelled." });
            }
        }
        r.status = action;
        r.adminNote = String(adminNote || "").slice(0, 300);
        await r.save();
        res.json({ success: true, message: "Done" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { createRequest, myRequests, listRequests, resolveRequest };
