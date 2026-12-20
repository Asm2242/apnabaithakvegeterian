import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";
import "./MapBasemap.css";

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const ATTRIBUTION =
  '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · ' + OSM;

export default function MapBasemap() {
  const map = useMap();
  const [state, setState] = useState("loading");
  const raster = state === "fallback" || state === "tiles" || state === "unavailable";

  useEffect(() => {
    if (raster) return;
    let disposed = false;
    let layer;
    const fallback = () => { if (!disposed) setState("fallback"); };
    const timeout = setTimeout(fallback, 9000);

    // Older phones and embedded browsers can still use raster tiles without WebGL.
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) {
      clearTimeout(timeout);
      fallback();
      return;
    }
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    Promise.all([import("@maplibre/maplibre-gl-leaflet"), import("maplibre-gl/dist/maplibre-gl.css")])
      .then(([{ maplibreGL }]) => {
        if (disposed) return;
        layer = maplibreGL({ style: STYLE_URL, attributionControl: { customAttribution: ATTRIBUTION } });
        try {
          layer.addTo(map);
        } catch (error) {
          if (!layer.getMaplibreMap()) layer.onRemove = () => layer.getContainer()?.remove();
          throw error;
        }
        const renderer = layer.getMaplibreMap();
        renderer.once("load", () => {
          if (disposed) return;
          clearTimeout(timeout);
          setState("ready");
        });
        renderer.once("webglcontextlost", fallback);
      })
      .catch(fallback);

    return () => {
      disposed = true;
      clearTimeout(timeout);
      if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    };
  }, [map, raster]);

  return (
    <>
      {raster && <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        attribution={OSM} eventHandlers={{
          tileload: () => setState("tiles"),
          tileerror: () => setState(previous => previous === "tiles" ? previous : "unavailable"),
        }} />}
      {state !== "ready" && state !== "tiles" &&
        <p className="map-basemap-status" role="status">
          {state === "unavailable" ? "Street map unavailable. Check your connection." : "Loading the street map…"}
        </p>}
    </>
  );
}
