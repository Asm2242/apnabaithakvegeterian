// Keep history bounded without losing open work or today's completed trips.
export async function dispatchWindow(model, scope, limit, now = Date.now()) {
  const recent = await model.find(scope).sort({ date: -1, _id: -1 }).limit(limit);
  if (recent.length < limit) return recent;
  const offset = 330 * 60000;
  const midnight = new Date(Math.floor((now + offset) / 86400000) * 86400000 - offset);
  const extra = await model.find({
    ...scope,
    _id: { $nin: recent.map(order => order._id) },
    paymentStatus: { $in: ["COD", "PAID"] },
    $or: [
      { status: { $in: ["PLACED", "CONFIRMED", "PREPARING", "READY", "OUT_FOR_DELIVERY"] } },
      { status: "DELIVERED", "statusTimes.DELIVERED": { $gte: midnight } },
    ],
  }).sort({ date: -1, _id: -1 });
  return recent.concat(extra);
}
