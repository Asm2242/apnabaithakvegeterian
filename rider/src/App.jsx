import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { MapContainer, TileLayer, Marker, Popup, Polyline } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { QRCodeSVG } from "qrcode.react";
import { getPos, watchPos } from "./lib/location";
import { voyagerUrl, cartoAttribution, CARTO_SUBDOMAINS, getRoadRoute } from "./lib/mapTiles";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";

// Apna Baithak shop — every delivery route starts here
const SHOP_LAT = 26.9381402;
const SHOP_LNG = 80.9129123;

const shopIcon = L.divIcon({
  className: "rm-shop",
  html: "<div>🍽️</div>",
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

const homeIcon = L.divIcon({
  className: "rm-home",
  html: "<div>🏠</div>",
  iconSize: [34, 34],
  iconAnchor: [17, 30],
});

const youIcon = L.divIcon({
  className: "rm-you",
  html: "<div>🔵</div>",
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

// km between two pins (for "X km left")
const kmBetween = (a, b) => {
  const R = 6371;
  const dLa = ((b[0] - a[0]) * Math.PI) / 180;
  const dLo = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLa / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) *
      Math.cos((b[0] * Math.PI) / 180) *
      Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
};

// mini map per order: road-following route shop -> customer pin + YOU live marker
const OrderMap = ({ order, livePos }) => {
  const shop = [SHOP_LAT, SHOP_LNG];
  const cust =
    order.lat != null && order.lng != null ? [order.lat, order.lng] : null;
  const from = livePos || shop;

  // real road route (with turns) instead of a straight line
  const [route, setRoute] = useState(null); // { coords, distance, duration }
  const lastReq = useRef("");

  useEffect(() => {
    if (!cust) return;
    const key =
      cust[0].toFixed(3) + "," + cust[1].toFixed(3) + "|" +
      from[0].toFixed(3) + "," + from[1].toFixed(3);
    if (lastReq.current === key) return;
    lastReq.current = key;
    let dead = false;
    getRoadRoute(from, cust)
      .then((r) => { if (!dead) setRoute(r); })
      .catch(() => { if (!dead) setRoute(null); });
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cust?.[0], cust?.[1], from?.[0], from?.[1]]);

  const linePath = route?.coords?.length ? route.coords : cust ? [from, cust] : null;

  return (
    <div className="rider-minimap">
      <MapContainer center={cust || shop} zoom={14} scrollWheelZoom={false}>
        <TileLayer
          attribution={cartoAttribution}
          url={voyagerUrl()}
          subdomains={CARTO_SUBDOMAINS}
        />
        <Marker position={shop} icon={shopIcon}>
          <Popup>Apna Baithak (pickup)</Popup>
        </Marker>
        {cust && (
          <>
            <Marker position={cust} icon={homeIcon}>
              <Popup>Customer drop 📍 — EXACT pin</Popup>
            </Marker>
            {linePath && (
              <>
                <Polyline positions={linePath} pathOptions={{ color: "#ffffff", weight: 9, opacity: 0.9 }} />
                <Polyline positions={linePath} pathOptions={{ color: "#1A73E8", weight: 4, opacity: 0.95 }} />
              </>
            )}
          </>
        )}
        {livePos && (
          <Marker position={livePos} icon={youIcon}>
            <Popup>You are here 🔵</Popup>
          </Marker>
        )}
      </MapContainer>
      {!cust && (
        <div className="no-pin-banner">
          Customer didn't drop a pin — call customer for exact address
        </div>
      )}
      {route && (
        <div className="route-eta">
          🛵 {(route.distance / 1000).toFixed(1)} km • ~{Math.max(1, Math.round(route.duration / 60))} min
        </div>
      )}
      {cust ? (
        <p className="dist-line">
          📍 Customer pin{livePos ? (route
            ? ` — ${(route.distance / 1000).toFixed(1)} km by road, ~${Math.max(1, Math.round(route.duration / 60))} min`
            : ` — ${kmBetween(livePos, cust).toFixed(1)} km straight line`) : " locked"}
        </p>
      ) : (
        <p className="no-pin">The customer did not drop a pin — go by the address.</p>
      )}
    </div>
  );
};

const destOf = (o) => {
  // customer dropped pin first (exact), else address text
  if (o.lat != null && o.lng != null) return `${o.lat},${o.lng}`;
  const a = typeof o.address === "string" ? o.address : o.address?.street || "";
  return `${a} ${o.address?.city || "Lucknow"} ${o.address?.zipcode || ""}`.trim();
};

// Apna Baithak Rider — separate delivery partner app
const App = () => {
  const [token, setToken] = useState(localStorage.getItem("ab_rider_token") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orders, setOrders] = useState([]);
  const [onDuty, setOnDuty] = useState(localStorage.getItem("ab_duty") === "1");
  const [gps, setGps] = useState(null); // { lat, lng, accuracy, at }
  const [qrOrder, setQrOrder] = useState(null); // order for QR modal
  const [qrUrl, setQrUrl] = useState("");
  const [qrBusy, setQrBusy] = useState(false);
  const [dutyBusy, setDutyBusy] = useState(false);
  const [queueState, setQueueState] = useState("loading");
  const lastSent = useRef(0);

  const auth = { headers: { token } };

  useEffect(() => {
    if (!token || !onDuty) return;
    let active = true;
    let clearWatch;
    let sending = false;
    const controller = new AbortController();
    lastSent.current = 0;
    setGps(null);

    const shareFix = async ({ lat, lng, accuracy }) => {
      if (!active || sending || accuracy > 500 || Date.now() - lastSent.current < 10000) return;
      sending = true;
      try {
        const res = await axios.post(API + "/api/rider/location", { lat, lng, accuracy: Math.round(accuracy) }, {
          headers: { token }, signal: controller.signal, timeout: 8000,
        });
        if (!res.data.success) throw new Error("GPS update failed");
        if (active) {
          lastSent.current = Date.now();
          setGps({ lat, lng, accuracy: Math.round(accuracy), at: lastSent.current });
        }
      } catch {
        if (active) setGps((previous) => ({ ...previous, error: "GPS update failed. Retrying…" }));
      } finally {
        sending = false;
      }
    };

    watchPos(shareFix, () => {
      if (active) setGps((previous) => ({ ...previous, error: "Waiting for a GPS fix. Check location permissions." }));
    }).then((clear) => {
      if (active) clearWatch = clear;
      else return clear();
    }).catch(() => {
      if (active) setGps({ error: "Location is unavailable. Check location permissions." });
    });

    const heartbeat = setInterval(async () => {
      if (sending || Date.now() - lastSent.current < 25000) return;
      try {
        await shareFix(await getPos(8000));
      } catch {
        if (active) setGps((previous) => ({ ...previous, error: "Waiting for a fresh GPS fix." }));
      }
    }, 30000);

    return () => {
      active = false;
      clearInterval(heartbeat);
      controller.abort();
      if (clearWatch) Promise.resolve(clearWatch()).catch(() => {});
    };
  }, [token, onDuty]);

  const load = async (signal) => {
    try {
      const res = await axios.get(API + "/api/rider/myorders", {
        headers: { token }, signal, timeout: 8000,
      });
      if (!res.data.success) throw new Error("Could not load orders");
      setOrders(res.data.data);
      setQueueState("ready");
    } catch (error) {
      if (!axios.isCancel(error)) setQueueState("error");
    }
  };

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    load(controller.signal);
    const timer = setInterval(() => load(controller.signal), 12000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [token]);

  const login = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(API + "/api/rider/login", { email, password });
      if (res.data.success) {
        setToken(res.data.token);
        localStorage.setItem("ab_rider_token", res.data.token);
        toast.success("Welcome, " + res.data.name);
      } else toast.error(res.data.message);
    } catch {
      toast.error("Login failed");
    }
  };

  const logout = async () => {
    if (onDuty && !await updateDuty(false)) return;
    setToken("");
    localStorage.removeItem("ab_rider_token");
    localStorage.removeItem("ab_duty");
    setOrders([]);
    setQueueState("loading");
  };

  const setStatus = async (orderId, status) => {
    try {
      const res = await axios.post(
        API + "/api/rider/status",
        { orderId, status },
        auth
      );
      if (res.data.success) {
        toast.success(status === "DELIVERED" ? "Delivered!" : "Picked up. Delivery started.");
        load();
      } else toast.error(res.data.message);
    } catch {
      toast.error("Update failed");
    }
  };

  const markDelivered = (orderId) => setStatus(orderId, "DELIVERED");
  const markPickedUp = (orderId) => setStatus(orderId, "OUT_FOR_DELIVERY");

  const collectMoney = async (orderId) => {
    if (!window.confirm("Cash received? Please confirm.")) return;
    try {
      const res = await axios.post(API + "/api/rider/collect", { orderId }, auth);
      if (res.data.success) {
              <p className="cash-done">💰 Cash collected ✓</p>
        load();
      } else toast.error(res.data.message);
    } catch {
      toast.error("Failed");
    }
  };

  // Razorpay payment link QR (doorstep online payment)
  const openQr = async (o) => {
    setQrOrder(o);
    setQrUrl("");
    setQrBusy(true);
    try {
      const res = await axios.post(API + "/api/rider/paylink", { orderId: o._id }, auth);
      if (res.data.success && !res.data.paid) {
        setQrUrl(res.data.short_url);
      } else if (res.data.paid) {
        toast.success("Already paid ✓");
        setQrOrder(null);
        load();
      } else toast.error(res.data.message);
    } catch {
      toast.error("Link fail");
    }
    setQrBusy(false);
  };

  const checkPaid = async () => {
    if (!qrOrder) return;
    setQrBusy(true);
    try {
      const res = await axios.post(API + "/api/rider/paycheck", { orderId: qrOrder._id }, auth);
      if (res.data.paid) {
        toast.success("Payment received ✓");
        setQrOrder(null);
        setQrUrl("");
        load();
      } else toast.info(res.data.message || "Not paid yet");
    } catch {
      toast.error("Check fail");
    }
    setQrBusy(false);
  };

  const updateDuty = async (next) => {
    if (dutyBusy) return false;
    setDutyBusy(true);
    try {
      const res = await axios.post(API + "/api/rider/location", { onDuty: next }, { ...auth, timeout: 8000 });
      if (!res.data.success) throw new Error("Could not update duty");
      setOnDuty(next);
      if (next) localStorage.setItem("ab_duty", "1");
      else {
        localStorage.removeItem("ab_duty");
        setGps(null);
      }
      return true;
    } catch {
      toast.error("Could not update duty. Try again.");
      return false;
    } finally {
      setDutyBusy(false);
    }
  };

  if (!token) {
    return (
      <main className="rider-wrap">
        <ToastContainer />
        <form onSubmit={login} className="rider-card">
          <h1>Apna Baithak <span>Rider</span></h1>
          <p>Delivery partner login</p>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Rider email" type="email" required />
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" required />
          <button type="submit">Login</button>
          <small>Account admin banayega (Admin panel â†’ Riders)</small>
        </form>
      </main>
    );
  }

  const active = orders.filter((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED");
  const done = orders.filter((o) => o.status === "DELIVERED");

  return (
    <div className="rider-app">
      <ToastContainer />
      <header>
        <div className="rider-title">
          <b>Apna Baithak Rider</b>
          <p className="gps-line">
            {onDuty ? gps?.error || (gps?.at ? `GPS shared · ±${gps.accuracy} m` : "Waiting for GPS…") : "Off duty · Location sharing paused"}
          </p>
        </div>
        <div>
          <button className={onDuty ? "duty on" : "duty"} onClick={() => updateDuty(!onDuty)} disabled={dutyBusy}>
            {onDuty ? "On Duty ✓" : "Off Duty"}
          </button>
          <button onClick={logout} className="ghost" disabled={dutyBusy}>Logout</button>
        </div>
      </header>
      <main>
        <section className="rider-queue-heading">
          <div><h2>Delivery queue</h2><p>{active.length} active · {done.length} recent deliveries</p></div>
          <button type="button" onClick={() => load()}>Refresh</button>
        </section>
        {queueState === "error" && <p role="status">Could not refresh assignments. Retrying…</p>}
        {queueState === "loading" && <p role="status">Loading assignments…</p>}
        {active.map((o) => (
          <div key={o._id} className="rider-card">
            <strong className="rider-order-stage">{o.status.replaceAll("_", " ")}</strong>
            <b>₹{o.amount}</b> • {o.paymentMethod === "cod" ? "COLLECT CASH" : o.paymentStatus} • {o.mode}
            <p>{o.customerName} • {o.phone}</p>
            {o.phone && (
              <a
                className="nav-btn call-btn"
                href={`tel:+91${String(o.phone).replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "")}`}
              >
                📞 Call customer
              </a>
            )}
            <p>{typeof o.address === "string" ? o.address : o.address?.street}, {o.address?.city} {o.address?.zipcode}</p>
            {o.landmark && <p>Landmark: {o.landmark}</p>}
            <OrderMap order={o} livePos={onDuty && gps?.lat != null ? [gps.lat, gps.lng] : null} />
            <ul>{(o.items || []).map((it, i) => (
              <li key={i}>{it.name} ({it.size}) Ã— {it.qty}</li>
            ))}</ul>
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${onDuty && gps?.lat != null ? `${gps.lat},${gps.lng}` : `${SHOP_LAT},${SHOP_LNG}`}&destination=${encodeURIComponent(destOf(o))}&travelmode=driving`}
              target="_blank"
              rel="noreferrer"
              className="nav-btn"
            >
              🗺️ Choose Route & Navigate
            </a>
            {o.status === "READY" ? (
              <button onClick={() => markPickedUp(o._id)} className="deliver-btn pickup">
                🛵 Picked Up — Start Delivery
              </button>
            ) : o.status === "OUT_FOR_DELIVERY" && (
              <button onClick={() => markDelivered(o._id)} className="deliver-btn">
                ✅ Mark Delivered
              </button>
            )}
            {o.paymentMethod === "cod" && !o.cashCollected ? (
              <button onClick={() => collectMoney(o._id)} className="deliver-btn cash">
                💰 Money Collected (₹{o.amount} cash)
              </button>
            ) : o.paymentMethod === "cod" ? (
              <p className="cash-done">💰 Cash collected ✓</p>
            ) : null}
            {(o.paymentMethod !== "cod" && o.paymentStatus !== "PAID") || (o.paymentMethod === "cod" && !o.cashCollected) ? (
              <button onClick={() => openQr(o)} className="deliver-btn qr">
                📍± Razorpay QR (₹{o.amount})
              </button>
            ) : null}
          </div>
        ))}
        {queueState === "ready" && active.length === 0 && <p>No active deliveries assigned.</p>}
        <h2>Delivered ({done.length})</h2>
        {done.slice(0, 20).map((o) => (
          <div key={o._id} className="rider-card done">
            <b>₹{o.amount}</b> • {o.customerName} • {new Date(o.date).toLocaleString("en-IN")}
          </div>
        ))}
      </main>
      {qrOrder && (
        <div className="qr-modal" onClick={() => { setQrOrder(null); setQrUrl(""); }}>
          <div className="qr-box" onClick={(e) => e.stopPropagation()}>
            <h3>Scan & Pay ₹{qrOrder.amount}</h3>
            {qrBusy && !qrUrl ? (
              <p>Creating Razorpay link…</p>
            ) : qrUrl ? (
              <>
                <QRCodeSVG value={qrUrl} size={230} />
                <p>Apna Baithak • Razorpay secure</p>
                <p className="qr-note">Customer scans â†’ pay via UPI/card</p>
                <button onClick={checkPaid} disabled={qrBusy} className="check-btn">
                  {qrBusy ? "Checking…" : "✓ Check payment"}
                </button>
              </>
            ) : null}
            <br />
            <button onClick={() => { setQrOrder(null); setQrUrl(""); }}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;

