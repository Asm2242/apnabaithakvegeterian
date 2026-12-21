import { whatsappReady } from "../utils/whatsappOtp.js";
import express from 'express';
import { requestOtp, verifyOtp, startOtp, loginWithOtp, checkCustomer, fireLogin, completeOtpProfile, otpProfileStatus, diag, testSend } from '../controllers/otpController.js';
import authMiddleware, { adminAuth, roleMiddleware } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const otpRouter = express.Router();
const otpLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20 });

// logged-in linking
otpRouter.post("/request", authMiddleware, requestOtp);
otpRouter.post("/verify", authMiddleware, verifyOtp);
// public start-page OTP login (no token needed)
otpRouter.post("/check", otpLimiter, checkCustomer);
otpRouter.get("/channels", (req, res) => {
    res.set("Cache-Control","no-store").json({ whatsapp:whatsappReady() });
});
otpRouter.post("/start", otpLimiter, startOtp);
otpRouter.post("/login", otpLimiter, loginWithOtp);
otpRouter.post("/firelogin", otpLimiter, fireLogin);
otpRouter.post("/profile-name/status", roleMiddleware(["customer"]), otpProfileStatus);
otpRouter.post("/profile-name", roleMiddleware(["customer"]), completeOtpProfile);
// diagnostics — ADMIN ONLY (these can send real SMS, must not be public)
otpRouter.get("/diag", adminAuth, diag);
otpRouter.get("/testsend", adminAuth, testSend);
otpRouter.post("/testsend", adminAuth, testSend);

export default otpRouter;
