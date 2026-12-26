import Kitchen from "./Kitchen";
import Operations from "./Operations";
import { lazy, Suspense } from "react";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./App.css";
import "./overview.css";
import "./Coupons.css";
import Foods from "./Foods";
import CustomerChat from "./CustomerChat";
import DispatchDesk from "./DispatchDesk";
import OrderAlerts from "./OrderAlerts";
import "./Workspace.css";

const sections = [
  ["overview", "Overview", "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"],
  ["operations","Day book","M4 3h16v18H4z M8 7h8 M8 12h8 M8 17h4"],
  ["orders", "Orders", "M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21z M9 8h6 M9 12h6"],
  ["kitchen","Kitchen","M3 18h18M5 16a7 7 0 0 1 14 0M12 9V6"],
  ["requests", "Requests", "M4 5h16v13H4z M4 5l8 7 8-7"],
  ["foods", "Menu", "M2 17h20 M4 17a8 8 0 0 1 16 0 M12 9V5 M10 5h4 M5 20h14"],
  ["riders", "Riders", "M7 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M23 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M4 17l4-8h8l-5 8H4 M20 17L15 4h-3 M5 6h4"],
  ["customers", "Customers", "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21a8 6 0 0 1 16 0 M18 5q5 3 0 6 M20 15q3 1 3 5"],
  ["coupons", "Coupons", "M3 4h18v5a3 3 0 0 0 0 6v5H3v-5a3 3 0 0 0 0-6z M9 15l6-6 M9 9h.3 M15 15h.3"],
  ["feedback", "Feedback", "M4 4h16v13H9l-5 4z M8 9h8 M8 13h5"],
  ["reviews", "Reviews", "M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"],
  ["inbox", "Customer chat", "M3 3h14v12H8l-5 4z M20 7h2v15l-5-4h-6"],
  ["chat", "AI helper", "M10 4q0 8 8 8-8 0-8 8 0-8-8-8 8 0 8-8 M19 2v6 M16 5h6"],
  ["settings", "Settings", "M3 6h4m4 0h10 M3 12h11m4 0h3 M3 18h4m4 0h10 M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M11 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0"],
];

function Glyph({ path }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}


const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const FLOW = ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];

const api = (token) => axios.create({ baseURL: API, headers: { token } });

function Switch({ checked, onChange, disabled, label }) {
  return (
    <label className="switch">
      <input
        type="checkbox"
        aria-label={label}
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
      <label className="setting-row">Automatically assign ready deliveries to on-duty riders with recent GPS
        <input disabled={busy} type="checkbox" checked={!!settings.autoDispatch} onChange={e=>flip("autoDispatch",e.target.checked)}/>
      </label>
      <label className="setting-row">Pause new wallet top-ups (existing balances remain available)
        <input disabled={busy} type="checkbox" checked={!!settings.pauseTopUps} onChange={e=>flip("pauseTopUps",e.target.checked)}/>
      </label>
      {settings.programmes && <details><summary>Memberships, tiffin & rewards</summary>
        <p>Enquiries only. No automatic charges or payouts.</p>
        <form key={JSON.stringify(settings.programmes)} onSubmit={e=>{
          e.preventDefault();
          const form=new FormData(e.currentTarget);
          flip("programmes",settings.programmes.map(({name},i)=>({name,description:form.get("terms"+i),visible:form.has("visible"+i)})));
        }}>
          {settings.programmes.map((p,i)=><div className="setting-row" key={i}>
            <label><input type="checkbox" name={"visible"+i} defaultChecked={p.visible}/> {p.name}</label>
            <input aria-label={p.name+" details"} maxLength={160} placeholder="Price and terms" name={"terms"+i} defaultValue={p.description}/>
          </div>)}
          <button disabled={busy}>Save enquiry options</button>
        </form>
      </details>}
      <div className="setting-row">
        <div className="info">
          <b>Accepting orders <span className={`pill ${acceptingOrders ? "live" : "off"}`}>{acceptingOrders ? "Scheduled" : "Paused"}</span></b>
          <small>Orders open daily from 7:30 AM to 10 PM IST. Pause at any time without affecting active orders.</small>
        </div>
        <Switch label="Accepting orders" checked={acceptingOrders} disabled={busy} onChange={(value) => flip("acceptingOrders", value)} />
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
          label="Online payments"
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
  const [sending, setSending] = useState(false);
  const [visible, setVisible] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setErr("");
    try {
      const res = await axios.post(API + "/api/user/login", { email: email.trim(), password }, { timeout: 30000 });
      if (res.data.success && ["admin","kitchen"].includes(res.data.role)) {
        onLogin(res.data.token, res.data.role);
      } else if (res.data.success) {
        setErr("Use an admin or kitchen account");
      } else setErr(res.data.message);
    } catch {
      setErr("Could not sign in. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };
  return (
    <main className="staff-login">
      <section className="staff-welcome">
        <div className="staff-identity"><img src="/apna-brand-192.png" width="64" height="64" alt="" />Apna Baithak</div>
        <div className="staff-caption">
          <span>ELDECO CITY · LUCKNOW</span>
          <h1>From kitchen<br />to doorstep.</h1>
        </div>
      </section>
      <form onSubmit={submit} className="staff-form">
        <span>RESTAURANT ADMIN</span>
        <h2>Welcome back</h2>
        <p>Sign in to manage orders, menus and deliveries.</p>
        <label htmlFor="admin-email">Staff email</label>
        <input id="admin-email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" type="email" autoComplete="username" required />
        <label htmlFor="admin-password">Password</label>
        <div className="staff-password">
          <input id="admin-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" type={visible ? "text" : "password"} autoComplete="current-password" required />
          <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="submit" disabled={sending}>{sending ? "Signing in…" : "Sign in"} <Glyph path="M4 12h16 M13 5l7 7-7 7"/></button>
        <a href="https://apnabaithak.com/">Visit customer website</a>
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

const DeliveryZone = lazy(() => import("./DeliveryZone"));
const EMPTY_COUPON = { code: "", description: "", type: "flat", value: "", minItemPrice: 0, inclusive: true, repeatEvery: 0, repeatValue: 0, minOrder: 0, maxDiscount: "", firstOrderOnly: false };

function Coupons({ token }) {
  const [report,setReport]=useState(null);
  useEffect(()=>{api(token).get("/api/admin/rewards").then(({data})=>setReport(data)).catch(()=>setReport(null));},[token]);
  const [new20Report, setNew20Report] = useState(null);
  const [new20Error, setNew20Error] = useState(false);
  const refreshNew20 = async () => {
    try {
      const { data } = await api(token).get("/api/admin/campaign/new20", { timeout: 10000 });
      if (!data.success) throw new Error();
      setNew20Report(data.data);
      setNew20Error(false);
    } catch { setNew20Error(true); }
  };
  useEffect(() => { refreshNew20(); }, [token]);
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
      inclusive: Boolean(coupon.inclusive), repeatEvery: coupon.repeatEvery || 0, repeatValue: coupon.repeatValue || 0,
      value: coupon.value, minItemPrice: coupon.minItemPrice ?? 0, minOrder: coupon.minOrder ?? 0,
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
    setForm((f) => k === "type" ? { ...f, type: v, value: "", minItemPrice: 0, inclusive: true, repeatEvery: 0, repeatValue: 0, maxDiscount: "" } : { ...f, [k]: v });
  };
  const isGift = form.type === "gift";
  const badRange = isGift && form.value !== "" && (form.inclusive ? Number(form.minItemPrice) > Number(form.value) : Number(form.minItemPrice) >= Number(form.value));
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
      <Suspense fallback={<p>Loading delivery settings…</p>}><DeliveryZone client={api(token)} /></Suspense>
      <div className="card" aria-label="NEW20 campaign results">
        <h3>NEW20 · First-order offer</h3>
        {new20Report && <p role="status">{!new20Report.configured ? "Campaign not configured in this database" : new20Report.active ? "Campaign enabled" : "Campaign disabled or expired"}</p>}
        {new20Report && <p>{new20Report.orders} accepted orders · ₹{Number(new20Report.discount).toFixed(2)} discount given · ₹{Number(new20Report.foodSubtotal).toFixed(2)} food subtotal</p>}
        {new20Error && <p role="status">Campaign report unavailable. Existing figures may be old.</p>}
        {!new20Report && !new20Error && <p role="status">Loading campaign results…</p>}
        <button type="button" onClick={refreshNew20}>Refresh results</button>
      </div>
      {report && <div className="card"><h3>Settled deliveries · All time</h3>
        <p>Discounts ₹{report.discount.toFixed(2)} · Gift credit issued ₹{report.issued.toFixed(2)} · Wallet redeemed ₹{report.used.toFixed(2)}</p></div>}
      <div className="coupon-layout">
        <form ref={editor} onSubmit={save} className="card coupon-editor">
          <h3>{editing ? "Edit coupon" : "Create coupon"}</h3>
          <fieldset disabled={saving}>
            <label>Coupon code<input value={form.code} onChange={set("code")} placeholder="Enter a new code" required /></label>
            <label>Description<input value={form.description} onChange={set("description")} placeholder="First order offer" /></label>
            <label>Offer type<select value={form.type} onChange={set("type")}><option value="flat">Flat amount (₹)</option><option value="percent">Percentage</option><option value="gift">Free items + wallet</option></select></label>
            <div className="coupon-fields">
              {isGift && <label>Item from (₹)<input value={form.minItemPrice} onChange={set("minItemPrice")} type="number" min="0" step="0.01" placeholder="0" /></label>}
              <label>{isGift ? ("Gift budget (₹)") : form.type === "percent" ? "Discount (%)" : "Discount (₹)"}<input value={form.value} onChange={set("value")} type="number" min="0.01" step="0.01" placeholder={isGift ? "70" : undefined} max={form.type === "percent" ? 100 : undefined} required /></label>
              {!isGift && <label>Maximum discount (₹)<input value={form.maxDiscount} onChange={set("maxDiscount")} placeholder="No cap" type="number" min="0" step="0.01" /></label>}
            </div>
            <label>Minimum order (₹)<input value={form.minOrder} onChange={set("minOrder")} type="number" min="0" step="0.01" required /></label>
            {isGift && <>
              <label className="coupon-check"><input type="checkbox" checked={form.inclusive} onChange={set("inclusive")} /> Include the upper price</label>
              <div className="coupon-fields">
                <label>Every extra (₹)<input type="number" min="0" step="0.01" value={form.repeatEvery} onChange={set("repeatEvery")} /></label>
                <label>Raise limit by (₹)<input type="number" min="0" step="0.01" value={form.repeatValue} onChange={set("repeatValue")} /></label>
              </div>
              <small>Leave both at zero for a fixed limit.</small>
            </>}
            {isGift && <div className="coupon-example" role="status">
              {badRange ? "Item price must start below the upper limit." : <>
                <strong>Free items · ₹{form.minItemPrice || 0} {form.inclusive ? "to" : "to under"} ₹{form.value || 50}</strong>
                <p>{Number(form.minOrder) ? "Unlocks at ₹" + form.minOrder + " before discounts." : "Available with any paid item."} Choose multiple items within budget. Remaining credit goes to the wallet after delivery.</p>
              </>}
            </div>}
            <label className="coupon-check"><input type="checkbox" checked={form.firstOrderOnly} onChange={set("firstOrderOnly")} /> First order only</label>
            <div className="row"><button className="coupon-save" type="submit" disabled={badRange}>{saving ? "Saving…" : editing ? "Save changes" : "Create coupon"}</button>{editing && <button type="button" onClick={reset}>Cancel editing</button>}</div>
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
                <strong className="coupon-value">{c.type === "gift" ? `Free items · ₹${c.minItemPrice || 0} ${c.inclusive ? "to" : "to under"} ₹${c.value}` : c.type === "flat" ? `₹${c.value} off` : `${c.value}% off`}</strong>
                {c.repeatEvery > 0 && <p>+₹{c.repeatValue} per extra ₹{c.repeatEvery}</p>}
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
          {r.stars && <p>Restaurant {r.stars}/5 {r.riderStars ? " · Rider "+r.riderStars+"/5":""}</p>}
          <p>{r.details || "(no details)"}</p>
          {r.photo && <img loading="lazy" alt="Customer issue" style={{width:"min(100%,360px)"}} src={r.photo}/>}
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
      <h3 className="list-head">Dish reviews ({list.length})</h3>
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
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const options = { timeout: 15000, signal: controller.signal };
    const refresh = async () => {
      try {
        const [o, s] = await Promise.all([
          api(token).get("/api/order/list", options),
          api(token).get("/api/admin/stats", options),
        ]);
        if (!o.data.success || !s.data.success) throw new Error();
        setOrders(o.data.data || []);
        setStats(s.data.data);
        setLoaded(true);
        setError(false);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("apna-admin-new-orders", refresh);
    return () => { clearInterval(timer); window.removeEventListener("apna-admin-new-orders", refresh); controller.abort(); };
  }, [token]);

  if (!loaded) return <p className="desk-message" role="status">{error ? "Could not load the dashboard. Retrying automatically…" : "Loading dashboard…"}</p>;

  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
  const now = Date.now();
  const placedOn = orders.map(order => ({ order, date: Date.parse(order.date) }));
  const ordersOn = date => {
    const key = dayKey.format(date);
    return placedOn.filter(item => Number.isFinite(item.date) && dayKey.format(item.date) === key).map(item => item.order);
  };
  const todays = ordersOn(now);
  const onlineRevenue = Number(stats.onlineRevenue) || 0;
  const codRevenue = Number(stats.codRevenue) || 0;
  const totalRevenue = onlineRevenue + codRevenue;
  const rupees = n => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

  const statusCounts = FLOW.map((s) => ({ label: s, n: todays.filter((o) => o.status === s).length }));
  const maxStatus = Math.max(1, ...statusCounts.map((s) => s.n));

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now - (6 - i) * 86400000);
    return {
      label: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }),
      n: stats.dailyOrders?.[dayKey.format(d)] ?? ordersOn(d).length,
    };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.n));

  return (
    <div className="overview">
      {error && <p role="status" className="desk-message">Showing earlier data. Retrying automatically…</p>}
      <div className="ov-head">
        <div>
          <h2>Dashboard</h2>
          <p>Lucknow · Orders by date placed (IST)</p>
        </div>
        <span className="ov-date">{new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" })}</span>
      </div>

      {orders.length >= 200 && <p className="desk-message">The status chart covers the latest orders. Revenue, today’s count and the seven-day chart use all saved orders.</p>}
      <div className="ov-stats">
        <div className="ov-card revenue">
          <b>₹{rupees(totalRevenue)}</b>
          <small>Paid on today’s orders</small>
          <em>Online ₹{rupees(onlineRevenue)} · Cash ₹{rupees(codRevenue)}</em>
        </div>
        <div className="ov-card">
          <b>{stats.todayOrders ?? todays.length}</b>
          <small>Orders today</small>
        </div>
        <div className="ov-card">
          <b>{stats.pendingOrders ?? 0}</b>
          <small>Live / pending</small>
        </div>
        <div className="ov-card">
          <b>{stats.avgRating ? `${stats.avgRating}★` : "—"}</b>
          <small>Avg rating ({stats.reviewCount ?? 0})</small>
        </div>
      </div>

      <div className="ov-panels">
        <section className="ov-panel">
          <h3>Orders · Last 7 days</h3>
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
          <h3>Today's orders by status</h3>
          <div className="ov-status-list">
            {statusCounts.filter((s) => s.n > 0).map((s) => (
              <div className="ov-status-row" key={s.label}>
                <span>{s.label.toLowerCase().replaceAll("_", " ")}</span>
                <div className="ov-track"><i style={{ width: `${(s.n / maxStatus) * 100}%` }} /></div>
                <b>{s.n}</b>
              </div>
            ))}
            {statusCounts.every((s) => !s.n) && <p className="empty">No orders today.</p>}
          </div>
        </section>
      </div>

      <section className="ov-panel">
        <h3>Quick actions</h3>
        <div className="ov-actions">
          <button onClick={() => onTab("orders")}>Manage orders</button>
          <button onClick={() => onTab("foods")}>Edit menu</button>
          <button onClick={() => onTab("riders")}>Manage riders</button>
          <button onClick={() => onTab("coupons")}>Coupons</button>
          <button onClick={() => onTab("chat")}>AI helper</button>
        </div>
      </section>
    </div>
  );
}

function App() {
  const [token, setToken] = useState(localStorage.getItem("ab_admin_token") || "");
  const [report,setReport]=useState(null);
  const [tab, setTab] = useState("orders");
  const [chatCustomer, setChatCustomer] = useState("");
  const [theme, setTheme] = useState(localStorage.getItem("ab_admin_theme") || "light");

  useEffect(() => {
    document.body.dataset.theme = theme;
    localStorage.setItem("ab_admin_theme", theme);
  }, [theme]);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector(".admin-header [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab, token]);

  const login = (tok,role) => {
    localStorage.setItem("ab_staff_role",role);
    setToken(tok);
    localStorage.setItem("ab_admin_token", tok);
  };
  const logout = () => {
    setToken("");
    localStorage.removeItem("ab_admin_token");
  };
  if (!token) return <Login onLogin={login} />;
  if(localStorage.getItem("ab_staff_role")==="kitchen")return <Kitchen client={api(token)} logout={logout}/>;
  return (
    <div className="admin">
      <ToastContainer theme={theme} position="top-right" />
      <header className="admin-header">
        <div className="admin-header-top">
          <div className="admin-brand"><img src="/apna-brand-192.png" width="40" height="40" alt="" /><strong>Apna Baithak</strong><span>Admin</span></div>
          <div className="admin-header-actions">
            <OrderAlerts key={token} token={token} api={api} onOrders={id => {setReport(id ? {id} : null); setTab("orders")}} />
            <button type="button" className="theme-btn" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
            <button type="button" onClick={logout}>Log out</button>
          </div>
        </div>
        <nav aria-label="Admin sections">
          {sections.map(([section, title, path]) => (
            <button key={section} type="button" aria-current={tab === section ? "page" : undefined} onClick={() => setTab(section)}>
              <Glyph path={path} />{title}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {tab === "overview" && <Overview token={token} onTab={setTab} />}
        {tab === "operations" && <Operations client={api(token)} />}
        {tab === "orders" && <DispatchDesk report={report} clearReport={()=>setReport(null)} token={token} api={api} RiderSignal={RiderSignal} />}
        {tab === "kitchen" && <Kitchen client={api(token)} />}
        {tab === "requests" && <Requests token={token} />}
        {tab === "foods" && <Foods token={token} apiBase={API} />}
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
