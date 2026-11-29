import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./App.css";
import "./overview.css";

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
        <h1>Apna Baithak <span>Admin</span></h1>
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin email" type="email" required />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" required />
        {err && <p className="err">{err}</p>}
        <button type="submit">Login</button>
      </form>
    </main>
  );
}

function Orders({ token }) {
  const [orders, setOrders] = useState([]);
  const [riders, setRiders] = useState([]);
  const [filter, setFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [stats, setStats] = useState({});
  const [query, setQuery] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [savingOrder, setSavingOrder] = useState(null);

  const load = async (signal) => {
    const client = api(token);
    try {
      const [o, r, s] = await Promise.all([
        client.get("/api/order/list", { signal, timeout: 10000 }),
        client.get("/api/rider/list", { signal, timeout: 10000 }),
        client.get("/api/admin/stats", { signal, timeout: 10000 }),
      ]);
      if (!o.data.success || !r.data.success) throw new Error("Dispatch unavailable");
      setOrders(o.data.data);
      setRiders(r.data.data);
      if (s.data.success) setStats(s.data.data);
      setLoadError(false);
    } catch (error) {
      if (!axios.isCancel(error)) setLoadError(true);
    }
  };
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    const timer = setInterval(() => load(controller.signal), 15000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [token]);

  const setStatus = async (orderId, status, riderId) => {
    if (savingOrder) return;
    setSavingOrder(orderId);
    try {
      const res = await api(token).post("/api/order/status", { orderId, status, riderId }, { timeout: 10000 });
      if (!res.data.success) throw new Error(res.data.message || "Could not update order");
      await load();
    } catch (error) {
      toast.error(error.message || "Could not update order");
    } finally {
      setSavingOrder(null);
    }
  };
  const activeOrders = orders.filter((o) => ["PAID", "COD"].includes(o.paymentStatus) && !["DELIVERED", "CANCELLED"].includes(o.status));
  const normalizedQuery = query.trim().toLowerCase();
  const shown = orders.filter((o) => (filter === "all" || o.status === filter) &&
    (paymentFilter === "all" || o.paymentStatus === paymentFilter) &&
    [o._id, o.customerName, o.phone].some((value) => String(value || "").toLowerCase().includes(normalizedQuery)));
  const ridersById = new Map(riders.map((rider) => [rider._id, rider]));
  const copyOrderId = async (orderId) => {
    try {
      await navigator.clipboard.writeText(orderId);
      toast.success("Order ID copied");
    } catch { toast.error("Could not copy order ID. You can find it in the CSV export."); }
  };
  const exportCsv = () => {
    const rows = [
      ["Order ID", "Date", "Customer", "Phone", "Amount", "Payment", "Status", "Items"],
      ...shown.map((o) => [
        o._id,
        new Date(o.date).toLocaleString("en-IN"),
        o.customerName || "",
        o.phone || "",
        o.amount,
        `${o.paymentMethod || ""} / ${o.paymentStatus || ""}`,
        o.status,
        (o.items || []).map((i) => `${i.name} x${i.qty}`).join("; ")
      ])
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `apna-baithak-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(href);
    toast.success(`${shown.length} orders exported`);
  };
  return (
    <div>
      <div className="stats">
        <div className="stat"><b>{stats.todayOrders ?? 0}</b><span>Today Orders</span></div>
        <div className="stat"><b>{stats.pendingOrders ?? 0}</b><span>Live / Pending</span></div>
        <div className="stat"><b>{stats.foods ?? 0}</b><span>Dishes</span></div>
        <div className="stat"><b>{stats.soldOut ?? 0}</b><span>Sold Out</span></div>
        <div className="stat"><b>{stats.customers ?? 0}</b><span>Customers</span></div>
        <div className="stat"><b>{stats.riders ?? 0}</b><span>Riders</span></div>
        <div className="stat"><b>{stats.avgRating ? `${stats.avgRating} ★` : "—"}</b><span>Avg Rating ({stats.reviewCount ?? 0})</span></div>
      </div>
      <section className="dispatch-panel" aria-label="Dispatch overview">
        <div>
          <h2>Dispatch desk</h2>
          <p>{activeOrders.filter((o) => o.status === "READY" && !o.riderId).length} ready to assign · {activeOrders.filter((o) => o.status === "OUT_FOR_DELIVERY").length} on the road · {riders.filter((r) => r.profile?.onDuty).length} riders on duty</p>
        </div>
        <input aria-label="Search orders" placeholder="Order ID, customer or phone" value={query} onChange={(event) => setQuery(event.target.value)} />
      </section>
      {loadError && <p role="status">Dispatch refresh failed. Showing the latest available data.</p>}
      <div className="filters">
        {["all", ...FLOW].map((s) => (
          <button key={s} className={filter === s ? "active" : ""} onClick={() => setFilter(s)}>{s}</button>
        ))}
        <select aria-label="Filter by payment status" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}>
          <option value="all">All payment statuses</option>
          <option value="PAID">Paid online</option>
          <option value="COD">Cash on delivery</option>
          <option value="PENDING">Payment pending</option>
          <option value="FAILED">Payment failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
        <button className="export-btn" onClick={exportCsv} disabled={!shown.length} title="Download filtered orders as CSV">
          ⬇️ Export CSV
        </button>
      </div>
      {shown.map((o) => {
        const rider = ridersById.get(o.riderId);
        const closed = ["DELIVERED", "CANCELLED"].includes(o.status);
        const readyToFulfil = ["PAID", "COD"].includes(o.paymentStatus);
        return (
        <div key={o._id} className="card order-card">
          <div className="order-head">
            <b>₹{o.amount}</b>
            <span className="badge">{o.status}</span>
            <span className={`badge ${o.paymentStatus === "PAID" ? "green" : o.paymentStatus === "COD" ? "brown" : "red"}`}>
              {o.paymentMethod?.toUpperCase()} • {o.paymentStatus}
              {o.cashCollected ? " • 💰 collected" : ""}
            </span>
            <span>{o.mode}</span>
            <button type="button" className="dispatch-copy-id" onClick={() => copyOrderId(o._id)} title="Copy full order ID" aria-label={`Copy order ID ending in ${o._id.slice(-6)}`}>#{o._id.slice(-6).toUpperCase()}</button>
          </div>
          <p>{o.customerName} • {o.phone}</p>
          <ul>{(o.items || []).map((it, i) => (
            <li key={i}>{it.name} ({it.size}) × {it.qty} — ₹{it.price * it.qty}</li>
          ))}</ul>
          {!closed && rider && <RiderSignal rider={rider} />}
          <div className="row">
            <select
              aria-label="Order status"
              disabled={closed || Boolean(savingOrder)}
              value={o.status}
              onChange={(e) => setStatus(o._id, e.target.value, o.riderId || undefined)}
            >
              {FLOW.map((s) => <option key={s} value={s} disabled={!readyToFulfil && s !== o.status && s !== "CANCELLED"}>{s}</option>)}
            </select>
            <select
              aria-label="Assigned rider"
              disabled={closed || !readyToFulfil || o.mode === "takeaway" || Boolean(savingOrder)}
              value={o.riderId || ""}
              onChange={(e) => setStatus(o._id, o.status, e.target.value || undefined)}
            >
              <option value="" disabled>Select rider</option>
              {riders.map((r) => <option key={r._id} value={r._id}>{r.name} · {r.profile?.onDuty ? "On duty" : "Off duty"}</option>)}
            </select>
          </div>
        </div>
        );
      })}
      {shown.length === 0 && <p className="empty">No orders in this filter.</p>}
    </div>
  );
}

const FOOD_CATEGORIES = [
  "Chai & Coffee", "Breakfast", "Maggi", "Sandwich", "Burger", "Pizza",
  "Chinese", "Snacks", "Paratha & Roti", "Dal & Sabzi", "Raita", "Dessert",
  "Thali", "Combo"
];

function Foods({ token, imgBase }) {
  const foodImg = (image) => {
    if (!image) return "";
    if (/^https?:\/\//.test(image)) return image;
    return imgBase + "/images/" + image;
  };
  const [foods, setFoods] = useState([]);
  const [form, setForm] = useState({ name: "", description: "", price: "", halfPrice: "", fullPrice: "", category: "Snacks", isPizza: false, bestSeller: false });
  const [file, setFile] = useState(null);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(null);
  const [query, setQuery] = useState("");

  const load = async () => {
    const res = await axios.get(API + "/api/food/list");
    if (res.data.success) setFoods(res.data.data);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy("save");
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append("image", file);
    try {
      if (editing) {
        fd.append("id", editing);
        await api(token).post("/api/food/update", fd);
      } else {
        if (!file) { toast.error("Photo required for new dish"); return; }
        await api(token).post("/api/food/add", fd);
      }
      setForm({ name: "", description: "", price: "", halfPrice: "", fullPrice: "", category: "Snacks", isPizza: false, bestSeller: false });
      setFile(null);
      setEditing(null);
      load();
    } finally { setBusy(null); }
  };

  const startEdit = (f) => {
    setEditing(f._id);
    setForm({
      name: f.name, description: f.description, price: f.price,
      halfPrice: f.halfPrice ?? "", fullPrice: f.fullPrice ?? "",
      category: f.category, isPizza: !!f.isPizza, bestSeller: !!f.bestSeller,
    });
    window.scrollTo(0, 0);
  };

  const toggleAvail = async (f) => {
    setBusy(f._id);
    try {
      await api(token).post("/api/food/update", { id: f._id, available: !f.available });
      load();
    } finally { setBusy(null); }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this dish?")) return;
    setBusy(id);
    try {
      await api(token).post("/api/food/remove", { id });
      load();
    } finally { setBusy(null); }
  };

  const set = (k) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
  };

  const resetForm = () => {
    setEditing(null);
    setFile(null);
    setForm({ name: "", description: "", price: "", halfPrice: "", fullPrice: "", category: "Snacks", isPizza: false, bestSeller: false });
  };

  return (
    <div>
      <form onSubmit={submit} className="card">
        <h3>{editing ? "✏️ Edit dish" : "🍽️ Add new dish"}</h3>
        <div className="grid">
          <div className="field">
            <label className="field-label">Dish name</label>
            <input value={form.name} onChange={set("name")} placeholder="e.g. Paneer Butter Masala" required />
          </div>
          <div className="field">
            <label className="field-label">Category</label>
            <select value={form.category} onChange={set("category")} required>
              {FOOD_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Price ₹ (Half / Small)</label>
            <input value={form.price} onChange={set("price")} placeholder="e.g. 120" type="number" required />
          </div>
          <div className="field">
            <label className="field-label">Half ₹ / Small ₹ (optional)</label>
            <input value={form.halfPrice} onChange={set("halfPrice")} placeholder="e.g. 70" type="number" />
          </div>
          <div className="field">
            <label className="field-label">Full ₹ / Regular ₹ (optional)</label>
            <input value={form.fullPrice} onChange={set("fullPrice")} placeholder="e.g. 130" type="number" />
          </div>
          <div className="field">
            <label className="field-label">Photo (required for new dish)</label>
            <input className="file-input" type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} />
          </div>
        </div>
        <div className="field">
          <label className="field-label">Description</label>
          <input value={form.description} onChange={set("description")} placeholder="Short description shown on menu" />
        </div>
        <div className="check-row">
          <label><input type="checkbox" checked={form.isPizza} onChange={set("isPizza")} /> 🍕 Pizza (Small/Regular size labels)</label>
          <label><input type="checkbox" checked={form.bestSeller} onChange={set("bestSeller")} /> ⭐ Bestseller</label>
        </div>
        <div className="row">
          <button type="submit" disabled={busy === "save"}>{busy === "save" ? "Saving…" : editing ? "💾 Save changes" : "➕ Add dish"}</button>
          {editing && <button type="button" className="ghost" onClick={resetForm}>Cancel</button>}
        </div>
      </form>

      <div className="food-toolbar">
        <h3 className="list-head">All dishes ({foods.length})</h3>
        <input
          className="food-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="🔍 Search dishes or categories…"
          aria-label="Search dishes"
        />
      </div>
      <div className="food-list">
        {foods.filter((f) => `${f.name} ${f.category || ""}`.toLowerCase().includes(query.trim().toLowerCase())).map((f) => (
          <div key={f._id} className={`food-item-card ${!f.available ? "soldout" : ""}`}>
            <div className="food-item-img">
              <img src={foodImg(f.image)} alt={f.name} />
              {!f.available && <span className="soldout-tag">SOLD OUT</span>}
              {f.bestSeller && <span className="best-tag">⭐ Bestseller</span>}
            </div>
            <div className="food-item-body">
              <div className="food-item-title">
                <b>{f.name}</b>
                <span className="cat-chip">{f.category}</span>
              </div>
              <p className="food-item-desc">{f.description}</p>
              <p className="food-item-price">
                ₹{f.price}
                {f.halfPrice != null && <span className="price-sub"> • Half ₹{f.halfPrice} / Full ₹{f.fullPrice}</span>}
              </p>
              <div className="food-item-actions">
                <Switch checked={f.available} disabled={busy === f._id} onChange={() => toggleAvail(f)} />
                <button onClick={() => startEdit(f)} disabled={busy === f._id}>✏️ Edit</button>
                <button className="danger" onClick={() => remove(f._id)} disabled={busy === f._id}>🗑️ Delete</button>
              </div>
            </div>
          </div>
        ))}
        {foods.length === 0 && <p className="empty">No dishes yet. Add your first dish above.</p>}
      </div>
    </div>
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

function Customers({ token }) {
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
          <button onClick={() => toggle(c._id, c.active)}>{c.active ? "Disable" : "Enable"}</button>
        </div>
      ))}
      {list.length === 0 && <p className="empty">No customers yet.</p>}
    </div>
  );
}

function Coupons({ token }) {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ code: "", description: "", type: "flat", value: "", minOrder: 0, maxDiscount: "", firstOrderOnly: false });
  const load = async () => {
    const res = await api(token).get("/api/coupon/admin/all");
    if (res.data.success) setList(res.data.data);
  };
  useEffect(() => { load(); }, []);
  const save = async (e) => {
    e.preventDefault();
    const res = await api(token).post("/api/coupon/admin/save", form);
    if (res.data.success) {
      setForm({ code: "", description: "", type: "flat", value: "", minOrder: 0, maxDiscount: "", firstOrderOnly: false });
      load();
    } else toast.error(res.data.message || "Could not save coupon");
  };
  const toggle = async (id, active) => {
    await api(token).post("/api/coupon/admin/toggle", { id, active: !active });
    load();
  };
  const set = (k) => (e) => {
    const v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [k]: v }));
  };
  return (
    <div>
      <form onSubmit={save} className="card">
        <h3>New coupon</h3>
        <div className="grid">
          <input value={form.code} onChange={set("code")} placeholder="CODE (e.g. DIWALI100)" required />
          <input value={form.value} onChange={set("value")} placeholder="Value (Rs or %)" type="number" required />
          <input value={form.minOrder} onChange={set("minOrder")} placeholder="Min order Rs" type="number" />
          <input value={form.maxDiscount} onChange={set("maxDiscount")} placeholder="Max discount Rs (for %)" type="number" />
        </div>
        <input value={form.description} onChange={set("description")} placeholder="Description" />
        <label><input type="checkbox" checked={form.type === "percent"} onChange={(e) => setForm((f) => ({ ...f, type: e.target.checked ? "percent" : "flat" }))} /> Percent (else flat Rs)</label>
        <label><input type="checkbox" checked={form.firstOrderOnly} onChange={set("firstOrderOnly")} /> First order only</label>
        <div className="row"><button type="submit">Save coupon</button></div>
      </form>
      {list.map((c) => (
        <div key={c._id} className="card food-row">
          <div>
            <b>{c.code}</b> • {c.type === "flat" ? `Rs.${c.value} off` : `${c.value}% off`} • min Rs.{c.minOrder}
            {c.firstOrderOnly ? " • first order" : ""} {c.active ? "" : "• OFF"}
            <br /><small>{c.description}</small>
          </div>
          <button onClick={() => toggle(c._id, c.active)}>{c.active ? "Disable" : "Enable"}</button>
        </div>
      ))}
    </div>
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
      <header>
        <b>Apna Baithak Admin</b>
        <nav>
          {["overview", "orders", "requests", "foods", "riders", "customers", "coupons", "settings", "feedback", "reviews", "chat"].map((t) => (
            <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
              {t === "chat" ? "🤖 chat" : t === "settings" ? "⚙️ settings" : t === "reviews" ? "⭐ reviews" : t === "overview" ? "📊 overview" : t}
            </button>
          ))}
          <button className="theme-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? "☀️" : "🌙"}
          </button>
          <button className="ghost" onClick={logout}>Logout</button>
        </nav>
      </header>
      <main>
        {tab === "overview" && <Overview token={token} onTab={setTab} />}
        {tab === "orders" && <Orders token={token} />}
        {tab === "requests" && <Requests token={token} />}
        {tab === "foods" && <Foods token={token} imgBase={API} />}
        {tab === "riders" && <Riders token={token} />}
        {tab === "customers" && <Customers token={token} />}
        {tab === "coupons" && <Coupons token={token} />}
        {tab === "settings" && <Settings token={token} />}
        {tab === "feedback" && <Feedback token={token} />}
        {tab === "reviews" && <Reviews token={token} />}
        {tab === "chat" && <Chat token={token} />}
      </main>
    </div>
  );
}

export default App;
