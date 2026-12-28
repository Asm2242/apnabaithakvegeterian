import axios from "axios";

export const supportsDevicePush = () =>
  "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;

export async function currentDevicePush() {
  if (!supportsDevicePush()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? registration.pushManager.getSubscription() : null;
}

function publicKeyBytes(publicKey) {
  const encoded = publicKey.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(publicKey.length / 4) * 4, "=");
  return Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
}

async function pushRequest(url, token, path, payload) {
  const headers = { token };
  const { data } = payload
    ? await axios.post(`${url}/api/rider/push/${path}`, payload, { headers, timeout: 10000 })
    : await axios.get(`${url}/api/rider/push/${path}`, { headers, timeout: 10000 });
  if (!data.success) throw new Error(data.message || "Could not change notifications.");
  return data;
}

export async function enableDevicePush(url, token) {
  if (!supportsDevicePush()) throw new Error("This browser does not support web push.");
  if (await Notification.requestPermission() !== "granted") throw new Error("Allow notifications in your browser settings first.");
  const { publicKey } = await pushRequest(url, token, "key");
  await navigator.serviceWorker.register("/rider-push.js", { scope: "/" });
  const registration = await navigator.serviceWorker.ready;
  const applicationServerKey = publicKeyBytes(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && subscription.options?.applicationServerKey) {
    const current = new Uint8Array(subscription.options.applicationServerKey);
    if (current.length !== applicationServerKey.length || !current.every((value, index) => value === applicationServerKey[index])) {
      await subscription.unsubscribe();
      subscription = null;
    }
  }
  const created = !subscription;
  subscription ||= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  try {
    await pushRequest(url, token, "subscribe", { subscription: subscription.toJSON() });
  } catch (error) {
    if (created) await subscription.unsubscribe().catch(() => {});
    throw error;
  }
}

export async function disableDevicePush(url, token) {
  const subscription = await currentDevicePush();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  try { await pushRequest(url, token, "unsubscribe", { endpoint }); }
  catch { /* The browser subscription is already revoked. */ }
}
