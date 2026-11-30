import axios from "axios";
import { useContext, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import LocationPicker from "../../components/LocationPicker/LocationPicker";
import "../../components/LocationPicker/LocationPicker.css";
import LiveMap from "../../components/LiveMap/LiveMap";
import "./Track.css";

const DELIVERY_STAGES = [["PLACED", "Received"], ["CONFIRMED", "Confirmed"], ["PREPARING", "Cooking"], ["READY", "Ready"], ["OUT_FOR_DELIVERY", "On the way"], ["DELIVERED", "Delivered"]];
const STATUS_INFO = {
  PLACED: { emoji: "🎉", title: "Order received!", sub: "The restaurant is confirming your order…" },
  CONFIRMED: { emoji: "✅", title: "Restaurant confirmed!", sub: "Sent to the kitchen…" },
  PREPARING: { emoji: "👨‍🍳", title: "Your food is being made…", sub: "Fresh off the tawa…" },
  READY: { emoji: "📦", title: "Packing your order…", sub: "Waiting for your rider to pick it up." },
  OUT_FOR_DELIVERY: { emoji: "🛵", title: "Rider is on the way!", sub: "Follow your delivery below." },
  DELIVERED: { emoji: "🎉", title: "Delivered! Enjoy!", sub: "Don't forget to rate us ⭐" },
  CANCELLED: { emoji: "❌", title: "Order cancelled", sub: "Call +91 94549 99442 for help." },
};

const Track = () => {
  const { id } = useParams();
  const { url, token, setShowLogin } = useContext(StoreContext);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [botOpen, setBotOpen] = useState(false);
  const [reqType, setReqType] = useState("cancel");
  const [reqText, setReqText] = useState("");
  const [myReqs, setMyReqs] = useState([]);
  const [sending, setSending] = useState(false);
  const [pinEditor, setPinEditor] = useState(false);
  const [newPin, setNewPin] = useState(null);
  const [savingPin, setSavingPin] = useState(false);

  const load = async (signal) => {
    try {
      const res = await axios.get(url + "/api/order/track/" + id, {
        headers: { token }, signal, timeout: 8000,
      });
      if (!res.data.success) throw new Error(res.data.message || "Could not load order");
      setData(res.data.data);
      setErr("");
    } catch (error) {
      if (!axios.isCancel(error)) setErr(error.response ? "Could not refresh order" : error.message);
    }
  };

  const loadReqs = async () => {
    try {
      const res = await axios.get(url + "/api/order/requests/" + id, {
        headers: { token },
      });
      if (res.data.success) setMyReqs(res.data.data);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (!token) return;
    setData(null);
    setPinEditor(false);
    setNewPin(null);
    setErr("");
    const controller = new AbortController();
    load(controller.signal);
    loadReqs();
    const trackingTimer = setInterval(() => load(controller.signal), 10000);
    const requestsTimer = setInterval(loadReqs, 20000);
    return () => {
      controller.abort();
      clearInterval(trackingTimer);
      clearInterval(requestsTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id]);

  const sendRequest = async () => {
    if (sending) return;
    setSending(true);
    try {
      const res = await axios.post(
        url + "/api/order/request",
        { orderId: id, type: reqType, details: reqText },
        { headers: { token } }
      );
      if (res.data.success) {
        toast.success("Request sent! Restaurant will respond soon.");
        setReqText("");
        loadReqs();
      } else toast.error(res.data.message);
    } catch {
      toast.error("Request failed");
    }
    setSending(false);
  };

  const savePin = async () => {
    if (!newPin || savingPin) return;
    setSavingPin(true);
    try {
      const res = await axios.patch(url + "/api/order/track/" + id + "/pin", newPin, { headers: { token }, timeout: 8000 });
      if (!res.data.success) throw new Error(res.data.message);
      setData((previous) => previous?.order._id === id ? { ...previous, order: { ...previous.order, ...res.data.data } } : previous);
      setPinEditor(false);
      toast.success("Delivery pin shared with your rider.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not save the pin. Please try again.");
    } finally {
      setSavingPin(false);
    }
  };

  if (!token) return <div className="track"><p>Sign in to track this order.</p><button type="button" onClick={() => setShowLogin(true)}>Sign in</button></div>;

  if (!data || String(data.order._id) !== id) return <div className="track"><p role="status">{err || "Loading live status…"}</p></div>;

  const { order, rider } = data;
  const info = STATUS_INFO[order.status] || STATUS_INFO.PLACED;
  const closed = order.status === "CANCELLED" || order.status === "DELIVERED";
  const searchingRider = order.status === "READY" && !rider;
  const takeaway = order.mode === "takeaway";
  const inTransit = order.status === "OUT_FOR_DELIVERY";
  const stage = DELIVERY_STAGES.findIndex(([status]) => status === order.status);
  const gpsTime = rider?.updatedAt ? new Date(rider.updatedAt).getTime() : null;
  const gpsAge = Number.isFinite(gpsTime) ? Math.max(0, Math.floor((Date.now() - gpsTime) / 1000)) : null;
  const hasFix = Number.isFinite(rider?.lat) && Number.isFinite(rider?.lng) && gpsAge != null;
  const deliveryPin = Number.isFinite(order.lat) && Number.isFinite(order.lng) ? { lat: order.lat, lng: order.lng } : null;
  const gpsIsLive = inTransit && hasFix && gpsAge <= 120 && !err;

  return (
    <div className="track">
      <header className="tracking-page-heading">
        <div><h1>Order tracking</h1><p>Order #{id.slice(-6).toUpperCase()}</p></div>
        <Link className="tracking-orders-link" to="/myorders">My Orders</Link>
      </header>
      {err && <p className="tracking-connection" role="status">Connection interrupted. Showing the last order update.</p>}
      <div className="tracking-layout">
        <div className="tracking-main">
          <div className="status-hero" role="status">
            <div className="tracking-status-meta">
              <span>{takeaway ? "Pickup order" : "Delivery order"}</span>
              <span className="status-emoji" aria-hidden="true">{info.emoji}</span>
            </div>
            <h2>{takeaway && order.status === "READY" ? "Ready for pickup" : takeaway && order.status === "DELIVERED" ? "Order collected" : info.title}</h2>
            <p className="status-sub">
              {takeaway && order.status === "READY" ? "Collect your order at Apna Baithak." : searchingRider ? "Waiting for the restaurant to assign a rider." : info.sub}
            </p>
          </div>

          {stage >= 0 && <ol className="delivery-timeline" aria-label="Order progress">
            {DELIVERY_STAGES.map(([status, label], index) => (
              takeaway && status === "OUT_FOR_DELIVERY" ? null :
                <li key={status} className={index <= stage ? "reached" : ""} aria-current={index === stage ? "step" : undefined}>
                  {takeaway && status === "DELIVERED" ? "Collected" : label}
                </li>
            ))}
          </ol>}

          {!closed && order.mode !== "takeaway" && (
            <section className="tracking-map-card" aria-labelledby="tracking-map-heading">
              <header>
                <h3 id="tracking-map-heading">Delivery map</h3>
                <span className={gpsIsLive ? "tracking-gps-live" : ""}>{gpsIsLive ? "Live GPS" : inTransit ? "Waiting for GPS" : "Awaiting pickup"}</span>
              </header>
              <LiveMap
                rider={gpsIsLive ? rider : null}
                riderLabel={inTransit && !gpsIsLive ? "Waiting for a fresh rider location." : null}
                customer={deliveryPin}
              />
            </section>
          )}

          {!closed && order.mode !== "takeaway" && !deliveryPin && (
            <section className="help-box">
              <h3>Add your delivery pin</h3>
              <p>Mark the location of the address on this order so your rider can navigate to it.</p>
              <div className="help-btns">
                <button type="button" disabled={savingPin} onClick={() => setPinEditor((open) => !open)}>{pinEditor ? "Close map picker" : "Choose delivery pin"}</button>
                {pinEditor && <button type="button" disabled={!newPin || savingPin} onClick={savePin}>{savingPin ? "Saving…" : "Save and share pin"}</button>}
              </div>
              {pinEditor && <LocationPicker value={newPin ? [newPin.lat, newPin.lng] : null} onChange={setNewPin} />}
            </section>
          )}

          {rider && !closed && (
            <div className="rider-box">
              <div className="rider-head">
                <div className="rider-avatar">{(rider.name || "R")[0]}</div>
                <div>
                  <b>{rider.name}</b>
                  <p>{inTransit ? "On the way with your order" : "Assigned to your order"}</p>
                  {inTransit && <p className={gpsIsLive ? "gps-fresh" : "gps-stale"}>
                    {gpsIsLive ? `GPS updated ${gpsAge}s ago` : "Waiting for fresh GPS"}
                  </p>}
                </div>
                {rider.phone && <a href={`tel:${rider.phone}`} className="call-btn">Call rider</a>}
              </div>
            </div>
          )}

        </div>
        <aside className="tracking-sidebar" aria-label="Order details and support">
          {!takeaway && order.address && (
            <section className="help-box tracking-address">
              <h3>Delivery address</h3>
              <p>{typeof order.address === "string" ? order.address : [order.address.street, order.address.city, order.address.zipcode].filter(Boolean).join(", ")}</p>
              {order.landmark && <small>{order.landmark}</small>}
            </section>
          )}
          <div className="track-items">
            <h3>Order summary</h3>
            <ul className="tracking-line-items">
              {(order.items || []).map((it, i) => (
                <li key={i}><span>{it.qty} × {it.name}{it.size && it.size !== "Regular" ? ` (${it.size})` : ""}</span><b>₹{it.price * it.qty}</b></li>
              ))}
            </ul>
            <p className="tracking-amount"><span>Order total</span><strong>₹{order.amount}</strong></p>
            <p className="tracking-payment">{order.paymentMethod === "cod" ? (takeaway ? "Cash at pickup" : "Cash on delivery") : order.paymentStatus}</p>
          </div>

          <div className="help-box">
            <h3>Help & Support</h3>
            <div className="help-btns">
              <a href="tel:+919454999442">📞 Call restaurant</a>
              <a
                href={`https://wa.me/919454999442?text=${encodeURIComponent(`Hi Apna Baithak! Order ${order._id} help chahiye.`)}`}
                target="_blank"
                rel="noreferrer"
              >
                💬 WhatsApp us
              </a>
              {!closed && (
                <button onClick={() => setBotOpen((v) => !v)}>
                  🤖 {botOpen ? "Close helper" : "Talk to helper"}
                </button>
              )}
            </div>
            {botOpen && !closed && (
              <div className="aibot">
                <p>Cancel, remove or change an item — send a request and the restaurant will see it instantly:</p>
                <div className="aibot-types">
                  {[
                    ["cancel", "Cancel order"],
                    ["remove_item", "Remove item"],
                    ["change_item", "Change item"],
                    ["other", "Other"],
                  ].map(([v, label]) => (
                    <button
                      key={v}
                      className={reqType === v ? "active" : ""}
                      onClick={() => setReqType(v)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <textarea
                  value={reqText}
                  onChange={(e) => setReqText(e.target.value)}
                  placeholder="e.g. 'Remove paneer momos' or 'I need to change my address'…"
                  rows={2}
                />
                <button onClick={sendRequest} disabled={sending} className="send-btn">
                  {sending ? "Sending…" : "Send request ➤"}
                </button>
                {myReqs.length > 0 && (
                  <ul className="req-list">
                    {myReqs.map((r) => (
                      <li key={r._id}>
                        <b>{r.type.replace(/_/g, " ")}</b> — {r.status}
                        {r.details ? `: ${r.details}` : ""}
                        {r.adminNote ? ` (Reply: ${r.adminNote})` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Track;
