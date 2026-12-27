// Keep the kitchen's order within a family. Unrecognised dishes stay visible.
const shelves = new Map([
  ["Pizza", [/onion pizza/i]],
  ["Chinese", [/noodles/i, /manchurian/i, /chilli potato/i, /fried rice/i]],
  ["Snacks", [/chaap/i, /momos?/i, /roll/i, /kebab/i]],
  ["Thali", [/special thali/i]],
  ["Combo", []],
  ["Burger", [/cheese/i, /paneer/i]],
  ["Sandwich", [/cheese/i]],
  ["Maggi", [/cheese/i]],
  ["Dal & Sabzi", [/paneer butter masala/i, /paneer/i, /mushroom/i, /dal/i, /aloo/i]],
  ["Paratha & Roti", [/paratha/i, /roti/i]],
  ["Breakfast", [/sambar/i, /patties/i, /samosa/i, /chole/i, /pakora/i]],
  ["Raita", []],
  ["Dessert", []],
  ["Chai & Coffee", [/coffee/i, /chai/i]],
  ["Drinks & Dairy", [/coca-cola/i, /sprite/i, /thums up/i, /kinley/i, /water jar/i, /taaza/i, /gold/i, /dahi/i]],
]);
const categories = [...shelves.keys()];

function family(dish) {
  const rules = shelves.get(dish.category) || [];
  const index = rules.findIndex(rule => rule.test(dish.name));
  return index < 0 ? rules.length : index;
}

export function featuredMenu(dishes, scores) {
  const order = new Map(categories.map((name, index) => [name, index]));
  for (const { category } of dishes) {
    if (!order.has(category)) order.set(category, order.size);
  }
  return [...dishes].sort((a, b) =>
    (scores.get(b) || 0) - (scores.get(a) || 0) ||
    Number(a.available === false) - Number(b.available === false) ||
    order.get(a.category) - order.get(b.category) ||
    family(a) - family(b) ||
    (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity)
  );
}
