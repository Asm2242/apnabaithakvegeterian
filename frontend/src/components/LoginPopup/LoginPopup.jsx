import { useEffect } from "react";
import PropTypes from "prop-types";
import { assets } from "../../assets/assets";
import PhoneSignIn from "../PhoneSignIn/PhoneSignIn";
import "./LoginPopup.css";

const LoginPopup = ({ setShowLogin }) => {
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") setShowLogin(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setShowLogin]);

  return (
    <div className="login-popup" role="dialog" aria-modal="true" aria-label="Customer sign-in">
      <div className="login-popup-container otp-only">
        <div className="login-popup-title">
          <div className="otp-brand">
            <img src={assets.baithakLogo} alt="" />
            <h2>Apna Baithak</h2>
          </div>
          <button type="button" className="login-popup-dismiss" aria-label="Close sign-in"
            onClick={() => setShowLogin(false)}>×</button>
        </div>
        <PhoneSignIn onSuccess={() => setShowLogin(false)} />
      </div>
    </div>
  );
};

LoginPopup.propTypes = { setShowLogin: PropTypes.func.isRequired };

export default LoginPopup;
