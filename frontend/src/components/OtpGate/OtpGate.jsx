import { assets } from "../../assets/assets";
import PhoneSignIn from "../PhoneSignIn/PhoneSignIn";
import PropTypes from "prop-types";
import "./OtpGate.css";

const OtpGate = ({ onDone }) => {
  return (
    <div className="otp-gate">
      <div className="gate-orbs"><span /><span /><span /></div>
      <div className="gate-float gate-float-1">🍛</div>
      <div className="gate-float gate-float-2">🍲</div>
      <div className="gate-float gate-float-3">🫓</div>
      <div className="gate-float gate-float-4">🥘</div>

      <div className="otp-gate-card">
        <div className="gate-brand">
          <div className="gate-logo-wrap"><img src={assets.baithakLogo} alt="Apna Baithak" /></div>
          <div>
            <p className="otp-gate-logo">Apna Baithak</p>
            <p className="otp-gate-sub">Pure Veg • Eldeco City, Lucknow</p>
          </div>
        </div>

        <div className="gate-welcome"><span>✨</span> Fresh. Hot. Home-style. <span>✨</span></div>

        <PhoneSignIn onSuccess={() => onDone(true)} />
        <button type="button" onClick={() => onDone(false)} className="otp-gate-link">
          Skip for now — just browsing
        </button>
      </div>
    </div>
  );
};

OtpGate.propTypes = { onDone: PropTypes.func.isRequired };

export default OtpGate;
