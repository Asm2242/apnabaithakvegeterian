import MapBasemap from "../MapBasemap/MapBasemap";
import { useEffect, useRef, useState } from "react";
import { MapContainer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./LocationPicker.css";
import { toast } from "react-toastify";
import PropTypes from "prop-types";
import { getPos } from "../../lib/location";

const pinIcon = L.divIcon({
  className: "lp-pin",
  html: "<div>📍</div>",
  iconSize: [36, 36],
  iconAnchor: [18, 32],
});

// tap map to move pin
const TapToSet = ({ onPick }) => {
  useMapEvents({
    click(e) {
      onPick([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
};

TapToSet.propTypes = {
  onPick: PropTypes.func.isRequired,
};

// GPS/pin badalte hi map khud focus kare
const Recenter = ({ pos }) => {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (pos && !first.current) map.setView(pos, Math.max(16, map.getZoom()), { animate: false });
    if (first.current) first.current = false;
  }, [pos, map]);
  return null;
};

Recenter.propTypes = {
  pos: PropTypes.oneOfType([PropTypes.array, PropTypes.object]),
};

// Checkout location picker: tap map / drag pin / GPS button
const LocationPicker = ({ value, onChange }) => {
  const [pos, setPos] = useState(value || null);
  const [locating, setLocating] = useState(false);
  const fallback = [26.9382982, 80.9129917]; // Eldeco City

  const gpsAttempt = useRef(0);
  useEffect(() => () => { gpsAttempt.current++; }, []);

  const pick = (p) => {
    // A delayed GPS fix must never overwrite a newer manual selection.
    gpsAttempt.current++;
    setLocating(false);
    setPos(p);
    onChange({ lat: Math.round(p[0] * 100000) / 100000, lng: Math.round(p[1] * 100000) / 100000 });
  };

  const useGps = async () => {
    const attempt = ++gpsAttempt.current;
    setLocating(true);
    try {
      const p = await getPos();
      if (attempt === gpsAttempt.current) pick([p.lat, p.lng]);
    } catch {
      if (attempt !== gpsAttempt.current) return;
      toast.error("Location not found — tap on the map");
      setLocating(false);
    }
  };

  return (
    <div className="loc-picker">
      <div className="loc-head">
        <span>Delivery pin</span>
        <button type="button" onClick={useGps} disabled={locating}>
          {locating ? "Locating…" : "Use my location"}
        </button>
      </div>
      <MapContainer center={pos || fallback} zoom={15} scrollWheelZoom={false} className="loc-map">
        <Recenter pos={pos} />
        <MapBasemap />
        <TapToSet onPick={pick} />
        {pos && (
          <Marker
            position={pos}
            icon={pinIcon}
            draggable
            eventHandlers={{ dragend: (e) => {
              const m = e.target.getLatLng();
              pick([m.lat, m.lng]);
            }}}
          />
        )}
      </MapContainer>
      <p className="loc-hint">
        {pos
          ? `Pin: ${pos[0].toFixed(5)}, ${pos[1].toFixed(5)} · Drag the pin to adjust`
          : "Tap the map at your entrance or use your current location."}
      </p>
    </div>
  );
};

LocationPicker.propTypes = {
  value: PropTypes.array,
  onChange: PropTypes.func.isRequired,
};

export default LocationPicker;

