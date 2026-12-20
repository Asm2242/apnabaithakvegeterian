import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./LiveMap.css";
import MapBasemap from "../MapBasemap/MapBasemap";
import { getRoadRoute } from "../../lib/route";
import PropTypes from "prop-types";

// eslint-disable-next-line react-refresh/only-export-components
export const SHOP = { lat: 26.9382982, lng: 80.9129917, name: "Apna Baithak, Eldeco City" };

// Google-Maps-style teardrop pins (no image assets needed)
const makePin = (emoji, bg) =>
  L.divIcon({
    className: "gm-pin",
    html: `<div class="gm-pin-body" style="background:${bg}"><span>${emoji}</span></div>`,
    iconSize: [34, 46],
    iconAnchor: [17, 44],
    popupAnchor: [0, -42],
  });

const shopIcon = makePin("🍽️", "linear-gradient(135deg,#FF8F00,#E65100)");
const homeIcon = makePin("🏠", "linear-gradient(135deg,#EF5350,#B71C1C)");

const riderIcon = L.divIcon({
  className: "gm-rider",
  html: `<div class="gm-rider-body"><div class="gm-rider-pulse"></div><span>🛵</span></div>`,
  iconSize: [46, 46],
  iconAnchor: [23, 23],
  popupAnchor: [0, -26],
});

const shopPos = [SHOP.lat, SHOP.lng];

// Preserve a customer's manual pan and zoom across rider GPS updates.
const FollowRoute = ({ riderPos, custPos, route }) => {
  const map = useMap();
  const [manual, setManual] = useState(false);
  useEffect(() => {
    const pause = () => setManual(true);
    map.on("dragstart", pause);
    map.on("zoomstart", pause);
    return () => {
      map.off("dragstart", pause);
      map.off("zoomstart", pause);
    };
  }, [map]);
  useEffect(() => {
    if (manual) return;
    const points = [riderPos || shopPos, ...(route?.coords || []), custPos].filter(Boolean);
    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [44, 52], maxZoom: points.length === 1 ? 15 : 17, animate: false });
    // Leaflet emits zoomstart even when fitBounds changes zoom programmatically.
    setManual(false);
  }, [map, riderPos, custPos, manual, route]);
  return manual && (
    <button className="live-recenter" type="button" onClick={() => setManual(false)}>Recenter</button>
  );
};

FollowRoute.propTypes = {
  riderPos: PropTypes.array,
  custPos: PropTypes.array,
  route: PropTypes.object,
};

// Live map: shop pin + moving rider pin + customer home pin + road route (OSM roads via OSRM)
const LiveMap = ({ rider, riderLabel, customer, live = true }) => {
  const fromLat = rider?.lat;
  const fromLng = rider?.lng;
  const toLat = customer?.lat;
  const toLng = customer?.lng;
  const riderPos = useMemo(() => Number.isFinite(fromLat) && Number.isFinite(fromLng) ? [fromLat, fromLng] : null, [fromLat, fromLng]);
  const custPos = useMemo(() => Number.isFinite(toLat) && Number.isFinite(toLng) ? [toLat, toLng] : null, [toLat, toLng]);
  const center = riderPos || custPos || shopPos;
  const [result, setResult] = useState(null);
  const destination = custPos?.join(",");
  const origin = riderPos?.join(",");

  useEffect(() => {
    if (!live || !riderPos || !custPos) return;
    const controller = new AbortController();
    getRoadRoute(riderPos, custPos, controller.signal)
      .then((route) => {
        if (!controller.signal.aborted) setResult({ origin, destination, route });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ origin, destination, route: null });
      });
    return () => controller.abort();
  }, [riderPos, custPos, live, origin, destination]);

  const route = live && result?.origin === origin && result?.destination === destination ? result?.route : null;
  const updating = live && riderPos && custPos &&
    (result?.origin !== origin || result?.destination !== destination);
  const linePath = live && riderPos && custPos ? route?.coords || [riderPos, custPos] : null;
  return (
    <div className={live ? "live-map" : "live-map paused"}>
      <MapContainer
        center={center}
        zoom={15}
        scrollWheelZoom={false}
        className="live-map-box"
      >
        <FollowRoute riderPos={riderPos} custPos={custPos} route={route} />
        <MapBasemap />
        <Marker position={shopPos} icon={shopIcon}>
          <Popup>{SHOP.name}</Popup>
        </Marker>
        {custPos && (
          <Marker position={custPos} icon={homeIcon}>
            <Popup>Delivery pin</Popup>
          </Marker>
        )}
        {riderPos && (
          <>
            <Marker position={riderPos} icon={riderIcon}>
              <Popup>
                {rider.name || "Rider"} · {live ? "Live location" : "Last known location"}
                {rider.updatedAt ? <br /> : null}
                {rider.updatedAt
                  ? new Date(rider.updatedAt).toLocaleTimeString("en-IN")
                  : ""}
              </Popup>
            </Marker>
            {/* Road route or a dashed point-to-point fallback. */}
            {linePath && (
              <>
                <Polyline
                  positions={linePath}
                  pathOptions={{ color: "#ffffff", weight: 10, opacity: 0.9 }}
                />
                <Polyline
                  positions={linePath}
                  pathOptions={{ color: "#1A73E8", weight: 5, opacity: 0.95, dashArray: route ? "" : "6 9" }}
                />
              </>
            )}
          </>
        )}

      </MapContainer>
      {linePath && (
        <div className="route-eta">
          {route
            ? `${(route.distance / 1000).toFixed(1)} km · ~${Math.max(1, Math.round(route.duration / 60))} min drive`
            : updating ? "Finding road route…" : "Dashed line · direct distance only"}
        </div>
      )}
      {!custPos && (
        <div className="live-map-notice">
          Add your delivery pin to show the route.
        </div>
      )}
      {riderLabel && <p className="live-caption">{riderLabel}</p>}
    </div>
  );
};

LiveMap.propTypes = {
  live: PropTypes.bool,
  rider: PropTypes.object,
  riderLabel: PropTypes.string,
  customer: PropTypes.object,
};

export default LiveMap;
