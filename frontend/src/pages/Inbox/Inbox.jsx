import {listen} from "../../live.mjs";
import axios from "axios";
import { useContext, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import { currentDevicePush, disableDevicePush, enableDevicePush, supportsDevicePush } from "../../lib/devicePush";
import "./Inbox.css";

const labels = { reminder: "Reminder", update: "Restaurant update", gift: "Gift coupon", message: "Message" };
const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default function Inbox() {
  const { url, token, setShowLogin } = useContext(StoreContext);
  const [thread, setThread] = useState(null);
  const [threadError, setThreadError] = useState("");
  const [notice, setNotice] = useState("");
  const source = useLocation().state?.supportOrder;
  const orderId = typeof source==="string" && /^[a-f0-9]{24}$/i.test(source) ? source : "";
  const [draft, setDraft] = useState(() => orderId ? "I need help with order #" + orderId.slice(-6).toUpperCase() + ". " : "");
  const [sending, setSending] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!token) return;
    let current = true;
    currentDevicePush().then((subscription) => {
      if (current) setEnabled(Boolean(subscription) && Notification.permission === "granted");
    }).catch(() => {});
    return () => { current = false; };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const config = { headers: { token }, signal: controller.signal, timeout: 8000 };
    const load = async () => {
      try {
        const { data } = await axios.get(`${url}/api/inbox/mine`, config);
        if (!data.success || !Array.isArray(data.messages)) throw new Error();
        if (controller.signal.aborted) return;
        setThread({ token, messages: data.messages });
        setThreadError("");
        if (data.unread && data.messages[0]?._id && !document.hidden) {
          const read = await axios.post(`${url}/api/inbox/mine/read`, { through: data.messages[0]._id }, config);
          if (read.data.success) window.dispatchEvent(new Event("apna-inbox-change"));
        }
      } catch {
        if (!controller.signal.aborted) setThreadError("Could not refresh your inbox.");
      }
    };
    load();
    const off = listen(({type})=>{if(["ready","resync","message"].includes(type)) load();});
    return () => { controller.abort(); off(); };
  }, [url, token, refresh]);

  const changePush = async () => {
    setPushBusy(true);
    setNotice("");
    try {
      if (enabled) await disableDevicePush(url, token);
      else await enableDevicePush(url, token);
      setEnabled(!enabled);
      setNotice(enabled ? "Notifications turned off on this device." : "Notifications are on for this device.");
    } catch (error) {
      setNotice(error.response?.data?.message || error.message || "Could not update notifications.");
    } finally { setPushBusy(false); }
  };

  const send = async (event) => {
    event.preventDefault();
    if (!draft.trim() || sending) return;
    setSending(true);
    setNotice("");
    try {
      const { data } = await axios.post(`${url}/api/inbox/mine/reply`, { body: draft.trim() }, { headers: { token }, timeout: 8000 });
      if (!data.success) throw new Error(data.message);
      setDraft("");
      setRefresh((value) => value + 1);
    } catch (error) {
      setNotice(error.response?.data?.message || "Could not send your message.");
    } finally { setSending(false); }
  };

  if (!token) return (
    <section className="customer-inbox"><h1>Inbox</h1><p>Sign in to see messages and set up notifications.</p>
      <button type="button" onClick={() => setShowLogin(true)}>Sign in</button>
    </section>
  );

  const messages = thread?.token === token ? thread.messages : [];
  return (
    <section className="customer-inbox">
      <header><h1>Inbox</h1><p>Messages, reminders and gifts from Apna Baithak.</p></header>
      <section className="inbox-device">
        <div><h2>Device notifications</h2><p>Get alerts for new messages and menu changes on this device.</p></div>
        {supportsDevicePush() ? (
          <button type="button" disabled={pushBusy} onClick={changePush}>{pushBusy ? "Updating…" : enabled ? "Turn off on this device" : "Enable notifications"}</button>
        ) : <p>Requires a web push browser. On iPhone or iPad, add Apna Baithak to your Home Screen and open it there.</p>}
      </section>

      {notice && <p role="status">{notice}</p>}
      {threadError && <p role="status">{threadError} <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button></p>}
      <section className="inbox-thread" aria-label="Conversation with Apna Baithak">
        {thread?.token !== token && !threadError ? <p role="status">Loading conversation…</p> : messages.length === 0 && <p>No messages yet. You can write to the restaurant below.</p>}
        {[...messages].reverse().map((message) => (
          <article key={message._id} className={message.from === "customer" ? "inbox-own" : ""}>
            <div className="inbox-message-meta">
              <strong>{message.from === "customer" ? "You" : "Apna Baithak"}</strong>
              <time dateTime={message.createdAt}>{date.format(new Date(message.createdAt))}</time>
            </div>
            {message.from === "restaurant" && message.kind !== "message" && <small>{labels[message.kind]}</small>}
            {message.subject && <h3>{message.subject}</h3>}
            <p>{message.body}</p>
            {message.couponCode && <div className="inbox-gift">
              <div><strong>{message.couponCode}</strong><p>Enter this coupon code in your cart. Coupon terms apply.</p></div>
              <Link to="/cart">Open cart</Link>
            </div>}
          </article>
        ))}
      </section>
      <form className="inbox-compose" onSubmit={send}>
        {orderId && <Link to={"/track/"+orderId}>← Back to order #{orderId.slice(-6).toUpperCase()}</Link>}
        <label>Message the restaurant<textarea value={draft} maxLength={1000} onChange={(event) => setDraft(event.target.value)} rows={3} required /></label>
        <button type="submit" disabled={sending || !draft.trim()}>{sending ? "Sending…" : "Send message"}</button>
      </form>
    </section>
  );
}
