import { CircleMarker, MapContainer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import MapBasemap from "../../components/MapBasemap/MapBasemap";
import { RESTAURANT_DIRECTIONS_URL } from "../../lib/restaurantLocation";

const pin = new URL(RESTAURANT_DIRECTIONS_URL).searchParams.get("destination").split(",").map(Number);

export default function RestaurantMap() {
  return (
    <MapContainer className="contact-map" center={pin} zoom={16} scrollWheelZoom={false}
      aria-label="Restaurant map" attributionControl>
      <MapBasemap />
      <CircleMarker center={pin} radius={10} pathOptions={{ color: "#fff", fillColor: "#c94113", fillOpacity: 1, weight: 3 }}>
        <Tooltip direction="top" offset={[0, -12]} permanent>Apna Baithak</Tooltip>
      </CircleMarker>
    </MapContainer>
  );
}
