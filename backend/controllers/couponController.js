import { validRange } from "../utils/freeItems.js";
import couponModel from "../models/couponModel.js";
import orderModel from "../models/orderModel.js";

const hasOrder = userId => orderModel.exists({
    userId: String(userId),
    status: { $ne: "CANCELLED" },
    paymentStatus: { $in: ["PAID", "COD"] }
});

// shared: compute discount for a coupon on a subtotal for a user
const couponDiscount = async (code, subtotal, userId) => {
    if (!code) return { discount: 0, coupon: null };
    const coupon = await couponModel.findOne({ code: String(code).toUpperCase().trim(), active: true });
    if (!coupon) return { discount: 0, coupon: null, error: "Invalid coupon" };
    if (coupon.expiresAt && coupon.expiresAt.getTime() < Date.now()) {
        return { discount: 0, coupon: null, error: "Coupon expired" };
    }
    if (!Number.isFinite(subtotal) || subtotal <= 0) return { discount: 0, error: "Cart is empty" };
    if (subtotal < coupon.minOrder) {
        return { discount: 0, coupon: null, error: `Needs minimum order Rs.${coupon.minOrder}` };
    }
    if (coupon.firstOrderOnly && userId) {
        // only completed orders count — PENDING/FAILED/CANCELLED must not
        // burn a customer's first-order discount
        if (await hasOrder(userId)) return { discount: 0, coupon: null, error: "First order only" };
    }
    if (coupon.type === "gift") return { discount: 0, coupon };
    let discount = coupon.type === "percent"
        ? Math.round((subtotal * coupon.value) / 100)
        : coupon.value;
    if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
    discount = Math.min(discount, subtotal);
    return { discount, coupon };
}

// GET /api/coupon/list — active coupons for customers
const listCoupons = async (req, res) => {
    try {
        const query = { active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] };
        if (req.method === "POST" && await hasOrder(req.body.userId)) query.firstOrderOnly = { $ne: true };
        const coupons = await couponModel.find(query).select("-__v");
        res.json({ success: true, data: coupons });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/coupon/validate { code, subtotal } — preview (auth)
const validateCoupon = async (req, res) => {
    try {
        const subtotal = Number(req.body.subtotal) || 0;
        const { discount, coupon, error } = await couponDiscount(req.body.code, subtotal, req.body.userId);
        if (error) return res.json({ success: false, message: error });
        if (!coupon) return res.json({ success: false, message: "Enter a coupon code" });
        res.json({ success: true, discount, offer: {
            type: coupon.type, value: coupon.value, minOrder: coupon.minOrder,
            minItemPrice: coupon.minItemPrice ?? 0, code: coupon.code,
            maxDiscount: coupon.maxDiscount, firstOrderOnly: coupon.firstOrderOnly,
            expiresAt: coupon.expiresAt,
            inclusive: coupon.inclusive, repeatEvery: coupon.repeatEvery, repeatValue: coupon.repeatValue
        } });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// ---- admin ----
// GET /api/coupon/admin/all
const adminList = async (req, res) => {
    try {
        res.json({ success: true, data: await couponModel.find({}).sort({ createdAt: -1 }) });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

// POST /api/coupon/admin/save — create or update by id
const adminSave = async (req, res) => {
    try {
        const { id, code, description, type, value, minOrder, maxDiscount, firstOrderOnly, active, expiresAt } = req.body;
        const minItemPrice = type === "gift" ? Number(req.body.minItemPrice ?? 0) : 0;
        const inclusive = type === "gift" && req.body.inclusive === true;
        const repeatEvery = type === "gift" ? Number(req.body.repeatEvery ?? 0) : 0;
        const repeatValue = type === "gift" ? Number(req.body.repeatValue ?? 0) : 0;
        const validMoney = n => Number.isSafeInteger(Math.round(n * 100)) && n >= 0 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-7;
        if (typeof code !== "string" || !code.trim() || !["gift","flat","percent"].includes(type) ||
            !validMoney(Number(value)) || Number(value) <= 0 || !validMoney(Number(minOrder ?? 0)) ||
            (type === "percent" && Number(value) > 100) ||
            (type !== "gift" && maxDiscount && !validMoney(Number(maxDiscount)))) {
            return res.json({ success: false, message: "Check the coupon code, value and order minimum." });
        }
        if (type === "gift" && (!validMoney(minItemPrice) || !validRange(minItemPrice, Number(value), inclusive))) {
            return res.json({ success: false, message: "Item price must start below the upper limit." });
        }
        if (!validMoney(repeatEvery) || !validMoney(repeatValue) || !!repeatEvery !== !!repeatValue) {
            return res.json({ success: false, message: "Enter both repeat amounts or leave both at zero." });
        }
        const doc = {
            minItemPrice, inclusive, repeatEvery, repeatValue,
            ...(code ? { code: String(code).toUpperCase().trim() } : {}),
            ...(description !== undefined ? { description } : {}),
            ...(type ? { type } : {}),
            ...(value !== undefined ? { value: Number(value) } : {}),
            ...(minOrder !== undefined ? { minOrder: Number(minOrder) } : {}),
            maxDiscount: type !== "gift" && maxDiscount ? Number(maxDiscount) : null,
            ...(firstOrderOnly !== undefined ? { firstOrderOnly: !!firstOrderOnly } : {}),
            ...(active !== undefined ? { active: !!active } : {}),
            ...(expiresAt ? { expiresAt: new Date(expiresAt) } : {}),
        };
        if (id) {
            const updated = await couponModel.findByIdAndUpdate(id, doc, { runValidators: true });
            if (!updated) return res.json({ success: false, message: "Coupon not found" });
        } else {
            if (!doc.code || doc.value == null) {
                return res.json({ success: false, message: "Code + value required" });
            }
            await new couponModel(doc).save();
        }
        res.json({ success: true });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: error.code === 11000 ? "Code exists" : "Error" });
    }
}

// POST /api/coupon/admin/toggle { id, active }
const adminToggle = async (req, res) => {
    try {
        await couponModel.findByIdAndUpdate(req.body.id, { active: !!req.body.active });
        res.json({ success: true });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { listCoupons, validateCoupon, adminList, adminSave, adminToggle, couponDiscount };
