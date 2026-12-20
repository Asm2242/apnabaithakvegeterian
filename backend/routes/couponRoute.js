import {getWallet} from "../utils/wallet.js";
import express from 'express';
import { listCoupons, validateCoupon, adminList, adminSave, adminToggle } from '../controllers/couponController.js';
import authMiddleware, { adminAuth } from '../middleware/auth.js';

const couponRouter = express.Router();

couponRouter.get("/list", listCoupons);
couponRouter.post("/eligible", authMiddleware, listCoupons);
couponRouter.post("/wallet", authMiddleware, async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
        res.json({success: true, data: await getWallet(req.body.userId)});
    } catch {
        res.status(503).json({success: false, message: "Could not load wallet."});
    }
});
couponRouter.post("/validate", authMiddleware, validateCoupon);
couponRouter.get("/admin/all", adminAuth, adminList);
couponRouter.post("/admin/save", adminAuth, adminSave);
couponRouter.post("/admin/toggle", adminAuth, adminToggle);

export default couponRouter;
