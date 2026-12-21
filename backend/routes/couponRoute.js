import {roleMiddleware} from "../middleware/auth.js";
import {rateLimit} from "../middleware/rateLimit.js";
import {startTopUp, verifyTopUp} from "../controllers/walletController.js";
import {getWallet} from "../utils/wallet.js";
import express from 'express';
import { listCoupons, validateCoupon, adminList, adminSave, adminToggle } from '../controllers/couponController.js';
import authMiddleware, { adminAuth } from '../middleware/auth.js';

const couponRouter = express.Router();

couponRouter.get("/list", listCoupons);
couponRouter.post("/eligible", authMiddleware, listCoupons);
const customer = roleMiddleware(["customer"]);
couponRouter.post("/wallet/top-up", customer, rateLimit({windowMs:60000, max:12}), startTopUp);
couponRouter.post("/wallet/verify", customer, rateLimit({windowMs:60000, max:40}), verifyTopUp);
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
