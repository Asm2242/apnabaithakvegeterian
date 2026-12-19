import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import "./PhoneSignIn.css";

export default function PhoneSignIn({ onSuccess }) {
  const { url, setToken, loadCartData } = useContext(StoreContext);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const codeInput = useRef(null);

  useEffect(() => {
    if (resendIn < 1) return;
    const timer = setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);
  useEffect(() => { if (codeSent) codeInput.current?.focus(); }, [codeSent]);

  const send = async () => {
    if (busy || resendIn > 0) return;
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error("Enter a valid 10-digit Indian mobile number");
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post(`${url}/api/otp/start`, { phone }, { timeout: 30000 });
      if (!data.success || data.devOtp) {
        setCodeSent(false);
        setCode("");
        toast.error(/wait|too many/i.test(data.message)
          ? "Please wait before requesting another OTP."
          : "SMS unavailable. Please try again later.");
        return;
      }
      setCode("");
      setCodeSent(true);
      setResendIn(30);
      toast.success("OTP sent to your mobile");
    } catch {
      toast.error("SMS request failed. Please try again later.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!codeSent) { await send(); return; }
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the six-digit OTP");
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post(`${url}/api/otp/login`, { phone, otp: code }, { timeout: 15000 });
      if (!data.success || !data.token) {
        toast.error(data.message || "Could not sign in");
        return;
      }
      localStorage.setItem("token", data.token);
      setToken(data.token);
      await loadCartData(data.token);
      toast.success(`Welcome, ${data.name || "friend"}!`);
      onSuccess();
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="phone-sign-in" onSubmit={submit} noValidate>
      <h2>Sign in with your mobile</h2>
      {codeSent ? (
        <label>
          Enter the OTP sent to +91 {phone}
          <input ref={codeInput} type="text" inputMode="numeric" autoComplete="one-time-code"
            placeholder="6-digit OTP" maxLength={6} value={code} disabled={busy}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
        </label>
      ) : (
        <label>
          Mobile number (+91)
          <input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="Mobile number"
            maxLength={10} value={phone} disabled={busy}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))} />
        </label>
      )}
      <button className="otp-gate-btn" type="submit" disabled={busy || (!codeSent && resendIn > 0)}>
        {busy ? (codeSent ? "Verifying…" : "Sending…") : codeSent ? "Verify & sign in" : "Send OTP"}
      </button>
      {codeSent && (
        <div className="phone-sign-in-actions">
          <button className="otp-gate-link" type="button" disabled={busy || resendIn > 0} onClick={send}>
            {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend OTP"}
          </button>
          <button className="otp-gate-link" type="button" disabled={busy} onClick={() => {
            setCode("");
            setCodeSent(false);
            setResendIn(0);
          }}>Change number</button>
        </div>
      )}
    </form>
  );
}

PhoneSignIn.propTypes = { onSuccess: PropTypes.func.isRequired };
