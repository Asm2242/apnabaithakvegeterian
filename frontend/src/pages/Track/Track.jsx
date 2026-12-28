import {listen} from "../../live.mjs";
import Registration from "../../components/Registration";
import axios from "axios";
import { useContext, useEffect, useState, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { StoreContext } from "../../Context/StoreContext";
import LocationPicker from "../../components/LocationPicker/LocationPicker";
import LiveMap from "../../components/LiveMap/LiveMap";
import { RESTAURANT_DIRECTIONS_URL } from "../../lib/restaurantLocation";
import "./Track.css";

const DELIVERY_STAGES = [["PLACED", "Received"], ["CONFIRMED", "Accepted"], ["PREPARING", "Preparing"], ["READY", "Ready"], ["OUT_FOR_DELIVERY", "Out for delivery"], ["DELIVERED", "Delivered"]];
const STATUS_INFO = {
  PLACED: { title: "Order received!", sub: "The restaurant is confirming your order…" },
  CONFIRMED: { title: "Restaurant confirmed!", sub: "Sent to the kitchen…" },
  PREPARING: { title: "Your food is being made…", sub: "We’ll let you know here when it’s ready." },
  READY: { title: "Packing your order…", sub: "Waiting for your rider to pick it up." },
  OUT_FOR_DELIVERY: { title: "Rider is on the way!", sub: "Check your route and contact your rider below." },
  DELIVERED: { title: "Delivered! Enjoy!", sub: "Thanks for ordering from Apna Baithak." },
  CANCELLED: { title: "Order cancelled", sub: "Contact the restaurant if you have a question." },
  PENDING: { title: "Waiting for payment confirmation", sub: "Check this order again before paying a second time." },
  FAILED: { title: "Payment was not completed", sub: "If your account was charged, contact the restaurant with this order number." },
  REFUNDED: { title: "Payment refunded", sub: "Contact the restaurant if you have a question about the refund." },
};

const orderTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit",
});

const stageTime = (order, status) => {
  const value = order.statusTimes?.[status] || (status === "PLACED" ? order.date : null);
  const date = value && new Date(value);
  return date && Number.isFinite(date.getTime()) ? date : null;
};

const Track = () => {
  const { id } = useParams();
  const { url, token, setShowLogin } = useContext(StoreContext);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastChecked, setLastChecked] = useState(null);
  const [botOpen, setBotOpen] = useState(false);
  const [photo,setPhoto]=useState("");
  const [stars,setStars]=useState(0);
  const [riderStars,setRiderStars]=useState(0);
  async function attach(file) {
    setPhoto("");
    if(!file) return;
    try {
      if(file.size>12000000) throw Error();
      const bitmap=await createImageBitmap(file);
      const canvas=document.createElement("canvas");
      const scale=Math.min(1,480/Math.max(bitmap.width,bitmap.height));
      canvas.width=bitmap.width*scale;
      canvas.height=bitmap.height*scale;
      canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
      bitmap.close();
      const jpeg=canvas.toDataURL("image/jpeg",.58);
      if(jpeg.length>75000) throw Error();
      setPhoto(jpeg);
    } catch {toast.error("Please choose a smaller photo.");}
  }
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
      if (signal?.aborted) return false;
      setData({ ...res.data.data, token });
      setLastChecked(new Date());
      setErr("");
      return ["DELIVERED", "CANCELLED"].includes(res.data.data.order.status) ||
        ["FAILED", "REFUNDED"].includes(res.data.data.order.paymentStatus);
    } catch (error) {
      if (!signal?.aborted && !axios.isCancel(error)) setErr(error.response ? "Could not refresh order" : error.message);
      return false;
    }
  };

  const loadReqs = async (signal) => {
    try {
      const res = await axios.get(url + "/api/order/requests/" + id, {
        headers: { token }, signal, timeout: 8000,
      });
      if (res.data.success && !signal?.aborted) setMyReqs(res.data.data);
    } catch { /* ignore */ }
  };

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!token) return;
    setData(null);
    setPinEditor(false);
    setNewPin(null);
    setMyReqs([]);
    setBotOpen(false);
    setPhoto("");setStars(0);setRiderStars(0);setReqType("cancel");
    setReqText("");
    setLastChecked(null);
    setErr("");
  }, [token, id]);

  useEffect(() => {
    if (!token) return;
    let controller;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const {signal} = controller;
      setRefreshing(true);
      await load(signal);
      if (!signal.aborted) setRefreshing(false);
    };
    refresh();
    const off = listen(({type,order:o,id:trip})=>{
      if (type==="order" && o._id===id) {
        setData(old => old?.token===token && old.order._id===id ? {...old,order:{...old.order,...o}} : old);
        refresh();
      }
      if (type==="ready" || type==="resync" || (type==="gps" && trip===id)) refresh();
      if (type==="offline") setErr("Reconnecting…");
    });
    return () => { off();controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, token, id, refreshKey]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    loadReqs(controller.signal);
    const off=listen(({type})=>{if(["request","ready","resync"].includes(type)) loadReqs(controller.signal);});
    return () => {
      controller.abort();
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id]);

  const stageId = data?.order?.status;
  const reached = !!data?.order?.statusTimes?.REACHED;
  const rejected = !!data?.order?.rejectedByAdmin;
  const previous = useRef(null);
  useEffect(()=>{
    if (!stageId || data?.order?._id!==id) { previous.current=null; return; }
    const label = rejected?"Order rejected":reached && stageId==="OUT_FOR_DELIVERY"?"Your rider has arrived":STATUS_INFO[stageId]?.title;
    if (previous.current?.id===id && previous.current.label!==label) toast.info(label);
    previous.current={id,label};
  },[id,data?.order?._id,stageId,reached,rejected]);

  const sendRequest = async () => {
    if (sending) return;
    setSending(true);
    try {
      const res = await axios.post(
        url + "/api/order/request",
        { orderId: id, type: reqType, details: reqText,photo,stars,riderStars:riderStars||undefined },
        { headers: { token } }
      );
      if (res.data.success) {
        toast.success("Request sent! Restaurant will respond soon.");
        setReqText("");setPhoto("");setBotOpen(false);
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
      setRefreshKey(value => value + 1);
      toast.success("Delivery pin shared with your rider.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not save the pin. Please try again.");
    } finally {
      setSavingPin(false);
    }
  };

  if (!token) return <div className="track tracking-initial"><p>Sign in to track this order.</p><button type="button" onClick={() => setShowLogin(true)}>Sign in</button></div>;

  if (!data || data.token !== token || String(data.order._id) !== id) return (
    <div className="track tracking-initial">
      <p role="status">{err || "Loading live status…"}</p>
      {err && <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Try again</button>}
      <Link to="/myorders">My Orders</Link>
    </div>
  );

  const { order, rider } = data;
  const cancelled = order.status === "CANCELLED";
  const paymentIssue = ["PENDING", "FAILED", "REFUNDED"].includes(order.paymentStatus);
  const paused = !paymentIssue && order.status==="OUT_FOR_DELIVERY" && !!order.riderIssue;
  const info = paused ? {
    title:order.riderIssue==="Customer unreachable" ? "Your rider couldn’t reach you" : "Delivery paused",
    sub:"The restaurant has been notified. Please keep your phone nearby."
  } : rejected ? {...STATUS_INFO.CANCELLED,title:"Order rejected"} :
    reached && order.status==="OUT_FOR_DELIVERY" ? {title:"Your rider has arrived",sub:"Meet your rider at the delivery location."} :
    STATUS_INFO[cancelled || !paymentIssue ? order.status : order.paymentStatus] || STATUS_INFO.PLACED;
  const closed = cancelled || order.status === "DELIVERED" || paymentIssue;
  const searchingRider = order.status === "READY" && !rider;
  const takeaway = order.mode === "takeaway";
  const inTransit = order.status === "OUT_FOR_DELIVERY";
  const stage = DELIVERY_STAGES.findIndex(([status]) => status === order.status);
  const timeline = (paymentIssue && !cancelled ? [] : DELIVERY_STAGES)
    .filter(([status]) => !(takeaway && status === "OUT_FOR_DELIVERY"))
    .filter(([status]) => !cancelled || status === "PLACED" || stageTime(order, status))
    .concat(cancelled ? [["CANCELLED", rejected?"Rejected":"Cancelled"]] : []);
  const gpsTime = rider?.updatedAt ? new Date(rider.updatedAt).getTime() : null;
  const gpsAge = Number.isFinite(gpsTime) ? Math.max(0, Math.floor((Date.now() - gpsTime) / 1000)) : null;
  const hasFix = Number.isFinite(rider?.lat) && Number.isFinite(rider?.lng) && gpsAge != null;
  const deliveryPin = Number.isFinite(order.lat) && Number.isFinite(order.lng) ? { lat: order.lat, lng: order.lng } : null;
  const chat = <Link to="/inbox" state={{supportOrder:id}}>Chat with restaurant</Link>;
  const gpsIsLive = inTransit && hasFix && gpsAge <= 120 && !err;

  return (
    <div className="track">
      <header className="tracking-page-heading">
        <div><h1>Order tracking</h1><p>Order #{id.slice(-6).toUpperCase()}</p></div>
        <div className="tracking-header-actions">
          <Link className="tracking-orders-link" to="/myorders">My Orders</Link>
          <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={refreshing}>{refreshing ? "Checking…" : "Refresh"}</button>
        </div>
      </header>
      {err && <p className="tracking-connection" role="status">Connection interrupted. Showing the last order update.</p>}
      <div className="tracking-layout">
        <div className="tracking-main">
          {cancelled && <section className="help-box" role="status">
            <h3>Cancellation &amp; payment</h3>
            {order.paymentStatus==="REFUNDED" ? <p>Razorpay processed your ₹{order.amount} refund. Your bank may take time to show it.</p> :
              order.paymentStatus==="PAID" && order.amount>0 ? <p>₹{order.amount} · {order.refundState||"Awaiting restaurant review"}</p> :
              order.cashCollected ? <p>Contact the restaurant about cash already collected.</p> : <p>No online payment confirmed.</p>}
            {order.walletUsed>0 && <p>₹{order.walletUsed} released back to your wallet.</p>}
          </section>}
          <div aria-live="polite">
            {rider && !closed && <p>Assigned to {rider.name}</p>}
            {data.dropCode && <p className="help-box">Delivery code <strong>{data.dropCode}</strong> · Share only when receiving the food.</p>}
            {!closed && order.scheduledFor && Date.now()>Date.parse(order.scheduledFor) && <p role="alert">Your requested time has passed. <a href="tel:+919454999442">Call the kitchen</a></p>}
          </div>
          <div className="status-hero" role="status">
            <div className="tracking-status-meta">
              <span>{takeaway ? "Pickup order" : "Delivery order"}</span>
              {!closed && stage >= 0 && <span>Step {timeline.findIndex(([status]) => status === order.status) + 1} / {timeline.length}</span>}
            </div>
            <h2>{!paymentIssue && takeaway && order.status === "READY" ? "Ready for pickup" : !paymentIssue && takeaway && order.status === "DELIVERED" ? "Order collected" : info.title}</h2>
            <p className="status-sub">
              {!paymentIssue && takeaway && order.status === "READY" ? "Collect your order at Apna Baithak." : !paymentIssue && searchingRider ? "Waiting for the restaurant to assign a rider." : info.sub}
            </p>
            {!closed && takeaway && <a className="tracking-directions" target="_blank" rel="noreferrer" href={RESTAURANT_DIRECTIONS_URL}>Directions to Apna Baithak ↗</a>}
            {order.status === "DELIVERED" && !paymentIssue && <Link className="tracking-directions" to="/myorders">Order again →</Link>}
          </div>

          {paused && <div className="delivery-contact" role="alert">
            {rider?.phone && <a href={`tel:${rider.phone}`}>Call rider</a>}
            <a href="tel:+919454999442">Call restaurant</a>
            {chat}
          </div>}
          {timeline.length > 0 && (
            <section className="tracking-progress" aria-labelledby="tracking-progress-heading">
              <header>
                <h3 id="tracking-progress-heading">Order progress</h3>
                {lastChecked && <span>Checked {orderTime.format(lastChecked)}</span>}
              </header>
              <ol className="delivery-timeline" style={{ "--stages": timeline.length }} aria-label="Order progress">
                {timeline.map(([status, label]) => {
                  const current = status === order.status;
                  const reached = cancelled || DELIVERY_STAGES.findIndex(([value]) => value === status) <= stage;
                  const time = reached ? stageTime(order, status) : null;
                  return (
                    <li key={status} className={reached ? "reached" : ""} aria-current={current ? "step" : undefined}>
                      <span>{takeaway && status === "DELIVERED" ? "Collected" : label}</span>
                      {status==="OUT_FOR_DELIVERY" && order.statusTimes?.REACHED && <span>Reached location · {orderTime.format(new Date(order.statusTimes.REACHED))}</span>}
                      {time && <time dateTime={time.toISOString()}>{orderTime.format(time)}</time>}
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {!closed && !takeaway && (!pinEditor || deliveryPin) && (
            <section className="tracking-map-card" aria-labelledby="tracking-map-heading">
              <header>
                <h3 id="tracking-map-heading">Delivery map</h3>
                <span className={gpsIsLive ? "tracking-gps-live" : ""}>{gpsIsLive ? "Live GPS" : inTransit ? (hasFix ? "Last known GPS" : "Waiting for GPS") : "Awaiting pickup"}</span>
              </header>
              <LiveMap
                rider={inTransit && hasFix ? rider : null}
                live={gpsIsLive}
                riderLabel={inTransit && !gpsIsLive ? (hasFix ? "Last seen at " + orderTime.format(gpsTime) + ". Waiting for fresh GPS." : "Waiting for a fresh rider location.") : null}
                customer={deliveryPin}
              />
            </section>
          )}

          {!closed && !takeaway && !deliveryPin && (
            <section className="help-box">
              <h3>Add your delivery pin</h3>
              <p>Mark the location of the address on this order so your rider can navigate to it.</p>
              <div className="help-btns">
              {!paused && chat}
                <button type="button" disabled={savingPin} onClick={() => setPinEditor((open) => !open)}>{pinEditor ? "Close map picker" : "Choose delivery pin"}</button>
                {pinEditor && <button type="button" disabled={!newPin || savingPin} onClick={savePin}>{savingPin ? "Saving…" : "Save and share pin"}</button>}
              </div>
              {pinEditor && <LocationPicker value={newPin ? [newPin.lat, newPin.lng] : null} onChange={setNewPin} />}
            </section>
          )}

          {rider && !takeaway && !closed && (
            <div className="rider-box">
              <div className="rider-head">
                <div className="rider-avatar">{(rider.name || "R")[0]}</div>
                <div>
                  <b>{rider.name}</b>
                  <p>{paused ? "Waiting for the restaurant" : inTransit ? "On the way with your order" : "Assigned to your order"}</p>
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
            {order.scheduledFor && <p><strong>Requested · {new Date(order.scheduledFor).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</strong></p>}
            {order.contactless && <p><strong>Contactless · Leave at door</strong></p>}
            {order.deliveryNote && <p>Drop-off · {order.deliveryNote}</p>}
            <h3>Order summary</h3>
            {order.status === "DELIVERED" && !paymentIssue && <>
              <div className="receipt-header"><h2>Apna Baithak Restaurant</h2>
                <p>Shop LGF 11, Arcade 1, Eldeco City, Lucknow</p>
                <p>Receipt · Order #{id.toUpperCase()}</p>
                {order.date && <p>{new Date(order.date).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>}
              </div>
              <button type="button" className="receipt-print" onClick={()=>window.print()}>Print receipt</button>
              <button className="receipt-print" type="button" onClick={event=>{
                const receipt=event.currentTarget.closest(".track-items").cloneNode(true);
                receipt.querySelectorAll("button,a").forEach(node=>node.remove());
                const lines=[...receipt.querySelectorAll("h2,p,li")].map(row=>[...row.childNodes].map(n=>n.textContent.trim()).join("  "));
                const link=document.createElement("a");
                link.download="Baithak-"+id+".txt";
                link.href="data:text/plain;charset=utf-8,"+encodeURIComponent(lines.join("\n"));
                link.click();
              }}>Download bill</button>
            </>}
            <Registration/>
            <ul className="tracking-line-items">
              {(order.items || []).map((it, i) => (
                <li key={i}><span>{it.qty ?? it.quantity ?? 1} × {it.name}{it.size && it.size !== "Regular" ? ` (${it.size})` : ""}
                  {order.status === "DELIVERED" && !paymentIssue && it.foodId && <Link className="rate-item" to={`/food/${it.foodId}`}>Rate dish →</Link>}</span>{it.price != null && <b>₹{it.price * (it.qty ?? it.quantity ?? 1)}</b>}</li>
              ))}
              {order.deliveryCharge > 0 && <li><span>Delivery charge</span><b>₹{order.deliveryCharge}</b></li>}
              {order.walletUsed > 0 && <li><span>Wallet</span><b>−₹{order.walletUsed}</b></li>}
              {order.walletCredit > 0 && order.status !== "CANCELLED" && ["COD","PAID"].includes(order.paymentStatus) && <li><span>{order.status === "DELIVERED" ? "Wallet credit" : "Wallet credit after delivery"}</span><b>+₹{order.walletCredit}</b></li>}
              {order.discount > 0 && <li><span>Discount {order.couponCode}</span><b>−₹{order.discount}</b></li>}
            </ul>
            <p className="tracking-amount"><span>Order total</span><strong>₹{order.amount}</strong></p>
            <p className="tracking-payment">{paymentIssue ? order.paymentStatus : order.cashCollected ? "Cash collected" : order.paymentStatus === "PAID" ? (order.paymentMethod === "wallet" ? "Nothing due" : "Paid online") :
              cancelled ? "Cancelled" : takeaway ? "Cash at pickup" : "Cash on delivery"}</p>
          </div>

          <div className="help-box">
            <h3>Help & Support</h3>
            <div className="help-btns">
              {!paused && chat}
              <a href="tel:+919454999442">Call restaurant</a>
              <a
                href={`https://wa.me/919454999442?text=${encodeURIComponent(`Hi Apna Baithak! Order ${order._id} help chahiye.`)}`}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp
              </a>
              {order.status==="DELIVERED" && <button onClick={()=>{setReqType("missing_item");setBotOpen(!botOpen);}}>Report an issue or rate</button>}
              {!closed && (
                <button onClick={() => setBotOpen((v) => !v)}>
                  {botOpen ? "Close requests" : "Request a change"}
                </button>
              )}
            </div>
            {botOpen && (!closed || order.status==="DELIVERED") && (
              <div className="aibot">
                <p>Changes need confirmation from the restaurant.</p>
                <div className="aibot-types">
                  {(closed ? [["missing_item","Missing item"],["wrong_item","Wrong item"],["rating","Private rating"]] : [
                    ["cancel", "Cancel order"],
                    ["remove_item", "Remove item"],
                    ["change_item", "Change item"],
                    ["other", "Other"],
                  ]).map(([v, label]) => (
                    <button
                      key={v}
                      className={reqType === v ? "active" : ""}
                      onClick={() => setReqType(v)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {closed && reqType==="rating" && [["Restaurant",stars,setStars],...(order.riderId?[["Rider",riderStars,setRiderStars]]:[])].map(([label,value,set])=><label key={label}>{label} <select value={value} onChange={e=>set(+e.target.value)}><option value={0}>Rate</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n}/5</option>)}</select></label>)}
                {closed && <label>Optional photo · Avoid personal details<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>attach(e.target.files[0])}/>{photo && "Photo ready"}</label>}
                <textarea
                  aria-label="Request details"
                  value={reqText}
                  onChange={(e) => setReqText(e.target.value)}
                  placeholder="Tell us what happened or what you need"
                  rows={2}
                />
                <button onClick={sendRequest} disabled={sending} className="send-btn">
                  {sending ? "Sending…" : "Send request ➤"}
                </button>
              </div>
            )}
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
        </aside>
      </div>
    </div>
  );
};

export default Track;
