import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Polyline, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { getRoadRoute } from "./lib/route";

import MapBasemap from "./MapBasemap";

const marker = (symbol, style) => L.divIcon({
  className: `rider-map-marker ${style}`, html: symbol, iconSize: [32, 32], iconAnchor: [16, 16],
});
const restaurantMarker = marker("P", "pickup");
const dropMarker = marker("D", "drop");
const riderMarker = marker('<span aria-hidden="true"></span>', "location");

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

export default function RoutePreview({ pickup, destination, livePos }) {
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
