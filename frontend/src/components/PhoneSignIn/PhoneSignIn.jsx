import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import PropTypes from "prop-types";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import Icon from "../Icon";
import "./PhoneSignIn.css";

export default function PhoneSignIn({ onSuccess }) {
  const { url, setToken, loadCartData, cartItems } = useContext(StoreContext);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [action, setAction] = useState("");
  const busy = Boolean(action);
  const [retryAt, setRetryAt] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const [profileToken, setProfileToken] = useState("");
  const [name, setName] = useState("");
  const codeInput = useRef(null);
  const nameInput = useRef(null);

  useEffect(() => {
    if (!retryAt || profileToken) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
      setResendIn(left);
      if (!left) setRetryAt(0);
    };
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [retryAt, profileToken]);

  const countdown = seconds => {
    setResendIn(seconds);
    setRetryAt(seconds ? Date.now() + seconds * 1000 : 0);
  };
  useEffect(() => { if (codeSent) codeInput.current?.focus(); }, [codeSent]);

  useEffect(() => { if (profileToken) nameInput.current?.focus(); }, [profileToken]);

  const finishSignIn = async (token, greeting) => {
    localStorage.setItem("token", token);
    setToken(token);
    await loadCartData(token, cartItems);
    toast.success(greeting);
    onSuccess();
  };

  const saveName = async (event) => {
    event.preventDefault();
    if (busy || !profileToken) return;
    const profileName = name.trim();
    if (!profileName) {
      toast.error("Enter your name.");
      return;
    }
    setAction("save");
    try {
      const { data } = await axios.post(`${url}/api/otp/profile-name`, { name: profileName },
        { headers: { token: profileToken }, timeout: 15000 });
      if (!data.success) {
        toast.error(data.message || "Could not save your name.");
        return;
      }
      await finishSignIn(profileToken, `Welcome, ${data.name}!`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not save your name. Try again.");
    } finally {
      setAction("");
    }
  };

  const send = async () => {
    if (busy || resendIn > 0) return;
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error("Enter a valid 10-digit Indian mobile number");
      return;
    }
    setAction("call");
    try {
      const { data } = await axios.post(`${url}/api/otp/start`, { phone }, { timeout: 30000 });
      if (!data.success || data.devOtp) {
        if (data.resendAfter > 0) {
          countdown(data.resendAfter);
          setCodeSent(true);
          toast.info("A call was already requested. Enter the latest code or wait to call again.");
        } else {
          toast.error(/wait|too many/i.test(data.message)
            ? "Please wait before requesting another call."
            : "Couldn’t request an OTP call. Please try again later.");
        }
        return;
      }
      setCode("");
      setCodeSent(true);
      countdown(data.resendAfter ?? 30);
    } catch (error) {
      toast.error(error.response?.status === 429
        ? "Too many requests. Please try again later."
        : "Couldn’t confirm the call request. Check your phone before trying again.");
    } finally {
      setAction("");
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
    setAction("verify");
    try {
      const { data } = await axios.post(`${url}/api/otp/login`, { phone, otp: code }, { timeout: 15000 });
      if (!data.success || !data.token) {
        toast.error(data.message || "Could not sign in");
        return;
      }
      if (data.needsProfileName) {
        setProfileToken(data.token);
        return;
      }
      await finishSignIn(data.token, data.name ? `Welcome back, ${data.name}!` : "Welcome back!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not sign in. Please try again.");
    } finally {
      setAction("");
    }
  };

  if (profileToken) {
    return (
      <form className="phone-sign-in" onSubmit={saveName} aria-label="Complete your customer profile">
        <h2 className="voice-verified"><Icon name="check" size={26}/> Phone verified</h2>
        <p className="phone-hint">Enter your name to complete your profile.</p>
        <label>
          Your name
          <input ref={nameInput} type="text" autoComplete="name" maxLength={80} value={name}
            required disabled={busy} onChange={(event) => setName(event.target.value)} />
        </label>
        <button className="otp-gate-btn" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save & continue"}
        </button>
      </form>
    );
  }

  return (
    <form className="phone-sign-in" onSubmit={submit} noValidate>
      <h2>{codeSent ? "Enter your OTP" : "Sign in to order"}</h2>
      <div className="voice-hint" role="status">
        <span className={codeSent && !busy ? "voice-icon ringing" : "voice-icon"}><Icon name="phone" size={21}/></span>
        <div>
          <strong>{codeSent ? "Answer the automated call" : "Get your OTP by call"}</strong>
          <p>{codeSent
            ? "Enter the 6-digit code you hear. It’s valid for 5 minutes."
            : "We’ll call your mobile number and read out a 6-digit code."}</p>
        </div>
      </div>
      {codeSent ? (
        <label>
          OTP for +91 {phone}
          <input ref={codeInput} type="text" inputMode="numeric" autoComplete="one-time-code"
            placeholder="6-digit OTP" value={code} disabled={busy}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
      ) : (
        <label>
          Mobile number (+91)
          <input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="Mobile number"
            value={phone} disabled={busy}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").replace(/^91(?=\d{10}$)|^0(?=\d{10}$)/, ""))} />
        </label>
      )}
      <button className="otp-gate-btn voice-submit" type="submit" disabled={busy || (!codeSent && resendIn > 0)} aria-live="polite">
        {busy && <span className="voice-spinner" aria-hidden="true" />}
        {action === "verify" ? "Verifying OTP…" : action === "call" ? "Requesting call…" : codeSent ? "Verify & sign in" : "Call me with OTP"}
      </button>
      {codeSent && (
        <div className="phone-sign-in-actions">
          <button className="otp-gate-link" type="button" disabled={busy || resendIn > 0} onClick={send}>
            {resendIn > 0 ? `Call again in ${resendIn}s` : "Call again"}
          </button>
          <button className="otp-gate-link" type="button" disabled={busy} onClick={() => {
            setCode("");
            setCodeSent(false);
            countdown(0);
          }}>Change number</button>
        </div>
      )}
    </form>
  );
}

PhoneSignIn.propTypes = { onSuccess: PropTypes.func.isRequired };
