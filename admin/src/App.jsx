import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./App.css";
import "./overview.css";
import "./Coupons.css";
import Foods from "./Foods";
import DairyStock from "./DairyStock";
import CustomerChat from "./CustomerChat";
import DispatchDesk from "./DispatchDesk";
import OrderAlerts from "./OrderAlerts";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const FLOW = ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];

const api = (token) => axios.create({ baseURL: API, headers: { token } });

function Switch({ checked, onChange, disabled }) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        checked={!!checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="track" />
      <span className="thumb" />
      <span className="state">OFF</span>
      <span className="state on">ON</span>
    </label>
  );
}

function Settings({ token }) {
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await api(token).get("/api/admin/settings", { timeout: 10000 });
      if (!res.data.success) throw new Error();
      setSettings(res.data.data);
    } catch { toast.error("Could not load shop settings"); }
  };
  useEffect(() => { load(); }, [token]);

  const flip = async (key, value) => {
    setBusy(true);
    try {
      const res = await api(token).post("/api/admin/settings", { key, value }, { timeout: 10000 });
      if (!res.data.success) throw new Error(res.data.message || "Update failed");
      setSettings(res.data.data);
    } catch (error) {
      toast.error(error.message || "Update failed");
    } finally {
      setBusy(false);
    }
  };

  if (!settings) return <div className="card"><button type="button" onClick={load}>Load shop settings</button></div>;
  const acceptingOrders = settings.acceptingOrders !== false;

  return (
    <div className="card">
      <h3>⚙️ Shop Settings</h3>
      <div className="setting-row">
        <div className="info">
          <b>Accepting orders <span className={`pill ${acceptingOrders ? "live" : "off"}`}>{acceptingOrders ? "Open" : "Paused"}</span></b>
          <small>Pause new orders during a rush. Current orders can still be prepared, dispatched and tracked.</small>
        </div>
        <Switch checked={acceptingOrders} disabled={busy} onChange={(value) => flip("acceptingOrders", value)} />
      </div>
      <hr />
      <div className="setting-row">
        <div className="info">
          <b>
            Online Payment (Razorpay){" "}
            <span className={`pill ${settings.onlinePayment ? "live" : "off"}`}>
              {settings.onlinePayment ? "● Live" : "● Off"}
            </span>
          </b>
          <small>
            When switched off, customers will not see the online payment option at checkout —
            only Cash on Delivery will be available. It applies instantly to new orders.
          </small>
        </div>
        <Switch
          checked={settings.onlinePayment}
          disabled={busy}
          onChange={(value) => flip("onlinePayment", value)}
        />
      </div>
      <hr />
      <div className="setting-row">
        <div className="info">
          <b>Razorpay Keys</b>
          <small>
            Live key ID <code>{import.meta.env.VITE_RAZORPAY_KEY_ID || "set in Render env"}</code>.
            The secret stays only in the Render environment — never paste it here or in the browser.
          </small>
        </div>
      </div>
    </div>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const res = await axios.post(API + "/api/user/login", { email, password });
      if (res.data.success && res.data.role === "admin") {
        onLogin(res.data.token, res.data.name);
      } else if (res.data.success) {
        setErr("This account is not an admin");
      } else setErr(res.data.message);
    } catch {
      setErr("Login failed");
    }
  };
  return (
    <main className="login-wrap">
      <form onSubmit={submit} className="card login-card">
        <h1><img src="https://apnabaithak.com/apna-brand-192.png" width="40" height="40" alt="" /> Apna Baithak <span>Admin</span></h1>
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin email" type="email" required />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" required />
        {err && <p className="err">{err}</p>}
        <button type="submit">Login</button>
      </form>
    </main>
  );
}

function RiderSignal({ rider }) {
  const profile = rider.profile;
  const updatedAt = profile?.locationUpdatedAt ? new Date(profile.locationUpdatedAt).getTime() : null;
  const age = Number.isFinite(updatedAt) ? Math.max(0, Math.floor((Date.now() - updatedAt) / 1000)) : null;
  const hasCoordinates = Number.isFinite(profile?.lat) && Number.isFinite(profile?.lng);
  const live = profile?.onDuty && hasCoordinates && age != null && age <= 120;
  return (
    <div className="dispatch-signal">
      <strong>{rider.name}</strong>
      <span className={live ? "dispatch-live" : ""}>
        {live ? `GPS updated ${age}s ago` : profile?.onDuty ? "Waiting for fresh GPS" : "Off duty"}
      </span>
      {live && <a href={`https://www.google.com/maps/search/?api=1&query=${profile.lat},${profile.lng}`} target="_blank" rel="noreferrer">Open rider location</a>}
    </div>
  );
}

function Riders({ token }) {
  const [riders, setRiders] = useState([]);
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "", vehicle: "Bike" });
  const load = async () => {
    try {
      const res = await api(token).get("/api/rider/list", { timeout: 10000 });
      if (res.data.success) setRiders(res.data.data);
    } catch { /* Keep the last roster until the next refresh. */ }
  };
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [token]);
  const create = async (e) => {
    e.preventDefault();
    const res = await api(token).post("/api/rider/create", form);
    if (res.data.success) toast.success("Rider created");
    else toast.error(res.data.message || "Could not create rider");
    if (res.data.success) {
      setForm({ name: "", email: "", password: "", phone: "", vehicle: "Bike" });
      load();
    }
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div>
      <form onSubmit={create} className="card">
        <h3>Add rider</h3>
        <div className="grid">
          <input value={form.name} onChange={set("name")} placeholder="Name" required />
          <input value={form.email} onChange={set("email")} placeholder="Email" type="email" required />
          <input value={form.password} onChange={set("password")} placeholder="Password" type="password" required />
          <input value={form.phone} onChange={set("phone")} placeholder="10-digit mobile" />
          <input value={form.vehicle} onChange={set("vehicle")} placeholder="Vehicle" />
        </div>
        <button type="submit">Create rider</button>
      </form>
      {riders.map((r) => (
        <div key={r._id} className="card">
          <RiderSignal rider={r} />
          <p>{r.email} · {r.phone || "No phone"} · {r.profile?.vehicle || "Vehicle unavailable"} · {r.profile?.totalDeliveries || 0} deliveries</p>
        </div>
      ))}
    </div>
  );
}

function Customers({ token, onMessage }) {
  const [list, setList] = useState([]);
  const load = async () => {
    const res = await api(token).get("/api/admin/customers");
    if (res.data.success) setList(res.data.data);
  };
  useEffect(() => { load(); }, []);
  const toggle = async (id, active) => {
    await api(token).post("/api/admin/customer/active", { id, active: !active });
    load();
  };
  return (
    <div>
      {list.map((c) => (
        <div key={c._id} className="card food-row">
          <div>
            <b>{c.name}</b> • {c.email} • {c.phone || "no phone"}{" "}
            {c.phoneVerified ? "✓ verified" : "• not verified"} {!c.active && "• DISABLED"}
          </div>
          <div className="row">
            {c.active !== false && <button type="button" onClick={() => onMessage(c._id)}>Message</button>}
            <button onClick={() => toggle(c._id, c.active)}>{c.active ? "Disable" : "Enable"}</button>
          </div>
        </div>
      ))}
      {list.length === 0 && <p className="empty">No customers yet.</p>}
    </div>
  );
}

const EMPTY_COUPON = { code: "", description: "", type: "flat", value: "", minOrder: 0, maxDiscount: "", firstOrderOnly: false };

function Coupons({ token }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loadError, setLoadError] = useState(false);
  const editor = useRef(null);
  const load = async () => {
    try {
      const { data } = await api(token).get("/api/coupon/admin/all", { timeout: 10000 });
      if (!data.success) throw new Error();
      setList(data.data);
      setLoadError(false);
    } catch { setLoadError(true); }
  };
  useEffect(() => { load(); }, []);
  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api(token).post("/api/coupon/admin/save", {
        ...form, code: form.code.trim(), ...(editing ? { id: editing } : {})
      }, { timeout: 10000 });
      if (!data.success) throw new Error(data.message || "Could not save coupon");
      toast.success(editing ? "Coupon updated" : "Coupon created");
      reset();
      await load();
    } catch (error) { toast.error(error.message || "Could not save coupon"); }
    finally { setSaving(false); }
  };
  const reset = () => { setEditing(null); setForm(EMPTY_COUPON); };
  const edit = (coupon) => {
    setEditing(coupon._id);
    setForm({
      code: coupon.code, description: coupon.description || "", type: coupon.type,
      value: coupon.value, minOrder: coupon.minOrder ?? 0,
      maxDiscount: coupon.maxDiscount ?? "", firstOrderOnly: Boolean(coupon.firstOrderOnly),
    });
    editor.current?.scrollIntoView({ block: "center" });
    editor.current?.querySelector("input")?.focus({ preventScroll: true });
  };
  const toggle = async (id, active) => {
    setSaving(true);
    try {
      const { data } = await api(token).post("/api/coupon/admin/toggle", { id, active: !active }, { timeout: 10000 });
      if (!data.success) throw new Error();
      await load();
    } catch { toast.error("Could not change coupon status"); }
    finally { setSaving(false); }
  };
  const set = (k) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
  };
  const active = list.filter((coupon) => coupon.active).length;
  const matches = list.filter((coupon) =>
    (filter === "all" || Boolean(coupon.active) === (filter === "active")) &&
    `${coupon.code} ${coupon.description || ""}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <section className="coupon-studio">
      <div className="coupon-hero">
        <div><h2>Coupons</h2><p>Manage discounts and first-order offers.</p></div>
        <div className="coupon-counts"><span><b>{active}</b> enabled</span><span><b>{list.length - active}</b> disabled</span></div>
      </div>
      <div className="coupon-layout">
        <form ref={editor} onSubmit={save} className="card coupon-editor">
          <h3>{editing ? "Edit coupon" : "Create coupon"}</h3>
          <fieldset disabled={saving}>
            <label>Coupon code<input value={form.code} onChange={set("code")} placeholder="WELCOME50" required /></label>
            <label>Description<input value={form.description} onChange={set("description")} placeholder="First order offer" /></label>
            <div className="coupon-fields">
              <label>Discount type<select value={form.type} onChange={set("type")}><option value="flat">Flat amount</option><option value="percent">Percentage</option></select></label>
              <label>Discount {form.type === "percent" ? "(%)" : "(₹)"}<input value={form.value} onChange={set("value")} type="number" min="0.01" step="0.01" max={form.type === "percent" ? 100 : undefined} required /></label>
              <label>Minimum order (₹)<input value={form.minOrder} onChange={set("minOrder")} type="number" min="0" step="0.01" /></label>
              <label>Maximum discount (₹)<input value={form.maxDiscount} onChange={set("maxDiscount")} placeholder="No cap" type="number" min="0" step="0.01" /></label>
            </div>
            <label className="coupon-check"><input type="checkbox" checked={form.firstOrderOnly} onChange={set("firstOrderOnly")} /> First order only</label>
            <div className="row"><button className="coupon-save" type="submit">{saving ? "Saving…" : editing ? "Save changes" : "Create coupon"}</button>{editing && <button type="button" onClick={reset}>Cancel editing</button>}</div>
          </fieldset>
        </form>
        <section className="coupon-library" aria-label="Coupon library">
          <div className="coupon-filters">
            <input type="search" aria-label="Search coupons" placeholder="Search by code or description" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Coupon status" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All statuses</option><option value="active">Enabled</option><option value="disabled">Disabled</option></select>
          </div>
          {loadError && <p role="status">Could not load coupons. <button type="button" onClick={load}>Retry</button></p>}
          {!loadError && !matches.length && <p>No coupons match these filters.</p>}
          <div className="coupon-grid">
            {matches.map((c) => (
              <article key={c._id} className="coupon-ticket" data-editing={editing === c._id}>
                <div className="coupon-ticket-top"><h3>{c.code}</h3><span className={c.active ? "coupon-enabled" : ""}>{c.active ? "Enabled" : "Disabled"}</span></div>
                <strong className="coupon-value">{c.type === "flat" ? `₹${c.value}` : `${c.value}%`} off</strong>
                {c.description && <p>{c.description}</p>}
                <dl><div><dt>Minimum order</dt><dd>₹{c.minOrder ?? 0}</dd></div>{c.maxDiscount > 0 && <div><dt>Discount cap</dt><dd>₹{c.maxDiscount}</dd></div>}</dl>
                {c.firstOrderOnly && <small>First order only</small>}
                <div className="coupon-actions"><button type="button" disabled={saving} onClick={() => edit(c)}>Edit</button><button type="button" disabled={saving} onClick={() => toggle(c._id, c.active)}>{c.active ? "Disable" : "Enable"}</button></div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}

function Requests({ token }) {
  const [list, setList] = useState([]);
  const [note, setNote] = useState({});
  const load = async () => {
    const res = await api(token).get("/api/order/requests");
    if (res.data.success) setList(res.data.data);
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, []);
  const resolve = async (id, action) => {
    await api(token).post("/api/order/request/resolve", {
      id,
      action,
      adminNote: note[id] || ""
    });
    load();
  };
  const pending = list.filter((r) => r.status === "pending");
  const done = list.filter((r) => r.status !== "pending");
  return (
    <div>
      <h3>Pending ({pending.length})</h3>
      {pending.map((r) => (
        <div key={r._id} className="card">
          <b>{r.type.replace(/_/g, " ").toUpperCase()}</b> • order ₹{r.order?.[0]?.amount} • {r.order?.[0]?.customerName} {r.order?.[0]?.phone}
          <p>{r.details || "(no details)"}</p>
          <input
            placeholder="Reply note (optional)"
            value={note[r._id] || ""}
            onChange={(e) => setNote((n) => ({ ...n, [r._id]: e.target.value }))}
          />
          <div className="row">
            <button onClick={() => resolve(r._id, "resolved")}>✓ Accept</button>
            <button onClick={() => resolve(r._id, "rejected")} className="danger">✕ Reject</button>
          </div>
        </div>
      ))}
      {pending.length === 0 && <p className="empty">No pending requests. 👍</p>}
      <h3>Done ({done.length})</h3>
      {done.slice(0, 30).map((r) => (
        <div key={r._id} className="card">
          <b>{r.type.replace(/_/g, " ")}</b> • {r.status} • {r.order?.[0]?.customerName}
          {r.adminNote ? <p>Reply: {r.adminNote}</p> : null}
        </div>
      ))}
    </div>
  );
}

function Feedback({ token }) {
  const [list, setList] = useState([]);
  const load = async () => {
    const res = await api(token).get("/api/feedback");
    if (res.data.success) setList(res.data.data);
  };
  useEffect(() => { load(); }, []);
  const markSeen = async (id) => {
    await api(token).post("/api/feedback/seen", { id });
    load();
  };
  const del = async (id) => {
    if (!window.confirm("Delete this feedback?")) return;
    await api(token).post("/api/feedback/delete", { id });
    load();
  };
  const [publishing, setPublishing] = useState(false);
  const setFeedbackPlacement = async (feedback, field, enabled) => {
    if (enabled && !window.confirm("Publish this feedback text and rating? Check the text for personal details first.")) return;
    setPublishing(true);
    try {
      const { data } = await api(token).patch(`/api/feedback/${feedback._id}/placement`, { [field]: enabled });
      if (!data.success) throw new Error();
      setList((previous) => previous.map((item) => item._id === feedback._id ? { ...item, [field]: data[field] } : item));
    } catch {
      toast.error("Could not update feedback placement");
    } finally { setPublishing(false); }
  };
  const unseen = list.filter((f) => !f.seen).length;
  return (
    <div>
      <h3 className="list-head">💬 Customer feedback ({list.length}{unseen ? ` • ${unseen} new` : ""})</h3>
      {list.map((f) => (
        <div key={f._id} className={`card fb-row ${f.seen ? "" : "fb-new"}`}>
          <div className="fb-row-main">
            <div className="food-item-title">
              <b>{f.name}</b>
              <span className="fb-stars-sm">{"★".repeat(f.rating)}{"☆".repeat(5 - f.rating)}</span>
              <span className="cat-chip">{new Date(f.createdAt).toLocaleDateString()}</span>
              {!f.seen && <span className="pill off">NEW</span>}
            </div>
            <p className="food-item-desc">{f.message}</p>
            {f.phone ? <small className="fb-phone">📞 {f.phone}</small> : null}
          </div>
          <div className="review-placements">
            <label><input type="checkbox" disabled={publishing || f.showOnHome === true} checked={f.showOnFeedback === true || f.showOnHome === true} onChange={(event) => setFeedbackPlacement(f, "showOnFeedback", event.target.checked)} /> Show on feedback page</label>
            <label><input type="checkbox" disabled={publishing} checked={f.showOnHome === true} onChange={(event) => setFeedbackPlacement(f, "showOnHome", event.target.checked)} /> Feature feedback on homepage</label>
          </div>
          <div className="row">
            {!f.seen && <button onClick={() => markSeen(f._id)}>✓ Mark read</button>}
            <button className="danger" onClick={() => del(f._id)}>🗑️</button>
          </div>
        </div>
      ))}
      {list.length === 0 && <p className="empty">No feedback yet.</p>}
    </div>
  );
}

function Reviews({ token }) {
  const [list, setList] = useState([]);
  const [reportedOnly, setReportedOnly] = useState(false);
  const load = async () => {
    const res = await api(token).get("/api/review/admin/all");
    if (res.data.success) setList(res.data.data);
  };
  useEffect(() => { load(); }, []);
  const del = async (id) => {
    if (!window.confirm("Delete this review?")) return;
    await api(token).delete("/api/review/" + id);
    toast.success("Review deleted");
    load();
  };
  const dismiss = async (id) => {
    try {
      const res = await api(token).delete(`/api/review/${id}/reports`);
      if (!res.data.success) throw new Error();
      load();
    } catch { toast.error("Could not dismiss reports"); }
  };
  const [savingPlacement, setSavingPlacement] = useState(null);
  const updatePlacement = async (review, field, checked) => {
    setSavingPlacement(review._id);
    try {
      const { data } = await api(token).patch(`/api/review/${review._id}/placement`, { [field]: checked });
      if (!data.success) throw new Error();
      setList((previous) => previous.map((item) => item._id === review._id ? {
        ...item, showOnReviews: data.showOnReviews, showOnHome: data.showOnHome
      } : item));
    } catch { toast.error("Could not update review placement"); }
    finally { setSavingPlacement(null); }
  };
  const visible = list.filter((review) => !reportedOnly || review.reportCount > 0)
    .sort((a, b) => (b.reportCount || 0) - (a.reportCount || 0));
  return (
    <div>
      <h3 className="list-head">⭐ Dish reviews ({list.length})</h3>
      <label><input type="checkbox" checked={reportedOnly} onChange={(event) => setReportedOnly(event.target.checked)} /> Reported reviews only</label>
      {visible.map((r) => (
        <div key={r._id} className="card fb-row">
          <div className="fb-row-main">
            <div className="food-item-title">
              <b>{r.foodName}</b>
              <span className="fb-stars-sm">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
              <span className="cat-chip">{r.userName}</span>
              <span className="cat-chip">{new Date(r.createdAt).toLocaleDateString()}</span>
            </div>
            {r.reportCount > 0 && <p>{r.reportCount} customer report(s)</p>}
            {r.hasPhoto && <a href={`${API}/api/review/${r._id}/photo`} target="_blank" rel="noreferrer">View customer photo</a>}
            {r.comment ? <p className="food-item-desc">{r.comment}</p> : <p className="food-item-desc"><i>No comment</i></p>}
          </div>
          <div className="review-placements">
            <label><input type="checkbox" disabled={Boolean(savingPlacement)} checked={r.showOnReviews !== false} onChange={(event) => updatePlacement(r, "showOnReviews", event.target.checked)} /> Reviews page</label>
            <label><input type="checkbox" disabled={Boolean(savingPlacement)} checked={r.showOnHome === true} onChange={(event) => updatePlacement(r, "showOnHome", event.target.checked)} /> Feature on homepage</label>
          </div>
          <div className="row">
            {r.reportCount > 0 && <button type="button" onClick={() => dismiss(r._id)}>Dismiss reports</button>}
            <button className="danger" onClick={() => del(r._id)}>🗑️</button>
          </div>
        </div>
      ))}
      {visible.length === 0 && <p className="empty">{reportedOnly ? "No reported reviews." : "No reviews yet."}</p>}
    </div>
  );
}

function Chat({ token }) {
  const [msgs, setMsgs] = useState([
    { from: "bot", text: "Hello! 🙏 I'm the Apna Baithak assistant. Tap a button below or type — like 'advance all', 'report', 'hide chai'." }
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [pending, setPending] = useState(null); // { bundleId, suggestions:[{file, options}] }
  const [mapping, setMapping] = useState({});
  const [dishes, setDishes] = useState([]);
  const bottom = useRef(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setInput("");
    setMsgs((m) => [...m, { from: "me", text: msg }]);
    setBusy(true);
    try {
      const res = await api(token).post("/api/admin/bot", { message: msg });
      setMsgs((m) => [...m, { from: "bot", text: res.data.reply || res.data.message }]);
    } catch {
      setMsgs((m) => [...m, { from: "bot", text: "Bot error. Please try again." }]);
    }
    setBusy(false);
  };

  const uploadZip = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setZipBusy(true);
    setPending(null);
    setMapping({});
    setMsgs((m) => [...m, { from: "me", text: `📦 ${file.name} uploading…` }]);
    try {
      const fd = new FormData();
      fd.append("zip", file);
      const res = await api(token).post("/api/food/bulk-photos", fd, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 300000
      });
      const d = res.data;
      let text = d.message || "Done";
      setMsgs((m) => [...m, { from: "bot", text }]);
      if (d.suggestions?.length) {
        setPending({ bundleId: d.bundleId, suggestions: d.suggestions });
        if (dishes.length === 0) {
          const foods = await axios.get(API + "/api/food/list");
          if (foods.data.success) setDishes(foods.data.data);
        }
      } else if (d.unmatched?.length) {
        setMsgs((m) => [...m, { from: "bot", text: `❌ Could not match: ` + d.unmatched.slice(0, 10).join(", ") }]);
      }
    } catch {
      setMsgs((m) => [...m, { from: "bot", text: "Zip upload failed. Please send a .zip smaller than 50MB." }]);
    }
    setZipBusy(false);
    e.target.value = "";
  };

  const confirmMapping = async () => {
    const map = {};
    for (const s of pending.suggestions) {
      if (mapping[s.file]) map[s.file] = mapping[s.file];
    }
    if (Object.keys(map).length === 0) {
      setMsgs((m) => [...m, { from: "bot", text: "No dish selected. Please choose from the dropdown." }]);
      return;
    }
    setZipBusy(true);
    try {
      const res = await api(token).post("/api/food/bulk-confirm", {
        bundleId: pending.bundleId,
        mapping: map
      });
      setMsgs((m) => [...m, { from: "bot", text: res.data.message || "Done" }]);
      setPending(null);
      setMapping({});
    } catch {
      setMsgs((m) => [...m, { from: "bot", text: "Confirm fail. Zip dobara bhejo." }]);
    }
    setZipBusy(false);
  };

  return (
    <div className="chat">
      <div className="chat-msgs">
        {msgs.map((m, i) => (
          <div key={i} className={m.from === "me" ? "msg me" : "msg bot"}>{m.text}</div>
        ))}
        {pending && (
          <div className="msg bot suggest-box">
            <b>🤔 Spelling mismatch? Please choose the right dish:</b>
            {pending.suggestions.map((s) => (
              <div key={s.file} className="suggest-row">
                <span className="suggest-file">{s.file}</span>
                <select
                  value={mapping[s.file] || ""}
                  onChange={(e) => setMapping((mp) => ({ ...mp, [s.file]: e.target.value }))}
                >
                  <option value="">— skip —</option>
                  {s.options.map((o) => (
                    <option key={o.id} value={o.id}>{o.name} ({Math.round(o.score * 100)}%)</option>
                  ))}
                  {dishes
                    .filter((d) => !s.options.some((o) => o.id === String(d._id)))
                    .map((d) => (
                      <option key={d._id} value={d._id}>{d.name}</option>
                    ))}
                </select>
              </div>
            ))}
            <button className="confirm-btn" onClick={confirmMapping} disabled={zipBusy}>
              {zipBusy ? "Applying…" : "✅ Accept & apply"}
            </button>
          </div>
        )}
        <div ref={bottom} />
      </div>
      <div className="chat-quick">
        {["report", "advance all", "assign riders", "help"].map((q) => (
          <button key={q} onClick={() => send(q)} disabled={busy}>{q}</button>
        ))}
        <label className="zip-btn">
          {zipBusy ? "Uploading…" : "📦 photos.zip"}
          <input type="file" accept=".zip" hidden onChange={uploadZip} disabled={zipBusy} />
        </label>
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type... e.g. 'hide samosa'"
        />
        <button type="submit" disabled={busy}>➤</button>
      </form>
    </div>
  );
}

function Overview({ token, onTab }) {
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({});

  useEffect(() => {
    Promise.all([
      api(token).get("/api/order/list"),
      api(token).get("/api/admin/stats"),
    ])
      .then(([o, s]) => {
        if (o.data.success) setOrders(o.data.data || []);
        if (s.data.success) setStats(s.data.data);
      })
      .catch(() => toast.error("Dashboard load nahi hua"));
  }, [token]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const todays = orders.filter((o) => new Date(o.date).toISOString().slice(0, 10) === todayKey);
  const paidToday = todays.filter((o) => o.paymentStatus === "PAID");
  const onlineRevenue = paidToday.reduce((s, o) => s + (o.amount || 0), 0);
  const codRevenue = todays.filter((o) => o.paymentStatus === "COD").reduce((s, o) => s + (o.amount || 0), 0);
  const totalRevenue = onlineRevenue + codRevenue;

  const statusCounts = FLOW.map((s) => ({ label: s, n: orders.filter((o) => o.status === s).length }));
  const maxStatus = Math.max(1, ...statusCounts.map((s) => s.n));

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    return {
      label: d.toLocaleDateString("en-IN", { weekday: "short" }),
      n: orders.filter((o) => new Date(o.date).toISOString().slice(0, 10) === key).length,
    };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.n));

  return (
    <div className="overview">
      <div className="ov-head">
        <div>
          <h2>Dashboard</h2>
          <p>Yeh raha aaj ka Apna Baithak overview.</p>
        </div>
        <span className="ov-date">{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>

      <div className="ov-stats">
        <div className="ov-card revenue">
          <span>💰</span>
          <b>₹{totalRevenue}</b>
          <small>Today's revenue</small>
          <em>Online ₹{onlineRevenue} • COD ₹{codRevenue}</em>
        </div>
        <div className="ov-card">
          <span>📦</span>
          <b>{todays.length}</b>
          <small>Orders today</small>
        </div>
        <div className="ov-card">
          <span>🔥</span>
          <b>{stats.pendingOrders ?? 0}</b>
          <small>Live / pending</small>
        </div>
        <div className="ov-card">
          <span>⭐</span>
          <b>{stats.avgRating ? `${stats.avgRating}★` : "—"}</b>
          <small>Avg rating ({stats.reviewCount ?? 0})</small>
        </div>
      </div>

      <div className="ov-panels">
        <section className="ov-panel">
          <h3>📈 Last 7 days orders</h3>
          <div className="ov-chart">
            {days.map((d, i) => (
              <div className="ov-bar-wrap" key={i} title={`${d.label}: ${d.n} orders`}>
                <div className="ov-bar" style={{ height: `${Math.max(6, (d.n / maxDay) * 100)}%` }}>
                  <span>{d.n}</span>
                </div>
                <small>{d.label}</small>
              </div>
            ))}
          </div>
        </section>

        <section className="ov-panel">
          <h3>📊 Order status</h3>
          <div className="ov-status-list">
            {statusCounts.filter((s) => s.n > 0).map((s) => (
              <div className="ov-status-row" key={s.label}>
                <span>{s.label}</span>
                <div className="ov-track"><i style={{ width: `${(s.n / maxStatus) * 100}%` }} /></div>
                <b>{s.n}</b>
              </div>
            ))}
            {statusCounts.every((s) => !s.n) && <p className="empty">Abhi koi order nahi hai.</p>}
          </div>
        </section>
      </div>

      <section className="ov-panel">
        <h3>⚡ Quick actions</h3>
        <div className="ov-actions">
          <button onClick={() => onTab("orders")}>📦 Manage orders</button>
          <button onClick={() => onTab("foods")}>🍲 Edit menu</button>
          <button onClick={() => onTab("riders")}>🛵 Assign riders</button>
          <button onClick={() => onTab("coupons")}>🎟️ Coupons</button>
          <button onClick={() => onTab("chat")}>🤖 AI helper</button>
        </div>
      </section>
    </div>
  );
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("ab_admin_token") || "");
  const [tab, setTab] = useState("orders");
  const [chatCustomer, setChatCustomer] = useState("");
  const [theme, setTheme] = useState(localStorage.getItem("ab_admin_theme") || "dark");

  useEffect(() => {
    document.body.dataset.theme = theme;
    localStorage.setItem("ab_admin_theme", theme);
  }, [theme]);

  const login = (tok) => {
    setToken(tok);
    localStorage.setItem("ab_admin_token", tok);
  };
  const logout = () => {
    setToken("");
    localStorage.removeItem("ab_admin_token");
  };
  if (!token) return <Login onLogin={login} />;
  return (
    <div className="admin">
      <ToastContainer theme={theme} position="top-right" />
      <header className="admin-header">
        <div className="admin-header-top">
          <div className="admin-brand"><img src="https://apnabaithak.com/apna-brand-192.png" width="40" height="40" alt="" /><strong>Apna Baithak</strong><span>Admin</span></div>
          <div className="admin-header-actions">
            <OrderAlerts key={token} token={token} api={api} onOrders={() => setTab("orders")} />
            <button type="button" className="theme-btn" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
            <button type="button" onClick={logout}>Log out</button>
          </div>
        </div>
        <nav aria-label="Admin sections">
          {["overview", "orders", "requests", "foods", "dairy", "riders", "customers", "coupons", "settings", "feedback", "reviews", "inbox", "chat"].map((section) => (
            <button key={section} type="button" aria-current={tab === section ? "page" : undefined} onClick={() => setTab(section)}>
              {section === "chat" ? "AI helper" : section === "inbox" ? "Customer chat" : section === "dairy" ? "Dairy stock" : section}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === "overview" && <Overview token={token} onTab={setTab} />}
        {tab === "orders" && <DispatchDesk token={token} api={api} RiderSignal={RiderSignal} />}
        {tab === "requests" && <Requests token={token} />}
        {tab === "foods" && <Foods token={token} apiBase={API} />}
        {tab === "dairy" && <DairyStock token={token} apiBase={API} />}
        {tab === "riders" && <Riders token={token} />}
        {tab === "customers" && <Customers token={token} onMessage={(id) => { setChatCustomer(id); setTab("inbox"); }} />}
        {tab === "coupons" && <Coupons token={token} />}
        {tab === "settings" && <Settings token={token} />}
        {tab === "feedback" && <Feedback token={token} />}
        {tab === "reviews" && <Reviews token={token} />}
        {tab === "inbox" && <CustomerChat token={token} api={api} initialCustomer={chatCustomer} />}
        {tab === "chat" && <Chat token={token} />}
      </main>
    </div>
  );
}

export default App;
