const categories = [
  { id: "chaap", name: "Chaaps", label: "Creamy, crispy & spicy", cta: "Explore chaaps", tone: "green", query: "chaap", match: f => /\bchaaps?\b/i.test(f.name ?? "") },
  { id: "combo", name: "Combos", label: "More in one meal", cta: "Explore combos", tone: "amber", category: "Combo" },
  { id: "momos", name: "Momos", label: "Steamed, fried & crispy", cta: "Explore momos", tone: "red", query: "momos", match: f => /\bmomos?\b/i.test(f.name ?? "") },
  { id: "thali", name: "Thali", label: "A complete meal", cta: "Explore thalis", tone: "saffron", category: "Thali" },
  { id: "pizza", name: "Pizza", label: "A slice for every craving", cta: "Explore pizzas", tone: "berry", category: "Pizza" },
  { id: "chinese", name: "Chinese", label: "Noodles, rice & more", cta: "Explore Chinese", tone: "jade", category: "Chinese" },
];

export function menuPromos(foods) {
  const ready = foods.filter(f => f.available !== false && f.image);
  return categories.flatMap(({ id, name, label, cta, tone, category, query, match }) => {
    const candidates = ready.filter(match ?? (f => f.category === category));
    const images = [...new Set(candidates.map(f => f.image))].slice(0, 2);
    if (!images.length) return [];
    const filter = new URLSearchParams(category ? { category } : { q: query });
    return [{ id, name, label, cta, tone, images, to: "/menu?" + filter }];
  });
}
