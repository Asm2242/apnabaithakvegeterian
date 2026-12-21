import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getRoadRoute } from "./lib/route";
import Icon from "./Icon";
import MapBasemap from "./MapBasemap";

const RESTAURANT = [26.9381402, 80.9129123];
const restaurantAddress = "Apna Baithak Vegetarian Restaurant, Eldeco City, Lucknow";
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

const marker = (symbol, style) => L.divIcon({
  className: `rider-map-marker ${style}`, html: symbol, iconSize: [32, 32], iconAnchor: [16, 16],
});
const restaurantMarker = marker("P", "pickup");
const dropMarker = marker("D", "drop");
const riderMarker = marker('<span aria-hidden="true"></span>', "location");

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

const FitRoute = ({ origin, destination, path }) => {
  const map = useMap();
  useEffect(() => {
    if (origin) {
      map.fitBounds([origin, destination, ...(path || [])], { padding: [32, 32], maxZoom: 16 });
    } else {
      map.setView(destination, 15);
    }
  }, [map, origin, destination, path]);
  return null;
};

function RoutePreview({ pickup, destination, livePos }) {
  const [finding, setFinding] = useState(false);
  const [route, setRoute] = useState(null);
  // Snap the route request to about 100 m so small GPS changes don't churn routes.
  const fromLat = livePos ? Number(livePos[0].toFixed(3)) : null;
  const fromLng = livePos ? Number(livePos[1].toFixed(3)) : null;
  const [toLat, toLng] = destination;
  const routeOrigin = useMemo(() => fromLat != null ? [fromLat, fromLng] : null, [fromLat, fromLng]);
  const routeDestination = useMemo(() => [toLat, toLng], [toLat, toLng]);

  useEffect(() => {
    setRoute(null);
    setFinding(Boolean(routeOrigin));
    if (!routeOrigin) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); setFinding(false); }, 10000);
    getRoadRoute(routeOrigin, routeDestination, controller.signal).then((result) => {
      if (!controller.signal.aborted) setRoute(result);
    }).catch(() => {}).finally(() => {
      clearTimeout(timeout);
      if (!controller.signal.aborted) setFinding(false);
    });
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [routeOrigin, routeDestination]);

  const routeLabel = route && `${(route.distance / 1000).toFixed(1)} km · about ${Math.max(1, Math.round(route.duration / 60))} min`;
  return (
    <div className="rider-route">
      <MapContainer center={routeDestination} zoom={15} scrollWheelZoom={false}>
        <FitRoute origin={routeOrigin} destination={routeDestination} path={route?.coords} />
        <MapBasemap />
        <Marker position={routeDestination} icon={pickup ? restaurantMarker : dropMarker}>
          <Popup>{pickup ? "Pickup at Apna Baithak" : "Customer drop-off"}</Popup>
        </Marker>
        {livePos && <Marker position={livePos} icon={riderMarker}><Popup>Your last shared location</Popup></Marker>}
        {route && <Polyline positions={route.coords} pathOptions={{ color: "#1463db", weight: 5 }} />}
      </MapContainer>
      <p>{routeLabel || (finding ? "Finding a road route…" : livePos ? "Route estimate unavailable. Open Maps for directions." : "Go on duty and share GPS to see a route estimate.")}</p>
    </div>
  );
}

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
          {showMap && mapPin && <RoutePreview pickup={!onRoad} destination={mapPin} livePos={livePos} />}
          {order.scheduledFor && <p><strong>Requested · {new Date(order.scheduledFor).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</strong></p>}
            {order.contactless && <p><strong>Contactless · Leave at door</strong></p>}
            {order.deliveryNote && <p>Drop-off · {order.deliveryNote}</p>}
            {onRoad && !drop && <p className="delivery-note">No pin was shared. Use the address or call the customer.</p>}
          {(order.items?.length > 0 || order.notes) && (
            <details className="delivery-items">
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
          {order.status === "READY" && <button className="rider-button rider-button-primary" type="button" onClick={() => onStatus(order, "OUT_FOR_DELIVERY")} disabled={busy}>Confirm pickup</button>}
          {onRoad && <button className="rider-button rider-button-primary" type="button" onClick={() => onStatus(order, "DELIVERED")} disabled={busy || cashDue || !!order.riderIssue}>{order.riderIssue ? "Awaiting admin" : cashDue ? "Payment required" : "Mark delivered"}</button>}
        </div>
      )}
    </article>
  );
}
