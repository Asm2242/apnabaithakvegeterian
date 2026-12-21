// Rotate an available featured meal once per calendar day in Lucknow.
export function dailyMeal(foods, now = Date.now()) {
  const meals = foods.filter(f => f.available !== false && ["Thali", "Combo", "Breakfast", "Paratha & Roti", "Dal & Sabzi"].includes(f.category));
  const featured = meals.filter(f => f.bestSeller && !/roti|naan/i.test(f.name));
  const pool = featured.length ? featured : meals;
  if (!pool.length) return null;
  const day = Math.floor((now + 330 * 60000) / 86400000);
  return pool[day % pool.length];
}

export function homePicks(foods, sales, orders) {
  const available = foods.filter(f => f.available !== false);
  const byId = new Map(available.map(f => [String(f._id), f]));
  const resolve = ids => Array.from(new Set(ids), id => byId.get(String(id))).filter(Boolean);
  const purchased = [...orders]
    .filter(o => o.status === "DELIVERED" && (o.paymentStatus === "PAID" || (o.paymentStatus === "COD" && o.cashCollected)))
    .sort((a,b) => new Date(b.date) - new Date(a.date))
    .flatMap(o => (o.items || []).filter(i => !i.isGift && i.price > 0).map(i => String(i.foodId || i._id)));
  const budget = available.filter(f => ["Breakfast","Maggi","Sandwich","Burger","Paratha & Roti","Chinese","Snacks","Thali","Combo"].includes(f.category)
    && !/^(butter |tawa )?(roti|naan)$/i.test(f.name) && (f.halfPrice ?? f.price) <= 100);
  const first = new Map();
  for (const food of budget) if (!first.has(food.category) || food.bestSeller) first.set(food.category,food);
  return {
    repeat: resolve(purchased).slice(0,4),
    best: resolve(sales).slice(0,8),
    budget: [...new Set([...first.values(), ...budget])].slice(0,8),
  };
}
