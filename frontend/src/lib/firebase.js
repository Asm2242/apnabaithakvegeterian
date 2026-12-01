// NOTE: Firebase *web* config (apiKey/authDomain/projectId) is public by
// design — it is shipped to the browser and is not a secret. Secrets stay
// on the backend. Env vars override these defaults for other deployments.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBHKiCCYg6sLdGH2_tkmhYi6YAClP1BzGY",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "apnabaithak-a89e8.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "apnabaithak-a89e8",
};

export const firebaseConfigured = !!firebaseConfig.apiKey;

let verifier = null;
let confirmation = null;
let firebaseSession;
let verifiedToken = null;

const loadFirebase = () => {
  firebaseSession ??= Promise.all([import("firebase/app"), import("firebase/auth")])
    .then(([app, sdk]) => ({ sdk, auth: sdk.getAuth(app.getApps()[0] || app.initializeApp(firebaseConfig)) }))
    .catch((error) => { firebaseSession = null; throw error; });
  return firebaseSession;
};

// Send a Firebase SMS to the customer's Indian mobile number.
export const fbSend = async (phone) => {
  const { sdk, auth } = await loadFirebase();
  verifier ??= new sdk.RecaptchaVerifier(auth, "recaptcha-container", { size: "invisible" });
  confirmation = await sdk.signInWithPhoneNumber(auth, "+91" + phone, verifier);
};

// verify code -> Firebase ID token (sent to our backend firelogin)
export const fbVerify = async (code) => {
  if (!confirmation) throw new Error("no-otp-session");
  if (verifiedToken) return verifiedToken;
  const { sdk, auth } = await loadFirebase();
  const cred = await confirmation.confirm(code);
  verifiedToken = await cred.user.getIdToken();
  await sdk.signOut(auth);
  return verifiedToken;
};

export const fbReset = () => {
  confirmation = null;
  verifiedToken = null;
  try {
    verifier?.clear();
  } catch { /* ignore */ }
  verifier = null;
};

// Firebase error codes -> message user ko dikhana hai (Hinglish + hint)
export const fbErrorText = (code) => {
  switch (code) {
    case "auth/invalid-otp":
    case "auth/invalid-verification-code":
      return "Incorrect OTP — please type it carefully";
    case "auth/code-expired":
      return "OTP has expired — please resend";
    case "auth/quota-exceeded":
    case "auth/billing-not-enabled":
      return "SMS service is unavailable — please contact the restaurant";
    case "auth/unauthorized-domain":
      return "This site is not allowed — please contact the restaurant";
    case "auth/captcha-check-failed":
      return "Could not complete the security check — please try again";
    case "auth/operation-not-allowed":
      return "Phone login is disabled — please contact the restaurant";
    case "auth/too-many-requests":
      return "Too many attempts — please try again later";
    case "auth/network-request-failed":
      return "Network error — check connection";
    default:
      return "Could not verify the OTP — please resend";
  }
};
