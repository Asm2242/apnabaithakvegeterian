import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import "../PhoneSignIn/PhoneSignIn.css";
import "./LoginPopup.css";

export default function ExistingCustomerNamePrompt() {
  const { token, url } = useContext(StoreContext);
  const [promptFor, setPromptFor] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  const nameInput = useRef(null);
  const visible = Boolean(token && promptFor === token);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    axios.post(`${url}/api/otp/profile-name/status`, {}, {
      headers: { token }, signal: controller.signal, timeout: 15000
    }).then(({ data }) => {
      if (!controller.signal.aborted && data.success && data.needsProfileName) {
        setName("");
        setPromptFor(token);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [token, url]);

  useEffect(() => {
    const modal = dialog.current;
    if (visible && modal && !modal.open) {
      modal.showModal();
      nameInput.current?.focus();
    }
  }, [visible]);

  const submit = async (event) => {
    event.preventDefault();
    if (busy || !visible || !name.trim()) return;
    setBusy(true);
    try {
      const { data } = await axios.post(`${url}/api/otp/profile-name`, { name: name.trim() }, {
        headers: { token }, timeout: 15000
      });
      if (data.success) {
        setPromptFor("");
        toast.success(`Welcome, ${data.name}!`);
      } else {
        toast.error(data.message || "Could not save your name.");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not save your name. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!visible) return null;

  return (
    <dialog className="login-popup-container customer-name-dialog" ref={dialog}
      aria-labelledby="customer-name-title" onCancel={(event) => {
        event.preventDefault();
        if (!busy) setPromptFor("");
      }}>
      <form className="phone-sign-in" onSubmit={submit}>
        <h2 id="customer-name-title">Welcome!</h2>
        <label>
          Enter your name
          <input ref={nameInput} type="text" autoComplete="name" maxLength={80}
            value={name} required disabled={busy} onChange={(event) => setName(event.target.value)} />
        </label>
        <button className="otp-gate-btn" type="submit" disabled={busy || !name.trim()}>
          {busy ? "Saving…" : "Save & continue"}
        </button>
        <div className="phone-sign-in-actions">
          <button className="otp-gate-link" type="button" disabled={busy}
            onClick={() => setPromptFor("")}>Later</button>
        </div>
      </form>
    </dialog>
  );
}
