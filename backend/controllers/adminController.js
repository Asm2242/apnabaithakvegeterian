import { validateZone } from "../utils/delivery.js";
import userModel from "../models/userModel.js";
import orderModel from "../models/orderModel.js";
import reviewModel from "../models/reviewModel.js";
import foodModel from "../models/foodModel.js";
import couponModel from "../models/couponModel.js";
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
        res.set("Cache-Control", "no-store");
        const now = Date.now();
        const istOffset = 330 * 60000;
        const todayStart = new Date(Math.floor((now + istOffset) / 86400000) * 86400000 - istOffset);
        const weekStart = new Date(todayStart.getTime() - 6 * 86400000);
        const liveStatuses = ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];
        const [customers, riders, pendingOrders, todayOrders, foods, soldOut, ratings, paidToday, dailyOrders] = await Promise.all([
            userModel.countDocuments({ role: "customer" }),
            userModel.countDocuments({ role: "rider" }),
            orderModel.countDocuments({ status: { $in: liveStatuses }, paymentStatus: { $in: ["COD", "PAID"] } }),
            orderModel.countDocuments({ date: { $gte: todayStart } }),
            foodModel.countDocuments({}),
            foodModel.countDocuments({ available: false }),
            reviewModel.aggregate([
                { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } }
            ]),
            orderModel.aggregate([
                { $match: { date: { $gte: todayStart }, status: { $ne: "CANCELLED" }, $or: [
                    { paymentStatus: "PAID" }, { paymentStatus: "COD", cashCollected: true }
                ] } },
                { $group: { _id: "$paymentStatus", amount: { $sum: "$amount" } } }
            ]),
            orderModel.aggregate([
                { $match: { date: { $gte: weekStart } } },
                { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$date", timezone: "Asia/Kolkata" } }, count: { $sum: 1 } } }
            ])
        ]);
        const rating = ratings[0];
        const revenue = Object.fromEntries(paidToday.map(row => [row._id, row.amount]));
        res.json({
            success: true,
            data: {
                customers, riders, pendingOrders, todayOrders, foods, soldOut,
                onlineRevenue: revenue.PAID || 0, codRevenue: revenue.COD || 0,
                dailyOrders: Object.fromEntries(dailyOrders.map(row => [row._id, row.count])),
                syncedAt: new Date(now).toISOString(),
                avgRating: rating ? Math.round(rating.avg * 10) / 10 : 0,
                reviewCount: rating?.count || 0
            }
        });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// Report only accepted NEW20 orders. Pending and failed online attempts have
// not redeemed the offer, even though their order documents carry its code.
const new20Stats = async (_req, res) => {
    try {
        res.set("Cache-Control", "no-store");
        const [coupon, [report]] = await Promise.all([
            couponModel.findOne({code:"NEW20"}).select("active expiresAt value minOrder maxDiscount firstOrderOnly"),
            orderModel.aggregate([
                { $match: { couponCode: "NEW20", status: { $ne: "CANCELLED" }, paymentStatus: { $in: ["COD", "PAID"] } } },
                { $group: { _id: null, orders: { $sum: 1 }, discount: { $sum: "$discount" }, foodSubtotal: { $sum: "$subtotal" } } }
            ])
        ]);
        const configured=Boolean(coupon);
        const active=Boolean(coupon?.active && (!coupon.expiresAt || coupon.expiresAt > new Date()));
        res.json({ success: true, data: { orders: report?.orders || 0, discount: report?.discount || 0,
            foodSubtotal: report?.foodSubtotal || 0, configured, active, syncedAt: new Date().toISOString() } });
    } catch {
        res.status(503).json({ success: false, message: "Campaign report unavailable" });
    }
};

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

export { listCustomers, setCustomerActive, stats, new20Stats, getSettings, updateSettings };
