import { whatsappReady, sendWhatsApp, verifyWhatsApp } from "../utils/whatsappOtp.js";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import otpModel from "../models/otpModel.js";
import userModel from "../models/userModel.js";
import * as sms from "../utils/sms.js";
const OTP_TTL_MS = 5 * 60 * 1000;      // 5 minutes
const RESEND_COOLDOWN_MS = 30 * 1000;  // 30 seconds
const MAX_ATTEMPTS = 5;
const MAX_REQUESTS_PER_10MIN = 5;

const isIndianMobile = (phone) => /^[6-9]\d{9}$/.test(phone);
const DEFAULT_PROFILE_NAME = "Guest (name not provided)";
const normalizeProfileName = (value) => typeof value === "string" ? value.trim().slice(0, 80) : "";
const needsOtpProfileName = (user) => {
    if (!user || user.role !== "customer" || !user.active || !user.phoneVerified || user.otpProfileNameConfirmed) return false;
    if (user.name === DEFAULT_PROFILE_NAME) return true;
    return typeof user.name === "string" &&
        user.name.trim().toLowerCase() === "abhigyan singh" &&
        typeof user.phone === "string" && isIndianMobile(user.phone) &&
        user.email === `91${user.phone}@otp.apnabaithak.com`;
};
const pepper = () => process.env.OTP_PEPPER || "apna-baithak-dev-pepper-change-me";
const hashOtp = (otp) => crypto.createHash("sha256").update(`${otp}:${pepper()}`).digest("hex");
const newOtp = () => String(crypto.randomInt(100000, 1000000));

// SMS provider lives in utils/sms.js (switch with OTP_PROVIDER env var).
const devOtpEnabled = () =>
    ["development", "test"].includes(process.env.NODE_ENV) && process.env.OTP_DEV_SHOW === "1";

const sendOtpSms = async (phone, otp) => {
    if (sms.isDemoOtp() && !devOtpEnabled()) throw new Error("SMS service unavailable");
    const result = await sms.sendOtpSms(phone, otp);
    if (result === "demo" && !devOtpEnabled()) throw new Error("SMS service unavailable");
    return result;
};

// POST /api/otp/request  { phone } — needs login (same as checkout)
const requestOtp = async (req, res) => {
    try {
        const { phone } = req.body;
        if (!isIndianMobile(phone)) {
            return res.json({ success: false, message: "Enter a valid 10-digit Indian mobile number" });
        }
        const since = new Date(Date.now() - 10 * 60 * 1000);
        const recent = await otpModel.find({ phone, createdAt: { $gte: since } })
            .sort({ createdAt: -1 }).limit(MAX_REQUESTS_PER_10MIN + 1);
        if (recent.length >= MAX_REQUESTS_PER_10MIN) {
            return res.json({ success: false, message: "Too many OTP requests. Try again later" });
        }
        if (recent[0] && Date.now() - new Date(recent[0].createdAt).getTime() < RESEND_COOLDOWN_MS) {
            const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - new Date(recent[0].createdAt).getTime())) / 1000);
            return res.json({ success: false, message: `Please wait ${wait}s before resending OTP` });
        }
        const otp = newOtp();
        await otpModel.deleteMany({ phone });
        await new otpModel({
            phone,
            otpHash: hashOtp(otp),
            expiresAt: new Date(Date.now() + OTP_TTL_MS)
        }).save();
        const smsResult = await sendOtpSms(phone, otp);
        const showOtp = devOtpEnabled();
        res.json({
            success: true,
            message: smsResult === "demo" ? "SMS unavailable — demo OTP shown" : "OTP sent",
            resendAfter: 30,
            ...(showOtp ? { devOtp: otp } : {})
        });
    } catch (error) {
        console.log("[otp] send fail:", error.message);
        res.json({
            success: false,
            message: /^(MSG91|2Factor|Textlocal|Fast2SMS):/.test(error.message)
                ? `SMS nahi gaya: ${error.message.replace(/^[A-Za-z0-9]+: /, "")}`
                : "Could not send OTP"
        });
    }
}

// Shared OTP check — used by phone verification and password reset.
// Marks the row verified on success so a code can only be used once.
const checkOtp = async (phone, otp) => {
    if (!isIndianMobile(phone) || !/^\d{6}$/.test(otp || "")) {
        return { ok: false, message: "Invalid or expired OTP" };
    }
    const row = await otpModel.findOne({ phone }).sort({ createdAt: -1 });
    if (!row || row.verified || row.expiresAt.getTime() < Date.now()) {
        return { ok: false, message: "Invalid or expired OTP. Request a new one" };
    }
    if (row.attempts >= MAX_ATTEMPTS) {
        return { ok: false, message: "Too many attempts. Request a new OTP" };
    }
    const pending = { _id:row._id, verified:false, expiresAt:{$gt:new Date()}, attempts:{$lt:MAX_ATTEMPTS} };
    let valid;
    if (row.channel === "whatsapp") {
        try { valid = await verifyWhatsApp(phone, String(otp)); }
        catch { return {ok:false, message:"Could not verify WhatsApp OTP. Retry or use Call OTP."}; }
    } else {
        const a = Buffer.from(hashOtp(otp));
        const b = Buffer.from(row.otpHash);
        valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    if (!valid) {
        await otpModel.updateOne(pending, {$inc:{attempts:1}});
        return { ok:false, message:"Invalid or expired OTP" };
    }
    const result = await otpModel.updateOne({...pending, expiresAt:{$gt:new Date()}}, {$set:{verified:true}});
    if (!result.modifiedCount) return {ok:false, message:"Invalid or expired OTP. Request a new one"};
    return { ok: true, row };
};

// POST /api/otp/verify  { phone, otp }
const verifyOtp = async (req, res) => {
    try {
        const { phone, userId } = req.body;
        const { ok, message } = await checkOtp(phone, req.body.otp);
        if (!ok) return res.json({ success: false, message });
        // link phone to this account
        if (userId) {
            await userModel.findByIdAndUpdate(userId, { phone, phoneVerified: true });
        }
        res.json({ success: true, message: "Phone verified" });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Verification failed" });
    }
}

export { requestOtp, verifyOtp, checkOtp };

// ---- Public start-page OTP: no login needed (like every food app) ----
// POST /api/otp/start  { phone } — same limits, no auth
const startOtp = async (req, res) => {
    let pending;
    try {
        const { phone, channel = "call" } = req.body;
        if (!["call","whatsapp"].includes(channel) || (channel === "whatsapp" && !whatsappReady())) {
            return res.json({ success:false, message:"This option is unavailable. Choose Call OTP." });
        }
        if (!isIndianMobile(phone)) {
            return res.json({ success: false, message: "Enter a valid 10-digit Indian mobile number" });
        }
        const since = new Date(Date.now() - 10 * 60 * 1000);
        const recent = await otpModel.find({ phone, createdAt: { $gte: since } })
            .sort({ createdAt: -1 }).limit(MAX_REQUESTS_PER_10MIN + 1);
        if (recent.length >= MAX_REQUESTS_PER_10MIN) {
            return res.json({ success: false, message: "Too many OTP requests. Try again later" });
        }
        const remaining = recent[0] ? new Date(recent[0].createdAt).getTime() + RESEND_COOLDOWN_MS - Date.now() : 0;
        if (remaining > 0) {
            return res.json({ success: false, message: "Please wait before resending OTP",
                channel: recent[0].channel || "call", resendAfter: Math.ceil(remaining / 1000) });
        }
        const whatsapp = channel === "whatsapp";
        const otp = whatsapp ? null : newOtp();
        pending = await otpModel.create({
            phone, channel, ...(whatsapp ? {} : {otpHash:hashOtp(otp)}),
            expiresAt: new Date(Date.now() + OTP_TTL_MS)
        });
        if (whatsapp) await sendWhatsApp(phone);
        else await sendOtpSms(phone, otp);
        return res.json({
            success:true, channel, message:"OTP requested",
            resendAfter:RESEND_COOLDOWN_MS / 1000,
            ...(!whatsapp && devOtpEnabled() ? {devOtp:otp} : {})
        });
    } catch {
        if (pending) await otpModel.deleteOne({_id:pending._id}).catch(() => {});
        res.json({success:false, message:"Could not request OTP. Try again or switch methods."});
    }
}

// POST /api/otp/login  { phone, otp, name? } — verify + find-or-create account, returns JWT
const loginWithOtp = async (req, res) => {
    try {
        const { phone, name } = req.body;
        if (!isIndianMobile(phone)) {
            return res.json({ success: false, message: "Enter a valid 10-digit Indian mobile number" });
        }
        // OTP must actually be verified before issuing a JWT
        const { ok, message } = await checkOtp(phone, req.body.otp);
        if (!ok) return res.json({ success: false, message });
        let user = await userModel.findOne({ phone });
        if (!user) {
            user = await new userModel({
                name: normalizeProfileName(name) || DEFAULT_PROFILE_NAME,
                otpProfileNameConfirmed: Boolean(normalizeProfileName(name)),
                email: "91" + phone + "@otp.apnabaithak.com",
                password: crypto.randomBytes(24).toString("hex"),
                role: "customer",
                phone,
                phoneVerified: true
            }).save();
        } else {
            if (user.role !== "customer") {
                return res.status(403).json({ success: false, message: "Use the staff sign-in page for this account." });
            }
            user.phoneVerified = true;
            const profileName = normalizeProfileName(name);
            if (profileName && user.name.startsWith("Guest")) user.name = profileName;
            if (!user.active) {
                return res.json({ success: false, message: "Account disabled" });
            }
            await user.save();
        }
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
        res.json({ success: true, token, name: user.name, phone, needsProfileName: needsOtpProfileName(user) });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Login failed" });
    }
};

export { startOtp, loginWithOtp };

// ---- Firebase Phone Auth ----
// Frontend verifies OTP with Firebase, sends idToken here.
// We verify via Admin SDK (service account JSON in FIREBASE_SERVICE_ACCOUNT env),
// then find-or-create Mongo user and return our JWT.
let fbAdmin = null;
const getFbAdmin = async () => {
    if (fbAdmin) return fbAdmin;
    let raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw && process.env.FIREBASE_KEY_FILE) {
        const { default: fs } = await import("fs");
        raw = fs.readFileSync(process.env.FIREBASE_KEY_FILE, "utf8");
    }
    if (!raw) return null;
    const { default: admin } = await import("firebase-admin");
    const creds = JSON.parse(raw);
    fbAdmin = admin.apps.length
        ? admin.app()
        : admin.initializeApp({ credential: admin.credential.cert(creds) });
    return fbAdmin;
};

// POST /api/otp/firelogin  { idToken, name? } — public
const fireLogin = async (req, res) => {
    try {
        const { idToken, name } = req.body;
        if (!idToken) return res.json({ success: false, message: "Missing token" });
        const admin = await getFbAdmin();
        if (!admin) {
            return res.json({ success: false, message: "Phone login is temporarily unavailable. Please contact the restaurant." });
        }
        const decoded = await admin.auth().verifyIdToken(idToken);
        if (decoded.firebase?.sign_in_provider !== "phone") {
            return res.status(401).json({ success: false, message: "Phone verification required" });
        }
        const e164 = decoded.phone_number || "";
        const m = e164.replace(/^\+91/, "");
        if (!/^[6-9]\d{9}$/.test(m)) {
            return res.json({ success: false, message: "Non-Indian number" });
        }
        let user = await userModel.findOne({ phone: m });
        if (!user) {
            user = await new userModel({
                name: normalizeProfileName(name) || DEFAULT_PROFILE_NAME,
                otpProfileNameConfirmed: Boolean(normalizeProfileName(name)),
                email: `91${m}@otp.apnabaithak.com`,
                password: crypto.randomBytes(24).toString("hex"),
                role: "customer",
                phone: m,
                phoneVerified: true
            }).save();
        } else {
            if (user.role !== "customer") {
                return res.status(403).json({ success: false, message: "Use the staff sign-in page for this account." });
            }
            user.phoneVerified = true;
            const profileName = normalizeProfileName(name);
            if (profileName && user.name.startsWith("Guest")) user.name = profileName;
            if (!user.active) {
                return res.json({ success: false, message: "Account disabled" });
            }
            await user.save();
        }
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
        res.json({ success: true, token, name: user.name, phone: m, needsProfileName: needsOtpProfileName(user) });
    } catch (error) {
        console.log("[firelogin]", error.message);
        res.json({ success: false, message: "Firebase verify fail" });
    }
};

export { fireLogin };

const otpProfileStatus = (req, res) => {
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, needsProfileName: needsOtpProfileName(req.user) });
};

const completeOtpProfile = async (req, res) => {
    const name = normalizeProfileName(req.body.name);
    if (!name || req.body.name.trim().length > 80 || name === DEFAULT_PROFILE_NAME) {
        return res.status(400).json({ success: false, message: "Enter your name (1–80 characters)." });
    }
    try {
        if (needsOtpProfileName(req.user)) {
            const user = await userModel.findOneAndUpdate(
                { _id: req.user._id, role: "customer", active: true, phoneVerified: true,
                    name: req.user.name, otpProfileNameConfirmed: { $ne: true } },
                { $set: { name, otpProfileNameConfirmed: true } },
                { new: true, runValidators: true }
            ).select("name");
            if (user) return res.json({ success: true, name: user.name });
        }
        // An earlier save may have succeeded even if the client did not receive the response.
        if (req.user.otpProfileNameConfirmed && req.user.name === name) {
            return res.json({ success: true, name: req.user.name });
        }
        return res.status(409).json({ success: false, message: "Profile already completed. Please sign in again." });
    } catch {
        return res.status(500).json({ success: false, message: "Could not save your name. Try again." });
    }
};

export { completeOtpProfile, otpProfileStatus };

// POST /api/otp/check  { phone } — public.
// Step 1 of login: is this a returning customer? If yes, return name.
// (User asked to show name for returning customers, like all food apps.)
const checkCustomer = async (req, res) => {
    try {
        const { phone } = req.body;
        if (!isIndianMobile(phone)) {
            return res.json({ success: false, message: "Enter a valid 10-digit Indian mobile number" });
        }
        const user = await userModel.findOne({ phone, active: true }).select("name");
        if (user) {
            return res.json({ success: true, exists: true, name: user.name });
        }
        return res.json({ success: true, exists: false });
    } catch (error) {
        console.log(error);
        res.json({ success: false, message: "Error" });
    }
}

export { checkCustomer };

// GET /api/otp/diag — which SMS provider is active + is it configured?
const diag = async (req, res) => {
    const out = {
        provider: sms.smsProviderName(),
        msg91: {
            hasAuthKey: !!process.env.MSG91_API_KEY,
            hasSender: !!process.env.MSG91_SENDER,
            sender: process.env.MSG91_SENDER || "",
            hasTemplate: !!process.env.MSG91_TEMPLATE_ID,
            template: process.env.MSG91_TEMPLATE_ID || ""
        },
        twofactor: { hasKey: !!process.env.TWO_FACTOR_API_KEY },
        textlocal: {
            hasUser: !!process.env.TEXTLOCAL_USERNAME,
            hasPass: !!process.env.TEXTLOCAL_PASSWORD
        },
        fast2sms: { hasKey: !!process.env.FAST2SMS_API_KEY },
        hasWhatsapp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID),
        devOtp: devOtpEnabled()
    };
    if (process.env.MSG91_API_KEY) {
        try {
            const w = await fetch("https://api.msg91.com/api/balance.php?type=1", {
                headers: { authkey: process.env.MSG91_API_KEY }
            });
            const wt = await w.text();
            let j = null;
            try { j = JSON.parse(wt); } catch { /* not json */ }
            out.msg91.balance = j || wt.slice(0, 200);
        } catch (e) {
            out.msg91.balanceError = e.message;
        }
    }
    res.json(out);
};

export { diag };

// GET/POST /api/otp/testsend?phone=... — send a real OTP through the ACTIVE
// provider and return the gateway's raw response.
const testSend = async (req, res) => {
    const phone = String(req.body?.phone || req.query?.phone || "").replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) {
        return res.json({ success: false, message: "Invalid mobile" });
    }
    const otp = String(crypto.randomInt(100000, 1000000));
    try {
        const result = await sms.sendOtpSms(phone, otp);
        res.json({
            success: true,
            provider: sms.smsProviderName(),
            phone,
            otp,
            result,
            raw: sms.smsLastRaw()
        });
    } catch (e) {
        res.json({
            success: false,
            provider: sms.smsProviderName(),
            phone,
            otp,
            error: e.message,
            raw: sms.smsLastRaw()
        });
    }
};

export { testSend };

// ---- Forgot password via phone OTP ----
