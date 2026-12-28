import {listen} from "./live.mjs";
import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import "./CustomerChat.css";

const options = { message: "Message", reminder: "Reminder", update: "Restaurant update", gift: "Gift coupon" };
const timestamp = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default function CustomerChat({ token, api, initialCustomer }) {
  const [customers, setCustomers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [threads, setThreads] = useState([]);
  const [query, setQuery] = useState("");
  const [customerId, setCustomerId] = useState(initialCustomer || "");
  const [conversation, setConversation] = useState(null);
  const [kind, setKind] = useState("message");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const client = api(token);
    const config = { signal: controller.signal, timeout: 8000 };
    Promise.all([client.get("/api/admin/customers", config), client.get("/api/coupon/admin/all", config)])
      .then(([customersResponse, couponsResponse]) => {
        if (controller.signal.aborted) return;
        if (!customersResponse.data.success || !couponsResponse.data.success) throw new Error();
        setCustomers(customersResponse.data.data.filter((customer) => customer.active !== false));
        setCoupons(couponsResponse.data.data.filter((coupon) => coupon.active && (!coupon.expiresAt || new Date(coupon.expiresAt) > new Date())));
        setLoadError("");
      }).catch(() => { if (!controller.signal.aborted) setLoadError("Could not load customers or coupons."); });
    const loadThreads = async () => {
      try {
        const { data } = await client.get("/api/inbox/admin/threads", config);
        if (!controller.signal.aborted && data.success) setThreads(data.threads);
      } catch { /* The selected conversation can still be opened. */ }
    };
    loadThreads();
    const off = listen(({type})=>{if(["ready","resync","message"].includes(type)) loadThreads();});
    return () => { controller.abort(); off(); };
  }, [api, token, refresh]);

  useEffect(() => {
    if (!customerId) return;
    const controller = new AbortController();
    const config = { signal: controller.signal, timeout: 8000 };
    const client = api(token);
    const load = async () => {
      try {
        const { data } = await client.get(`/api/inbox/admin/thread/${customerId}`, config);
        if (controller.signal.aborted) return;
        if (!data.success) throw new Error();
        setConversation({ customerId, messages: data.messages });
        if (!document.hidden && data.messages.some((message) => message.from === "customer" && !message.readAt)) {
          const { data: read } = await client.post(`/api/inbox/admin/thread/${customerId}/read`, { through: data.messages[0]._id }, config);
          if (!controller.signal.aborted && read.success) {
            setThreads((previous) => previous.map((thread) => thread._id === customerId ? { ...thread, unread: 0 } : thread));
          }
        }
      } catch {
        if (!controller.signal.aborted) setConversation((previous) => ({
          customerId, messages: previous?.customerId === customerId ? previous.messages : [], error: true
        }));
      }
    };
    load();
    const off = listen(({type})=>{if(["ready","resync","message"].includes(type)) load();});
    return () => { controller.abort(); off(); };
  }, [api, token, customerId, refresh]);

  const send = async (event) => {
    event.preventDefault();
    if (sending || !customerId || !body.trim() || (kind === "gift" && !couponCode)) return;
    setSending(true);
    try {
      const { data } = await api(token).post("/api/inbox/admin/send", { customerId, kind, subject, body, couponCode }, { timeout: 10000 });
      if (!data.success) throw new Error(data.message);
      setBody("");
      setSubject("");
      setCouponCode("");
      setRefresh((value) => value + 1);
      toast.success("Sent to the customer’s inbox");
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || "Could not send message.");
    } finally { setSending(false); }
  };

  const byCustomer = new Map(threads.map((thread) => [thread._id, thread]));
  const selected = customers.find((customer) => customer._id === customerId);
  const needle = query.trim().toLowerCase();
  const visible = customers.filter((customer) =>
    `${customer.name} ${customer.email || ""} ${customer.phone || ""}`.toLowerCase().includes(needle)
  ).sort((a, b) => (Date.parse(byCustomer.get(b._id)?.latest) || 0) - (Date.parse(byCustomer.get(a._id)?.latest) || 0));
  const messages = conversation?.customerId === customerId ? conversation.messages : [];

  return (
    <section className="customer-chat-admin">
      <header><h2>Customer chat</h2><p>Send messages, reminders, updates and gift coupons from Apna Baithak.</p></header>
      {loadError && <p role="alert">{loadError} <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button></p>}
      <div className="customer-chat-layout">
        <section className="card customer-chat-list">
          <label>Find a customer<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, phone or email" /></label>
          <div className="customer-chat-recipients">
            {visible.map((customer) => (
              <button type="button" key={customer._id} aria-pressed={customerId === customer._id} disabled={sending} onClick={() => {
                if (customerId === customer._id) return;
                if ((body.trim() || subject.trim()) && !window.confirm("Discard this unsent draft and switch customers?")) return;
                setCustomerId(customer._id); setBody(""); setSubject(""); setCouponCode(""); setKind("message");
              }}>
                <span><strong>{customer.name}</strong><small>{customer.phone || customer.email}</small></span>
                {byCustomer.get(customer._id)?.unread > 0 && <b>{byCustomer.get(customer._id).unread} new</b>}
              </button>
            ))}
            {visible.length === 0 && <p>No matching customers.</p>}
          </div>
        </section>
        <section className="card customer-chat-thread">
          {!selected ? <p>Select a customer to open a conversation.</p> : <>
            <h3>{selected.name}</h3>
            {conversation?.customerId === customerId && conversation.error && <p role="alert">Could not refresh this conversation. <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button></p>}
            <div className="customer-chat-messages">
              {!messages.length && <p>{conversation?.customerId === customerId ? "No messages yet." : "Loading conversation…"}</p>}
              {[...messages].reverse().map((message) => (
                <article key={message._id} className={message.from === "restaurant" ? "chat-from-restaurant" : ""}>
                  <small>{message.from === "restaurant" ? options[message.kind] : selected.name} · {timestamp.format(new Date(message.createdAt))}</small>
                  {message.subject && <strong>{message.subject}</strong>}
                  <p>{message.body}</p>
                  {message.couponCode && <b>Coupon {message.couponCode}</b>}
                </article>
              ))}
            </div>
            <form className="customer-chat-compose" onSubmit={send}>
              <div>
                <label>Send as<select aria-label="Send as" value={kind} onChange={(event) => setKind(event.target.value)}>
                  {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select></label>
                {kind === "gift" && <label>Gift coupon<select aria-label="Gift coupon" value={couponCode} onChange={(event) => setCouponCode(event.target.value)} required>
                  <option value="">Choose an active coupon</option>
                  {coupons.map((coupon) => <option key={coupon.code}>{coupon.code}</option>)}
                </select></label>}
              </div>
              <label>Subject (optional)<input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={100} /></label>
              <label>Message<textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={1000} rows={4} required /></label>
              <button type="submit" disabled={sending || !body.trim() || (kind === "gift" && !couponCode)}>{sending ? "Sending…" : "Send to customer"}</button>
            </form>
          </>}
        </section>
      </div>
    </section>
  );
}
