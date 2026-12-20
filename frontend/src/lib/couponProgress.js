export const money = n => "₹" + Number(n.toFixed(2));

export function budget(offer, subtotal = 0) {
  const extra = offer.repeatEvery ? Math.max(0, Math.floor((subtotal - offer.minOrder) / offer.repeatEvery)) : 0;
  return Number((offer.value + extra * (offer.repeatValue || 0)).toFixed(2));
}

export function benefit(offer, subtotal) {
  if (offer.type === "gift") return money(budget(offer, subtotal)) + " for free items";
  const cap = offer.maxDiscount || Infinity;
  if (offer.type === "percent") {
    const label = offer.value + "% off" + (offer.maxDiscount ? " up to ₹" + cap : "");
    if (subtotal === undefined) return label;
    const base = Math.max(subtotal, offer.minOrder || 0);
    return label + " · " + money(Math.min(base, cap, Math.round(base * offer.value / 100))) + " savings";
  }
  return money(Math.min(offer.value, cap, subtotal === undefined ? Infinity : Math.max(subtotal, offer.minOrder || 0))) + " off";
}

export function milestones(offers, subtotal) {
  const active = offers.filter(o => !o.expiresAt || Date.parse(o.expiresAt) > Date.now());
  const next = active.filter(o => o.minOrder > subtotal).sort((a,b) => a.minOrder - b.minOrder);
  const unlocked = active.filter(o => !(o.minOrder > subtotal)).sort((a,b) => b.minOrder - a.minOrder);
  for (const o of unlocked) {
    if (o.type !== "gift" || !o.repeatEvery) continue;
    const target = o.minOrder + (1 + Math.floor((subtotal - o.minOrder) / o.repeatEvery)) * o.repeatEvery;
    next.push({...o, minOrder: target, value: budget(o, target), repeatEvery:0});
  }
  next.sort((a,b) => a.minOrder - b.minOrder);
  return { next, unlocked };
}
