import { validateZone } from "../utils/delivery.js";
import userModel from "../models/userModel.js";
import orderModel from "../models/orderModel.js";
import reviewModel from "../models/reviewModel.js";
import foodModel from "../models/foodModel.js";
import { getAllSettings, setSetting } from "../utils/settings.js";

// GET /api/admin/customers — all customer accounts (admin only)
const listCustomers = async (req, res) => {
    try {
        const customers = await userModel.find({ role: "customer" })
            .select("name email phone phoneVerified active createdAt")
            .sort({ _id: -1 }).limit(500);
        res.json({ success: true, data: customers });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/admin/customer/active  { id, active } — enable/disable account
const setCustomerActive = async (req, res) => {
    try {
        if (String(req.body.id) === String(req.body.userId)) {
            return res.json({ success: false, message: "You cannot disable your own account" });
        }
        await userModel.findByIdAndUpdate(req.body.id, { active: !!req.body.active });
        res.json({ success: true, message: "Updated" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// GET /api/admin/stats — dashboard counters
const stats = async (req, res) => {
    try {
        const [customers, riders, pendingOrders, todayOrders, foods, soldOut, ratings] = await Promise.all([
            userModel.countDocuments({ role: "customer" }),
            userModel.countDocuments({ role: "rider" }),
            orderModel.countDocuments({ status: { $nin: ["DELIVERED", "CANCELLED"] } }),
            orderModel.countDocuments({ date: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) } }),
            foodModel.countDocuments({}),
            foodModel.countDocuments({ available: false }),
            reviewModel.aggregate([
                { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } }
            ])
        ]);
        const rating = ratings[0];
        res.json({
            success: true,
            data: {
                customers, riders, pendingOrders, todayOrders, foods, soldOut,
                avgRating: rating ? Math.round(rating.avg * 10) / 10 : 0,
                reviewCount: rating?.count || 0
            }
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// GET /api/admin/settings — shop switches (online payment on/off)
const getSettings = async (req, res) => {
    try {
        res.json({ success: true, data: await getAllSettings() });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/admin/settings { key, value } — flip one switch
const updateSettings = async (req, res) => {
    try {
        const { key } = req.body;
        if (key==="programmes" && Array.isArray(req.body.value) && req.body.value.length<=12) {
            const programmes=req.body.value.filter(p=>typeof p?.name==="string" && p.name.trim()).map(p=>({
              name:p.name.trim().slice(0,60),description:String(p.description||"").slice(0,160),visible:p.visible===true
            }));
            await setSetting(key,programmes);
            return res.json({success:true,data:await getAllSettings()});
        }
        if (key === "deliveryZone") {
            const error = validateZone(req.body.value);
            if (error) return res.json({ success: false, message: error });
            const coords = ({ lat, lng }) => ({ lat, lng });
            const { gate, boundary } = req.body.value;
            await setSetting(key, { gate: coords(gate), boundary: boundary.map(coords) });
            return res.json({ success: true, data: await getAllSettings() });
        }
        if (!["onlinePayment", "acceptingOrders","autoDispatch","pauseTopUps"].includes(key) || typeof req.body.value !== "boolean") {
            return res.json({ success: false, message: "Invalid setting or value" });
        }
        await setSetting(key, req.body.value);
        res.json({ success: true, data: await getAllSettings() });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { listCustomers, setCustomerActive, stats, getSettings, updateSettings };
