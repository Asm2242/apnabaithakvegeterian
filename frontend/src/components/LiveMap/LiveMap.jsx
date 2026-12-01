import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./LiveMap.css";
import { voyagerUrl, cartoAttribution, CARTO_SUBDOMAINS } from "../../lib/mapTiles";
import { getRoadRoute } from "../../lib/route";
import PropTypes from "prop-types";

// eslint-disable-next-line react-refresh/only-export-components
export const SHOP = { lat: 26.9381402, lng: 80.9129123, name: "Apna Baithak, Eldeco City" };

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

// rider + customer hamesha ek saath: door ho to zoom OUT,
// paas aaye to khud zoom IN (har location update par)
const FitBoth = ({ riderPos, custPos }) => {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    try {
      if (riderPos && custPos) {
        const b = L.latLngBounds([riderPos, custPos]);
        if (first.current) {
          map.fitBounds(b, { padding: [50, 50] });
          first.current = false;
        } else {
          map.flyToBounds(b, { padding: [50, 50], duration: 1.2 });
        }
      } else if (riderPos || custPos) {
        map.setView(riderPos || custPos, 14);
      }
    } catch { /* ignore */ }
  }, [riderPos, custPos, map]);
  return null;
};

FitBoth.propTypes = {
  riderPos: PropTypes.array,
  custPos: PropTypes.array,
};


// Live map: shop pin + moving rider pin + customer home pin + road route (OSM roads via OSRM)
const LiveMap = ({ rider, riderLabel, customer, live = true }) => {
  const fromLat = rider?.lat;
  const fromLng = rider?.lng;
  const toLat = customer?.lat;
  const toLng = customer?.lng;
  const riderPos = useMemo(() => Number.isFinite(fromLat) && Number.isFinite(fromLng) ? [fromLat, fromLng] : null, [fromLat, fromLng]);
  const custPos = useMemo(() => Number.isFinite(toLat) && Number.isFinite(toLng) ? [toLat, toLng] : null, [toLat, toLng]);
  const shopPos = [SHOP.lat, SHOP.lng];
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

  const route = live && result?.destination === destination ? result?.route : null;
  const updating = live && riderPos && custPos &&
    (result?.origin !== origin || result?.destination !== destination);
  const linePath = live && riderPos && custPos ? route?.coords || [riderPos, custPos] : null;
  return () => { active = false; };
  }, [fromLat, fromLng, toLat, toLng]);

  const destPos = custPos;
  const linePath = route?.coords?.length ? route.coords : (riderPos && destPos ? [riderPos, destPos] : null);
  return (
    <div className="live-map">
      <MapContainer
        center={center}
        zoom={15}
        scrollWheelZoom={false}
        className="live-map-box"
      >
        <FitBoth riderPos={riderPos} custPos={custPos} />
        {/* Google-Maps-style basemap — CARTO Voyager */}
        <TileLayer
          attribution={cartoAttribution}
          url={voyagerUrl()}
          subdomains={CARTO_SUBDOMAINS}
        />
        <Marker position={shopPos} icon={shopIcon}>
          <Popup>{SHOP.name}<br />7:30 AM – 10 PM</Popup>
        </Marker>
        {custPos && (
          <Marker position={custPos} icon={homeIcon}>
            <Popup>Your home 📍 (your dropped pin)</Popup>
          </Marker>
        )}
        {riderPos && custPos && (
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
                  pathOptions={{ color: "#1A73E8", weight: 5, opacity: 0.95, dashArray: route ? undefined : "6 9" }}
                />
              </>
            )}
          </>
        )}

        {/* rider shown even when customer didn't drop a pin */}
        {riderPos && !custPos && (
          <Marker position={riderPos} icon={riderIcon}>
            <Popup>
              {rider.name || "Rider"} · {live ? "Live location" : "Last known location"}
              {rider.updatedAt ? <br /> : null}
              {rider.updatedAt
                ? new Date(rider.updatedAt).toLocaleTimeString("en-IN")
                : ""}
            </Popup>
          </Marker>
        )}
      </MapContainer>
      {linePath && (
        <div className="route-eta">
          {route
            ? `${(route.distance / 1000).toFixed(1)} km · ~${Math.max(1, Math.round(route.duration / 60))} min${updating ? " · Updating" : ""}`
            : updating ? "Finding road route…" : "Road route unavailable"}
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
