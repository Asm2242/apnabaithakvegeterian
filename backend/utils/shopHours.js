// Lucknow, IST (UTC+05:30). Open daily from 07:30 inclusive to 22:00 exclusive.
export function shopHours(now = new Date()) {
  const minutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  return minutes >= 450 && minutes < 1320;
}

export function orderingState(enabled, now) {
  if (!shopHours(now)) return { acceptingOrders: false, closedForHours: true };
  return { acceptingOrders: enabled !== false, closedForHours: false };
}
