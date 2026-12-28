import { menuNotice } from "./menuNotice.js";
import mongoose from "mongoose";
import * as webPush from "web-push";
import PushSubscription from "../models/pushSubscriptionModel.js";

const KeyStore = mongoose.model("webPushKey", new mongoose.Schema({
    _id: String, publicKey: String, privateKey: String
}));
let keysPromise;

export function pushKeys() {
    if (!keysPromise) {
        keysPromise = (async () => {
            const saved = await KeyStore.findById("vapid").lean();
            if (saved) return saved;
            try {
                return await KeyStore.findOneAndUpdate(
                    { _id: "vapid" }, { $setOnInsert: webPush.generateVAPIDKeys() }, { upsert: true, new: true }
                ).lean();
            } catch (error) {
                if (error.code === 11000) return KeyStore.findById("vapid").lean();
                throw error;
            }
        })().catch((error) => { keysPromise = undefined; throw error; });
    }
    return keysPromise;
}

export function validatePushSubscription(subscription) {
    if (typeof subscription?.endpoint !== "string" || subscription.endpoint.length > 2048) return false;
    try {
        const url = new URL(subscription.endpoint);
        const hostname = url.hostname;
        const allowed = hostname === "fcm.googleapis.com" ||
            hostname === "updates.push.services.mozilla.com" ||
            hostname.endsWith(".notify.windows.com") ||
            hostname === "web.push.apple.com" || hostname.endsWith(".web.push.apple.com");
        if (!allowed || url.protocol !== "https:" || url.port || url.username || url.password || url.hash) return false;
        const { p256dh, auth } = subscription.keys || {};
        return typeof p256dh === "string" && /^[\w-]{87}$/.test(p256dh) &&
            typeof auth === "string" && /^[\w-]{22}$/.test(auth) &&
            Buffer.from(p256dh, "base64url")[0] === 4;
    } catch { return false; }
}

export async function sendCustomerPush(filter, payload, options = {}) {
    const keys = await pushKeys();
    let pending = [];
    for await (const row of PushSubscription.find(filter).lean().cursor()) {
        pending.push((async () => {
            try {
                await webPush.sendNotification(
                    { endpoint: row.endpoint, keys: row.keys },
                    JSON.stringify(payload),
                    {
                        TTL: 3600, timeout: 8000, ...options,
                        vapidDetails: { subject: "https://apnabaithak.com", publicKey: keys.publicKey, privateKey: keys.privateKey }
                    }
                );
            } catch (error) {
                if (error.statusCode === 404 || error.statusCode === 410) {
                    await PushSubscription.deleteOne({ _id: row._id, updatedAt: row.updatedAt });
                }
            }
        })());
        if (pending.length >= 20) {
            await Promise.allSettled(pending);
            pending = [];
        }
    }
    await Promise.allSettled(pending);
}

let menuTimer;
const newDishNames = new Set();

export function queueMenuPush({ newDishName } = {}) {
    const name = typeof newDishName === "string" ? newDishName.trim() : "";
    const wasNamed = newDishNames.size > 0;
    if (name) newDishNames.add(name);
    if (menuTimer && (!name || wasNamed)) return;
    // Give staff time to add several dishes without a push for every item.
    if (menuTimer) clearTimeout(menuTimer);
    menuTimer = setTimeout(() => {
        menuTimer = undefined;
        const payload = menuNotice([...newDishNames]);
        newDishNames.clear();
        sendCustomerPush({ menuUpdates: true }, payload)
            .catch((error) => console.error("Menu push failed", error.name));
    }, name ? 180_000 : 2500);
    menuTimer.unref();
}
