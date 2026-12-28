import { lazy, Suspense, useState } from "react";
import Icon from "./Icon";
const RoutePreview=lazy(()=>import("./RoutePreview"));
const RESTAURANT = [26.9381402, 80.9129123];
const restaurantAddress = "Apna Baithak Vegetarian Restaurant, Eldeco City, Lucknow";
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export const formatAmount = (amount) => money.format(Number(amount) || 0);
export const isOpen = (order) => !["DELIVERED", "CANCELLED"].includes(order.status);
export const hasCashDue = (order) => order.status !== "CANCELLED" &&
  order.paymentMethod === "cod" && order.paymentStatus !== "PAID" && !order.cashCollected;

const getAddress = (order) => {
  if (typeof order.address === "string") return order.address.trim();
  const { street, city, zipcode } = order.address || {};
  return [street, city, zipcode].filter(Boolean).join(", ");
};

const getDrop = (order) => {
  const { lat, lng } = order;
  return (lat !== 0 || lng !== 0) && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
};

const phoneLink = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  return `tel:+${digits.length === 10 ? "91" + digits : digits}`;
};

const formatTime = (date) => {
  const value = new Date(date);
  return date && !Number.isNaN(value.getTime()) ? time.format(value) : "";
};

const stages = {
  PLACED: "Waiting for kitchen",
  CONFIRMED: "Kitchen confirmed",
  PREPARING: "Preparing",
  READY: "Ready for pickup",
  OUT_FOR_DELIVERY: "En route",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export default function DeliveryCard({ order, livePos, busy, onStatus, onCash, onQr }) {
  const [showMap, setShowMap] = useState(false);
  const open = isOpen(order);
  const onRoad = order.status === "OUT_FOR_DELIVERY";
  const canCollect = (onRoad || order.status === "DELIVERED") && hasCashDue(order);
  const cashDue = hasCashDue(order);
  const canUseQr = canCollect || (onRoad && order.paymentMethod !== "cod" && order.paymentStatus !== "PAID");
  const address = getAddress(order);
  const drop = getDrop(order);
  const mapPin = onRoad ? drop : RESTAURANT;
  const destination = onRoad ? (drop?.join(",") || address) : RESTAURANT.join(",");
  const mapsUrl = destination && `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: "1", destination, travelmode: "driving",
  })}`;
  const phone = phoneLink(order.phone);
  const itemCount = (order.items || []).reduce((count, item) => count + (Number(item.qty ?? item.quantity) || 0), 0);
  const payment = order.cashCollected ? "Cash collected" : order.paymentStatus === "PAID" ? "Paid" : cashDue ? "Cash due" : order.paymentStatus;
  const placed = formatTime(order.date);

  return (
    <article className={`delivery-card${open ? "" : " delivery-card-closed"}`} aria-label={`Order ${order._id.slice(-6).toUpperCase()}`}>
      <header className="delivery-card-header">
        <div>
          <p className="delivery-ref">#{order._id.slice(-6).toUpperCase()}{placed && ` · ${placed}`}</p>
          <h3>{open && !onRoad ? "Apna Baithak" : order.customerName || "Customer"}</h3>
        </div>
        <span className={`delivery-stage ${order.status.toLowerCase()}`}>{stages[order.status] || order.status.replaceAll("_", " ")}</span>
      </header>

      {open && (
        <div className="delivery-stops">
          {!onRoad && <div><span>Pickup</span><p>{restaurantAddress}</p></div>}
          <div><span>Drop-off{order.customerName && !onRoad ? ` · ${order.customerName}` : ""}</span><p>{address || "Address unavailable"}</p>
          {Number.isFinite(order.address?.gateMetres) && <p>{order.address.deliveryArea === "eldeco" ? "Inside Eldeco City" : "Outside Eldeco City"} · {order.address.gateMetres} m {order.address.distanceBasis === "road" ? "by road " : ""}from main gate</p>}
            {order.landmark && <small>Landmark: {order.landmark}</small>}
          </div>
        </div>
      )}

      <div className="delivery-payment">
        <div><span>{payment}</span><strong>{formatAmount(order.amount)}</strong></div>
        {itemCount > 0 && <span>{itemCount} {itemCount === 1 ? "item" : "items"}</span>}
      </div>

      {open && (
        <>
          <div className="delivery-shortcuts">
            {mapsUrl && <a className="rider-button" href={mapsUrl} target="_blank" rel="noreferrer"><Icon name="navigate" />{onRoad ? "Navigate to customer" : "Navigate to pickup"}</a>}
            {phone && <a className="rider-button rider-button-secondary" href={phone}><Icon name="phone" />Call customer</a>}
            {mapPin && <button className="rider-button rider-button-secondary" type="button" aria-expanded={showMap} onClick={() => setShowMap((visible) => !visible)}><Icon name="map" />{showMap ? "Hide map" : "Preview map"}</button>}
          </div>
          {showMap && mapPin && <Suspense fallback={<p>Loading map…</p>}><RoutePreview pickup={!onRoad} destination={mapPin} livePos={livePos} /></Suspense>}
          {order.scheduledFor && <p><strong>Requested · {new Date(order.scheduledFor).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</strong></p>}
            {order.contactless && <p><strong>Contactless · Leave at door</strong></p>}
            {order.deliveryNote && <p>Drop-off · {order.deliveryNote}</p>}
            {onRoad && !drop && <p className="delivery-note">No pin was shared. Use the address or call the customer.</p>}
          {(order.items?.length > 0 || order.notes) && (
            <details open className="delivery-items">
              <summary>Order items and notes</summary>
              <ul>{(order.items || []).map((item, i) => (
                <li key={`${item.foodId || item.name}-${item.size}-${i}`}>
                  <span>{item.name}{item.size ? ` (${item.size})` : ""}</span><strong>× {item.qty ?? item.quantity}</strong>
                </li>
              ))}</ul>
              {order.notes && <p>{order.notes}</p>}
            </details>
          )}
        </>
      )}

      {(order.status === "READY" || onRoad || canCollect) && (
        <div className="delivery-next">
          {canCollect && <button className="rider-button rider-button-secondary" type="button" onClick={() => onCash(order)} disabled={busy}>Cash received</button>}
          {canUseQr && <button className="rider-button rider-button-secondary" type="button" onClick={() => onQr(order)} disabled={busy}>Payment QR</button>}
          {order.status === "READY" && <button className="rider-button rider-button-primary" type="button" onClick={() => onStatus(order, "OUT_FOR_DELIVERY")} disabled={busy}>Order Picked Up</button>}
          {onRoad && (order.statusTimes?.REACHED ? <strong role="status">Arrival shared</strong> :
            <button className="rider-button rider-button-secondary" type="button" disabled={busy || !!order.riderIssue} onClick={()=>onStatus(order,"REACHED")}>Reached Location</button>)}
          {onRoad && <button className="rider-button rider-button-primary" type="button" onClick={() => onStatus(order, "DELIVERED")} disabled={busy || cashDue || !!order.riderIssue}>{order.riderIssue ? "Awaiting admin" : cashDue ? "Payment required" : "Mark delivered"}</button>}
        </div>
      )}
    </article>
  );
}
