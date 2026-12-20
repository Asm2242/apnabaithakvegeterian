import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const coords = ({ lat, lng }) => ({ lat, lng });
const empty = { gate: null, boundary: [] };
function Editor({ initial, publish }) {
  const [draft, setDraft] = useState(initial || empty);
  const [tool, setTool] = useState(initial ? "outline" : "gate");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const host = useRef(null);
  const map = useRef(null);
  const { gate, boundary } = draft;

  useEffect(() => {
    const m = L.map(host.current, { doubleClickZoom: false, scrollWheelZoom: false })
      .setView(initial?.gate || [26.9382982, 80.9129917], 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19,
    }).addTo(m);
    if (initial) m.fitBounds([initial.gate, ...initial.boundary], { padding: [25,25] });
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(host.current);
    map.current = m;
    return () => { resize.disconnect(); m.remove(); };
  }, [initial]);

  useEffect(() => {
    const m = map.current;
    const layers = L.layerGroup().addTo(m);
    function add({ latlng }) {
      if (busy) return;
      setError("");
      if (tool === "gate") {
        setDraft(d => ({ ...d, gate: coords(latlng) }));
        setTool("outline");
      } else {
        setDraft(d => ({ ...d, boundary: [...d.boundary, coords(latlng)] }));
      }
    }
    m.on("click", add);
    if (gate) {
      L.circle(gate, { radius: 5000, color: "#bd460d", fillOpacity: .045, interactive: false }).addTo(layers);
      if (boundary.length) L.polygon(boundary, { color: "#007550", fillOpacity: .22, interactive: false }).addTo(layers);
      [gate,...boundary].forEach((point,i) => {
        const icon = L.divIcon({ className: i ? "zone-dot" : "zone-gate", iconSize: i ? [16,16] : [26,26], html: i ? "" : "G" });
        const marker = L.marker(point, { icon, draggable: !busy, title: i ? "Point " + i : "Main gate" }).addTo(layers);
        marker.on("dragend", () => {
          setError("");
          const next = coords(marker.getLatLng());
          setDraft(d => i ? { ...d, boundary: d.boundary.map((p,j) => j === i-1 ? next : p) } : { ...d, gate: next });
        });
      });
    }
    return () => { m.off("click", add); layers.remove(); };
  }, [tool, gate, boundary, busy]);

  const save = async () => {
    setBusy(true);
    try { await publish(draft); }
    catch (e) { setError(e.message || "Could not save the delivery area."); }
    finally { setBusy(false); }
  };

  return <div className="zone-editor">
    <div className="zone-tools">
      <button aria-pressed={tool === "gate"} onClick={() => setTool("gate")}>1 · Main gate</button>
      <button aria-pressed={tool === "outline"} disabled={!gate} onClick={() => setTool("outline")}>2 · Eldeco boundary ({boundary.length})</button>
      <button disabled={!gate} onClick={() => map.current.fitBounds(L.latLng(gate).toBounds(10600))}>View 5 km</button>
      <button disabled={!gate} onClick={() => map.current.setView(gate,16)}>Zoom to gate</button>
    </div>
    <p>{tool === "gate" ? "Tap the exact main gate. The orange circle marks the 5 km delivery limit." : "Tap around Eldeco City in order. The green outline closes automatically. Drag any marker to adjust it."}</p>
    <div ref={host} className="zone-map" aria-label="Eldeco City delivery map" />
    {gate && <small>Main gate · {gate.lat.toFixed(6)}, {gate.lng.toFixed(6)}</small>}
    {error && <p role="alert">{error}</p>}
    <div className="zone-tools">
      <button disabled={busy || !boundary.length} onClick={() => setDraft({gate, boundary: boundary.slice(0,-1)})}>Undo point</button>
      <button disabled={busy || !boundary.length} onClick={() => setDraft({gate, boundary: []})}>Redraw</button>
      <button className="coupon-save" disabled={busy || !gate || boundary.length < 3} onClick={save}>{busy ? "Saving…" : "Save & activate"}</button>
    </div>
  </div>;
}

export default function DeliveryZone({ client }) {
  const [current, setCurrent] = useState();
  const [open, setOpen] = useState(false);
  async function load() {
    try {
      const { data } = await client.get("/api/admin/settings", { timeout: 10000 });
      if (!data.success) throw new Error();
      setCurrent(data.data.deliveryZone || null);
    } catch { setCurrent(false); }
  }
  useEffect(() => { load(); }, []);
  async function publish(value) {
    const { data } = await client.post("/api/admin/settings", { key: "deliveryZone", value }, { timeout: 10000 });
    if (!data.success || !data.data.deliveryZone) throw new Error(data.message || "Map was not saved.");
    setCurrent(data.data.deliveryZone);
    setOpen(false);
    toast.success("Delivery area and cart rewards are live");
  }
  return <section className="card zone-card">
    <div className="zone-tools">
      <h3>Delivery & free gifts</h3>
      <strong>{current === false ? "Map unavailable" : current === undefined ? "Loading…" : current ? "Active" : "Setup required"}</strong>
      <button disabled={current === undefined} onClick={() => current === false ? load() : setOpen(!open)}>{current === false ? "Retry" : open ? "Cancel editing" : current ? "Edit map" : "Set up map"}</button>
    </div>
    <p>Free delivery from ₹100 inside Eldeco City or ₹199 nearby. No delivery beyond 5 km from the main gate.</p>
    <p>One free item under ₹70 at ₹500, upgraded to under ₹120 at ₹1,000. Based on the food subtotal before coupons.</p>
    {current === null && <small>Current delivery pricing stays in effect until you save the map.</small>}
    {open && <Editor initial={current} publish={publish} />}
  </section>;
}
