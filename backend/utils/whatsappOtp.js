// Fast2SMS Smart OTP. Use a WhatsApp-only OTP ID, not a bulk message template ID.
// https://docs.fast2sms.com/reference/send-otp
export const whatsappReady = () => Boolean(
  process.env.FAST2SMS_API_KEY?.trim() && process.env.FAST2SMS_WHATSAPP_OTP_ID?.trim()
);

async function smartOtp(action, payload) {
  if (!whatsappReady()) throw new Error("WhatsApp OTP unavailable");
  const response = await fetch("https://www.fast2sms.com/dev/otp/" + action, {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(10000),
    headers: { Authorization:process.env.FAST2SMS_API_KEY.trim(), "Content-Type":"application/json", Accept:"application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (action === "verify" && data?.return === false && [200,400].includes(response.status)) return false;
  if (!response.ok || data?.return !== true || Number(data.status_code) !== 200)
    throw new Error("Smart OTP request failed");
  return true;
}

export const sendWhatsApp = mobile => smartOtp("send", {
  mobile, otp_id:process.env.FAST2SMS_WHATSAPP_OTP_ID?.trim(), otp_expiry:5, otp_length:6,
});
export const verifyWhatsApp = (mobile, otp) => smartOtp("verify", {mobile,otp});
