import { useEffect, useState } from "react";
import { useMap } from "react-leaflet";
import "./MapBasemap.css";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const ATTRIBUTION =
  '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export default function MapBasemap() {
  const map = useMap();
  const [state, setState] = useState("loading");

  useEffect(() => {
    let disposed = false;
    let layer;
    const timeout = setTimeout(() => {
      if (!disposed) setState("unavailable");
    }, 15000);

    Promise.all([import("@maplibre/maplibre-gl-leaflet"), import("maplibre-gl/dist/maplibre-gl.css")])
      .then(([{ maplibreGL }]) => {
        if (disposed) return;
        const probe = document.createElement("canvas").getContext("webgl2");
        if (!probe) throw new Error("WebGL 2 unavailable");
        probe.getExtension("WEBGL_lose_context")?.loseContext();
        layer = maplibreGL({ style: STYLE_URL, attributionControl: { customAttribution: ATTRIBUTION } });
        try {
          layer.addTo(map);
        } catch (error) {
          // Leaflet registers the layer before the WebGL renderer is created.
          if (!layer.getMaplibreMap()) layer.onRemove = () => layer.getContainer()?.remove();
          if (map.hasLayer(layer)) map.removeLayer(layer);
          throw error;
        }
        const renderer = layer.getMaplibreMap();
        renderer.once("load", () => {
          if (disposed) return;
          clearTimeout(timeout);
          setState("ready");
        });
      })
      .catch(() => {
        if (disposed) return;
        clearTimeout(timeout);
        setState("unavailable");
      });

    return () => {
      disposed = true;
      clearTimeout(timeout);
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    };
  }, [map]);

  if (state === "ready") return null;
  return (
    <p className="map-basemap-status" role="status">
      {state === "loading" ? "Loading the street map…" : "Street map unavailable. You can still use your GPS location."}
    </p>
  );
}
