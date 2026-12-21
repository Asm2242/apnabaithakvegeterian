// Use an OSRM-compatible driving endpoint. Only coordinates leave the server.
// Keep repeated cart/checkout lookups local and coalesce simultaneous requests.
const publicRouter = "https://router.project-osrm.org";
const recent = new Map();
let nextSlot = 0;

async function lookup(origin, destination, base) {
  // The community server allows one request per second. Bound the wait too.
  if (base === publicRouter) {
    const now = Date.now();
    const start = Math.max(now, nextSlot);
    if (start - now > 2000) throw new Error("Route service busy");
    nextSlot = start + 1050;
    if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
  }
  const response = await fetch(
    `${base}/route/v1/driving/${origin};${destination}?overview=false&steps=false&alternatives=false`,
    { signal: AbortSignal.timeout(4800), headers: { "User-Agent": "ApnaBaithak/1.0 (https://apnabaithak.com)" } }
  );
  if (!response.ok && response.status !== 400) throw new Error("Routing unavailable");
  const data = await response.json();
  if (["NoRoute", "NoSegment"].includes(data?.code)) return null;
  const distance = data?.routes?.[0]?.distance;
  if (!response.ok || data?.code !== "Ok" || !Number.isFinite(distance) || distance < 0 ||
      !Array.isArray(data.waypoints) || data.waypoints.length !== 2 ||
      data.waypoints.some(p => !Number.isFinite(p?.distance) || p.distance < 0))
    throw new Error("Invalid route response");
  // Do not accept pins snapped to a different neighbourhood.
  if (data.waypoints.some(p => p.distance > 150)) return null;
  return distance;
}

const coords = p => [p.lng.toFixed(6), p.lat.toFixed(6)].join(",");
export function roadMetres(gate, pin) {
  const base = (process.env.DELIVERY_OSRM_URL || publicRouter).replace(/\/+$/, "");
  const origin = coords(gate), destination = coords(pin);
  const key = [base, origin, destination].join("|");
  const now = Date.now();
  for (const [k, v] of recent) if (v.until <= now) recent.delete(k);
  if (recent.has(key)) return recent.get(key).request;
  if (recent.size >= 512) recent.delete(recent.keys().next().value);
  const request = lookup(origin, destination, base).catch(error => {
    recent.delete(key);
    throw error;
  });
  recent.set(key, { request, until: now + 5 * 60_000 });
  return request;
}
