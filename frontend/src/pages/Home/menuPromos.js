export function menuPromos(foods) {
  const ready = foods.filter((food) => food.available !== false && food.image && food._id);
  const named = (name) => ready.find((food) => food.name?.trim().toLowerCase() === name);
  return [
    [named("malai chaap"), "From the chaap menu", "View dish", "green"],
    [named("paneer tikka"), "Paneer starters", "View dish", "red"],
    [ready.find((food) => food.category === "Combo"), "Value combos", "Explore combos", "amber"],
  ].filter(([food]) => food).map(([food, label, cta, tone]) => ({
    id: food._id,
    name: food.name,
    image: food.image,
    label,
    cta,
    tone,
    to: tone === "amber" ? "/menu?category=Combo" : "/food/" + food._id,
  }));
}

