import { hasEmptyPortions } from "./dishOptions.js";
import { roadMetres } from "./roadRoute.js";

// Coordinates are { lat, lng } throughout, including the admin map.
export const validPin = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lng)
  && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

export function distanceMetres(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

const side = (a, b, p) => (b.lng - a.lng) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lng - a.lng);
const onEdge = (a, b, p) => Math.abs(side(a,b,p)) < 1e-13 &&
  (p.lat - a.lat) * (p.lat - b.lat) <= 0 && (p.lng - a.lng) * (p.lng - b.lng) <= 0;

function intersects(a,b,c,d) {
  return onEdge(a,b,c) || onEdge(a,b,d) || onEdge(c,d,a) || onEdge(c,d,b)
    || (side(a,b,c)*side(a,b,d) < 0 && side(c,d,a)*side(c,d,b) < 0);
}

export function validateZone(zone) {
  const { gate, boundary: points } = zone || {};
  if (!validPin(gate)) return "Mark the Eldeco City main gate.";
  if (!Array.isArray(points) || points.length < 3 || points.length > 200 ||
      points.some(p => !validPin(p) || distanceMetres(gate,p) > 5000))
    return "Mark 3–200 boundary points within 5 km of the main gate.";
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i+1)%n];
    if (distanceMetres(a,b) < 0.1) return "Remove duplicate points. The outline closes automatically.";
    area += side(points[0],a,b);
    for (let j = i+2; j < n; j++) {
      if (!i && j === n-1) continue;
      if (intersects(a,b,points[j],points[(j+1)%n])) return "Boundary lines cannot cross. Undo or move a point.";
    }
  }
  if (Math.abs(area) < 1e-12) return "Draw an enclosed area around Eldeco City.";
  return null;
}

function inside(points, pin) {
  let hit = false;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i+1)%points.length];
    if (onEdge(a,b,pin)) return true;
    if ((a.lat > pin.lat) !== (b.lat > pin.lat) &&
        pin.lng < a.lng + (pin.lat-a.lat)*(b.lng-a.lng)/(b.lat-a.lat)) hit = !hit;
  }
  return hit;
}

// Apply tiers to the unrounded driving distance. Only the display rounds up.
export async function deliveryZone(zone, pin, route = roadMetres) {
  if (!zone) return { area: "legacy", target: 399 };
  if (!validPin(pin)) return { area: "missing" };
  if (!validPin(zone.gate) || !Array.isArray(zone.boundary) || zone.boundary.length < 3)
    throw new Error("Invalid delivery map");
  // Skip remote requests for faraway pins. Allow for road snapping at each end.
  if (distanceMetres(zone.gate, pin) > 5400) return { area: "outside" };
  const distance = await route(zone.gate, pin);
  if (distance === null) return { area: "unreachable" };
  if (!Number.isFinite(distance) || distance < 0) throw new Error("Invalid driving distance");
  const road = { metres: Math.ceil(distance), distanceBasis: "road" };
  if (distance > 5000) return { area: "outside", ...road };
  const city = inside(zone.boundary, pin);
  const target = city ? 100 : distance <= 1000 ? 200 : distance <= 2000 ? 300 : distance <= 3000 ? 400 : 500;
  return { area: city ? "eldeco" : "nearby", target, ...road };
}

export function menuPrice(food, size) {
  if (!food?.available) return null;
  if (hasEmptyPortions(food)) return size === "Regular" ? food.price : null;
  if (food.isPizza) {
    if (size === "Small") return food.halfPrice ?? Math.round(food.price / 2);
    if (size === "Regular") return food.fullPrice ?? food.price;
  } else if (food.halfPrice != null && food.fullPrice != null) {
    if (size === "Half") return food.halfPrice;
    if (size === "Full") return food.fullPrice;
  } else if (size === "Regular") return food.price;
  return null;
}

export function giftLine(food, size, limit, minimum = 0, inclusive = false) {
  const price = menuPrice(food, size);
  if (!Number.isFinite(price) || price <= 0 || price < minimum || (inclusive ? price > limit : price >= limit)) return null;
  return { foodId: String(food._id), name: food.name + " (Free gift)", size, qty: 1, price: 0, isGift: true };
}
