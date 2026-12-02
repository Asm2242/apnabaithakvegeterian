// Road-following route via OSRM (free, no key). from/to = [lat, lng]
export async function getRoadRoute(from, to, signal) {
  const url =
    `https://router.project-osrm.org/route/v1/driving/` +
    `${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("route fetch failed");
  const data = await res.json();
  const r = data?.routes?.[0];
  if (!r || !r.geometry?.coordinates?.length) throw new Error("no route");
  return {
    coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distance: r.distance,
    duration: r.duration,
  };
}
