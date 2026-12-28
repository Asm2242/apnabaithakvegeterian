import {connect,listen,patchRows} from "./live.mjs";
import {useAlert} from "./useAlert";
import {enableDevicePush,disableDevicePush,currentDevicePush} from "./devicePush";
import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast, ToastContainer } from "react-toastify";
import { QRCodeSVG } from "qrcode.react";
import "react-toastify/dist/ReactToastify.css";
import DeliveryCard, { formatAmount, hasCashDue, isOpen } from "./DeliveryCard";
import { getPos, watchPos } from "./lib/location";
import Icon from "./Icon";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000";
const syncClock = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const deliveryPriority = { OUT_FOR_DELIVERY: 0, READY: 1 };
const queueViews = [
  { id: "active", label: "Active", empty: "No active assignments" },
  { id: "pickup", label: "Pickup", empty: "No pickups waiting" },
  { id: "dropoff", label: "En route", empty: "No orders out for delivery" },
  { id: "cash", label: "Cash due", empty: "No cash payments due" },
  { id: "history", label: "History", empty: "No completed or cancelled orders" },
];

const apiError = (error, fallback) => error.response?.data?.message || (axios.isAxiosError(error) ? fallback : error.message) || fallback;

function PaymentDialog({ order, url, busy, error, onRetry, onCheck, onClose }) {
  const dialog = useRef(null);

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  const dismiss = () => {
    dialog.current.close();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      className="rider-payment-dialog"
      aria-labelledby="rider-payment-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) dismiss(); }}
    >
      <div className="rider-payment-dialog-inner">
        <div className="rider-payment-dialog-heading">
          <div><p>Doorstep payment</p><h2 id="rider-payment-title">{formatAmount(order.amount)}</h2></div>
          <button className="rider-button rider-button-secondary" type="button" disabled={busy} onClick={dismiss}>Close</button>
        </div>
        {error && <p className="rider-notice" role="alert">{error}</p>}
        {url ? (
          <>
            <div className="rider-qr"><QRCodeSVG value={url} size={220} /></div>
            <p>Ask the customer to scan and pay. Check the payment before recording the order as paid.</p>
            <button className="rider-button rider-button-primary" type="button" onClick={onCheck} disabled={busy}>{busy ? "Checking…" : "Check payment"}</button>
          </>
        ) : busy ? (
          <p role="status">Creating payment link…</p>
        ) : (
          <button className="rider-button rider-button-primary" type="button" onClick={onRetry}>Retry payment link</button>
        )}
      </div>
    </dialog>
  );
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("ab_rider_token") || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [query, setQuery] = useState("");
  const [orders, setOrders] = useState([]);
  const [onDuty, setOnDuty] = useState(() => localStorage.getItem("ab_duty") === "1");
  const [gps, setGps] = useState(null);
  const [qrOrder, setQrOrder] = useState(null);
  const [qrUrl, setQrUrl] = useState("");
  const [qrBusy, setQrBusy] = useState(false);
  const [qrError, setQrError] = useState("");
  const [dutyBusy, setDutyBusy] = useState(false);
  const [orderBusy, setOrderBusy] = useState(null);
  const [queueState, setQueueState] = useState("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [lastSync, setLastSync] = useState(null);
  const [view, setView] = useState("active");
  const [dutyClock, setDutyClock] = useState(Date.now);
  const lastSent = useRef(0);
  const request = useRef(0);
  const pendingChanges = useRef(null);
  const streaming = useRef(false);
  const [acknowledged,setAcknowledged] = useState({});
  const [push,setPush] = useState(false);
  const [connected,setConnected] = useState(false);
  const pending = orders.filter(o=>isOpen(o) && o.status!=="OUT_FOR_DELIVERY" &&
    acknowledged[o._id] !== (o.status==="PREPARING"?"CONFIRMED":o.status));
  const {enabled,enable} = useAlert(Boolean(token && pending.length));
  const acknowledge = () => {
    setAcknowledged(old=>({...old,...Object.fromEntries(pending.map(o=>[o._id,o.status==="PREPARING"?"CONFIRMED":o.status]))}));
    setQuery("");
    setView("active");
  };
  async function togglePush() {
    try {
      if (push) await disableDevicePush(API,token);
      else await enableDevicePush(API,token);
      setPush(!push);
    } catch (e) { toast.error(e.message); }
  }

  const auth = { headers: { token }, timeout: 10000 };

  useEffect(() => {
    if (!token || !onDuty) return;
    let active = true;
    let clearWatch;
    let sending = false;
    const controller = new AbortController();
    lastSent.current = 0;
    setGps(null);

    const shareFix = async ({ lat, lng, accuracy }) => {
      if (!active || sending) return;
      if (accuracy > 500) {
        setGps((previous) => ({ ...previous, error: "GPS too imprecise. Enable precise location." }));
        return;
      }
      if (Date.now() - lastSent.current < 10000) return;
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

  useEffect(() => {
    if (!onDuty) return;
    const timer = setInterval(() => setDutyClock(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [onDuty]);

  const clearSession = useCallback(() => {
    request.current++;
    localStorage.removeItem("ab_rider_token");
    localStorage.removeItem("ab_duty");
    setToken("");
    setOnDuty(false);
    setGps(null);
    setQrOrder(null);
    setQrUrl("");
    setQuery("");
    setEmail("");
    setAcknowledged({});
    setPush(false);
    setConnected(false);
    setOrders([]);
    setQueueState("loading");
    setLastSync(null);
    setView("active");
  }, []);

  // Signing out in another tab must end this tab's watch and clear assignments too.
  useEffect(() => {
    if (!token) return;
    const syncSession = (event) => {
      if (event.key === null || (event.key === "ab_rider_token" && event.newValue !== token)) {
        window.location.reload();
      } else if (event.key === "ab_duty" && event.newValue !== "1") {
        setOnDuty(false);
        setGps(null);
      }
    };
    window.addEventListener("storage", syncSession);
    return () => window.removeEventListener("storage", syncSession);
  }, [token]);

  const load = useCallback(async (signal) => {
    const id = ++request.current;
    pendingChanges.current = [];
    setRefreshing(true);
    try {
      const { data } = await axios.get(API + "/api/rider/myorders", {
        headers: { token }, signal, timeout: 8000,
      });
      if (id !== request.current) return;
      if (!data.success && /jwt expired|invalid token|invalid signature|jwt malformed|account disabled|access denied|not authorized/i.test(data.message)) {
        clearSession();
        toast.error("Session ended. Please sign in again.");
        return;
      }
      if (!data.success || !Array.isArray(data.data)) throw new Error();
      setOrders(pendingChanges.current.reduce(patchRows,data.data));
      setQrOrder(old=>old ? data.data.find(o=>o._id===old._id && isOpen(o)) || null : null);
      setAcknowledged(old=>Object.fromEntries(data.data.filter(isOpen).map(o=>[o._id,old[o._id]])));
      setQueueState("ready");
      setLastSync(Date.now());
    } catch (error) {
      if (!axios.isCancel(error) && id === request.current) setQueueState("error");
    } finally {
      if (id === request.current) {pendingChanges.current=null;setRefreshing(false);}
    }
  }, [token, clearSession]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    load(controller.signal);
    currentDevicePush().then(sub=>{if (!controller.signal.aborted) setPush(!!sub);}).catch(()=>{});
    const off = listen(({type,order})=>{
      if (type==="ready") streaming.current=true;
      if (type==="offline") streaming.current=false;
      if (type==="ready" || type==="resync") { setConnected(true); load(controller.signal); }
      if (type==="offline") setConnected(false);
      if (type==="order") {
        pendingChanges.current?.push(order);
        setOrders(rows=>patchRows(rows,order));
        setLastSync(Date.now());
        setQueueState("ready");
      }

    });
    const onPush = e=>{ if(e.data==="assignment"){setView("active");load(controller.signal);} };
    navigator.serviceWorker?.addEventListener("message",onPush);
    const disconnect = connect(API,"rider",token,()=>{
      if (localStorage.getItem("ab_rider_token")===token) {
        clearSession();
        toast.error("Session ended. Sign in again.");
      }
    });
    return () => {
      request.current++;
      navigator.serviceWorker?.removeEventListener("message",onPush);
      streaming.current=false;
      off();
      disconnect();
      controller.abort();
    };
  }, [token, load, clearSession]);

  const login = async (event) => {
    event.preventDefault();
    if (signingIn) return;
    if (!email.trim() || !password) return toast.error("Enter your rider email and password.");
    setSigningIn(true);
    try {
      const { data } = await axios.post(API + "/api/rider/login", { email: email.trim(), password }, { timeout: 10000 });
      if (!data.success) throw new Error(data.message || "Sign-in failed.");
      localStorage.setItem("ab_rider_token", data.token);
      setToken(data.token);
      setReveal(false);
      setPassword("");
    } catch (error) {
      toast.error(apiError(error, "Could not sign in. Try again."));
    } finally {
      setSigningIn(false);
    }
  };

  const updateDuty = async (next) => {
    if (dutyBusy) return false;
    setDutyBusy(true);
    try {
      const { data } = await axios.post(API + "/api/rider/location", { onDuty: next }, auth);
      if (!data.success) throw new Error(data.message || "Could not update duty.");
      setOnDuty(next);
      setDutyClock(Date.now());
      if (next) {
        localStorage.setItem("ab_duty", "1");
      } else {
        localStorage.removeItem("ab_duty");
        setGps(null);
      }
      return true;
    } catch (error) {
      toast.error(apiError(error, "Could not update duty. Try again."));
      return false;
    } finally {
      setDutyBusy(false);
    }
  };

  const logout = async () => {
    if (dutyBusy) return;
    if (onDuty && !await updateDuty(false) &&
        !window.confirm("Cannot confirm off-duty status. Sign out locally and stop sharing GPS? Tell dispatch you are offline.")) return;
    disableDevicePush(API,token).catch(()=>{});
    clearSession();
  };

  const patchOrder = (orderId, patch) => setOrders((previous) => previous.map((order) => order._id === orderId ? { ...order, ...patch } : order));

  const updateOrder = async (order, endpoint, update, notice) => {
    if (orderBusy) return;
    setOrderBusy(order._id);
    try {
      const { data } = await axios.post(API + `/api/rider/${endpoint}`, { orderId: order._id, ...update }, auth);
      if (!data.success) throw new Error(data.message || "Could not update order.");
      if (update.status!=="REACHED") patchOrder(order._id, endpoint === "collect" ? { cashCollected: true } : update);
      toast.success(notice);
      if (!streaming.current) await load();
    } catch (error) {
      toast.error(apiError(error, "Could not update order. Try again."));
    } finally {
      setOrderBusy(null);
    }
  };

  const setStatus = (order, status) => {
    if (status === "DELIVERED" && hasCashDue(order)) return toast.info("Confirm cash or QR payment first.");
    const dropCode=status==="DELIVERED" && order.secureDrop ? window.prompt("Enter the delivery code from customer tracking") : undefined;
    if(dropCode===null) return;
    updateOrder(order, "status", { status,dropCode }, status === "DELIVERED" ? "Order delivered" : status==="REACHED" ? "Arrival shared" : "Pickup confirmed");
  };

  const collectCash = (order) => {
    if (!window.confirm(`Confirm you received ${formatAmount(order.amount)} in cash?`)) return;
    updateOrder(order, "collect", {}, "Cash received");
  };

  const closeQr = () => {
    setQrOrder(null);
    setQrUrl("");
    setQrError("");
  };

  const openQr = async (order) => {
    setQrOrder(order);
    setQrUrl("");
    setQrError("");
    setQrBusy(true);
    try {
      const { data } = await axios.post(API + "/api/rider/paylink", { orderId: order._id }, auth);
      if (!data.success) throw new Error(data.message || "Could not create payment link.");
      if (data.paid) {
        patchOrder(order._id, { paymentStatus: "PAID" });
        toast.success("Payment already received");
        closeQr();
        await load();
      } else if (data.short_url) {
        setQrUrl(data.short_url);
      } else {
        throw new Error("Payment link is unavailable.");
      }
    } catch (error) {
      setQrError(apiError(error, "Could not create payment link. Try again."));
    } finally {
      setQrBusy(false);
    }
  };

  const checkPaid = async () => {
    setQrBusy(true);
    setQrError("");
    try {
      const { data } = await axios.post(API + "/api/rider/paycheck", { orderId: qrOrder._id }, auth);
      if (!data.success) throw new Error(data.message || "Could not check payment.");
      if (data.paid) {
        patchOrder(qrOrder._id, { paymentStatus: "PAID" });
        toast.success("Payment received");
        closeQr();
        await load();
      } else {
        toast.info("Payment is still pending.");
      }
    } catch (error) {
      setQrError(apiError(error, "Could not check payment. Try again."));
    } finally {
      setQrBusy(false);
    }
  };

  if (!token) {
    return (
      <main className="rider-login">
        <ToastContainer />
        <section className="rider-login-shell">
          <div className="rider-login-art">
            <p className="rider-login-brand"><img src="/apna-brand-192.png" width="52" height="52" alt="" /> Apna Baithak</p>
            <img src="/ride.svg" alt="" className="rider-illustration" />
            <p className="rider-login-city"><Icon name="pin" /> Eldeco City, Lucknow</p>
          </div>
          <form onSubmit={login} className="rider-login-card">
            <div className="rider-eyebrow">Delivery partner</div>
            <h1>Rider sign-in</h1>
            <p>Use the account provided by your restaurant admin.</p>
            <label>Email address
              <span className="rider-field"><Icon name="mail" /><input value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" type="email" placeholder="you@example.com" required /></span>
            </label>
            <div>
              <label htmlFor="rider-password">Password</label>
              <div className="rider-field">
                <Icon name="lock" />
                <input id="rider-password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" type={reveal ? "text" : "password"} placeholder="Enter your password" required />
                <button type="button" aria-label={reveal ? "Hide password" : "Show password"} onClick={() => setReveal(!reveal)}><Icon name={reveal ? "hidden" : "eye"} /></button>
              </div>
            </div>
            <button className="rider-button rider-button-primary" type="submit" disabled={signingIn}>{signingIn ? "Signing in…" : "Sign in"}<Icon name="arrow" /></button>
            <small>Location sharing starts when you go on duty.</small>
          </form>
        </section>
      </main>
    );
  }

  const active = orders.filter(isOpen).sort((a, b) => (deliveryPriority[a.status] ?? 2) - (deliveryPriority[b.status] ?? 2));
  const pickups = active.filter((order) => order.status !== "OUT_FOR_DELIVERY");
  const enRoute = active.filter((order) => order.status === "OUT_FOR_DELIVERY");
  const cashOrders = orders.filter(hasCashDue);
  const history = orders.filter((order) => !isOpen(order));
  const delivered = history.filter((order) => order.status === "DELIVERED");
  const day=d=>new Date(d).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"});
  const today=delivered.filter(o=>o.statusTimes?.DELIVERED && day(o.statusTimes.DELIVERED)===day(Date.now()));
  const stops=enRoute.filter(o=>Number.isFinite(o.lat)&&Number.isFinite(o.lng)).slice(0,4).map(o=>o.lat+","+o.lng);
  const filtered = { active, pickup: pickups, dropoff: enRoute, cash: cashOrders, history }[view];
  const search = query.trim().replace(/^#/, "").toLowerCase();
  const visible = search ? filtered.filter((order) =>
    [order._id, order.customerName, order.address?.street || order.address, order.landmark]
      .some((value) => String(value || "").toLowerCase().includes(search))
  ) : filtered;
  const cashOutstanding = cashOrders.reduce((sum, order) => sum + (Number(order.amount) || 0), 0);
  const gpsFresh = onDuty && gps?.at && dutyClock - gps.at < 90000;
  const gpsNote = !onDuty ? "Location sharing paused" : gps?.error || (gpsFresh ? `Location shared · ±${gps.accuracy} m` : gps?.at ? "Location update overdue" : "Waiting for GPS");
  const livePos = gpsFresh && Number.isFinite(gps.lat) && Number.isFinite(gps.lng) ? [gps.lat, gps.lng] : null;

  return (
    <div className="rider-app">
      <ToastContainer />
      <header className="rider-header">
        <div className="rider-header-inner">
          <div className="rider-brand"><img src="/apna-brand-192.png" width="40" height="40" alt="" /><div><span>Apna Baithak</span><strong>Rider workspace</strong></div></div>
          <div className="rider-account">
            <button className="rider-button rider-duty" type="button" aria-label="Available for deliveries" aria-pressed={onDuty} onClick={() => updateDuty(!onDuty)} disabled={dutyBusy}>
              {dutyBusy ? "Updating…" : onDuty ? "On duty" : "Off duty"}
            </button>
            <button type="button" className="rider-button rider-signout" onClick={logout} aria-label="Sign out" disabled={dutyBusy || Boolean(orderBusy)}><Icon name="logout" /><span>Sign out</span></button>
          </div>
        </div>
      </header>
      <main className="rider-main">
        <div className="rider-main-heading">
          <div><h1>My deliveries</h1><p className="rider-gps"><Icon name="pin" />{gpsNote}</p></div>
          <button className="rider-button rider-button-secondary" type="button" onClick={() => load()} disabled={refreshing}>
            <Icon name="refresh" />Refresh
          </button>
        </div>
        <div className="trip-tools">
          <span>Today · {today.length} completed · {formatAmount(today.filter(o=>o.paymentStatus==="COD" && o.cashCollected).reduce((n,o)=>n+o.amount,0))} restaurant cash on completed trips</span>
          <span style={{minWidth:"110px"}} role="status">{connected?"Live":"Reconnecting…"}</span>
          <button type="button" aria-pressed={enabled} onClick={enable}>{enabled?"Sound alerts on":"Enable Sound Alerts"}</button>
          <button type="button" aria-pressed={push} onClick={togglePush}>{push?"Disable push alerts":"Enable push alerts"}</button>
          {pending.length>0 && <button type="button" className="rider-button rider-button-primary" onClick={acknowledge}>
            {pending.some(o=>o.status==="READY")?"Ready for pickup":"New assignment"} · Review {pending.length} &amp; silence
          </button>}
          {stops.length>1 && <a target="_blank" rel="noreferrer" href={"https://www.google.com/maps/dir/?api=1&destination="+stops.at(-1)+"&waypoints="+encodeURIComponent(stops.slice(0,-1).join("|"))}>Route · {stops.length} stops</a>}
          <a href="tel:112">Emergency · 112</a>
        </div>
        <div className="rider-summary" aria-label="Queue summary">
          <div><Icon name="bag"/><span>Pickups</span><strong>{pickups.length}</strong></div>
          <div><Icon name="navigate"/><span>En route</span><strong>{enRoute.length}</strong></div>
          <div><Icon name="done"/><span>Delivered</span><strong>{delivered.length}</strong></div>
          <div><Icon name="paid"/><span>Cash due</span><strong>{formatAmount(cashOutstanding)}</strong></div>
        </div>
        <section className="rider-queue" aria-label="Delivery queue">
          <div className="rider-queue-controls">
            <div className="rider-filters" role="group" aria-label="Filter deliveries">
              {queueViews.map(({ id, label }) => (
                <button key={id} className="rider-button" aria-pressed={view === id} type="button" onClick={() => setView(id)}>{label}</button>
              ))}
            </div>
            <label className="rider-field rider-search"><Icon name="search" /><input type="search" aria-label="Search this view" placeholder="Order ID, name or street" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          </div>
          {lastSync && <p className="rider-sync">Synced {syncClock.format(lastSync)} · {visible.length} shown</p>}
          {queueState === "error" && <p className="rider-notice" role="status">Could not refresh assignments. {lastSync ? "Showing the last synced orders." : "Use Refresh to try again."}</p>}
          {queueState === "loading" && <p role="status">Loading assignments…</p>}
          {queueState === "ready" && visible.length === 0 && (
            <div className="rider-empty"><Icon name={search ? "search" : "bag"} /><h2>{search ? "No matches in this view" : queueViews.find((entry) => entry.id === view).empty}</h2>
              {search && <button type="button" className="rider-button rider-button-secondary" onClick={() => setQuery("")}>Clear search</button>}
            </div>
          )}
          <div className="rider-delivery-grid">
            {visible.map((order) => (
              <div key={order._id} style={{minWidth:0}}>
              <DeliveryCard
                 order={order} livePos={livePos}
                busy={Boolean(orderBusy)} onStatus={setStatus} onCash={collectCash} onQr={openQr}
              />
              {order.status==="OUT_FOR_DELIVERY" && <div className="trip-tools">{order.riderIssue ? <strong role="status">{order.riderIssue} · Awaiting admin approval</strong> : <label>Signal dispatch <select disabled={!!orderBusy} value={order.riderIssue||""} onChange={e=>{if(e.target.value && window.confirm("Report this to dispatch? Completion will be paused until the admin responds."))updateOrder(order,"issue",{riderIssue:e.target.value},"Dispatch notified")}}>
                <option value="">No issue</option><option>Customer unreachable</option><option>Delivery blocked</option><option>Need assistance</option>
              </select></label>}<a href="tel:+919454999442">Call dispatch</a></div>}
              </div>
            ))}
          </div>
        </section>
      </main>
      {qrOrder && (
        <PaymentDialog order={qrOrder} url={qrUrl} busy={qrBusy} error={qrError}
          onCheck={checkPaid} onRetry={() => openQr(qrOrder)} onClose={closeQr}
        />
      )}
    </div>
  );
}

export default App;
