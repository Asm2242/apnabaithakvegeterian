// A regular portion is unchanged. Configured portions are separate cart lines.
export function portionPrice(food, choice = "Regular") {
  if (!food || typeof choice !== "string") return null;
  const [size, ...names] = choice.split(" + ");
  const prices = food.isPizza
    ? {Small:food.halfPrice ?? Math.round(food.price / 2), Regular:food.fullPrice ?? food.price}
    : food.halfPrice != null && food.fullPrice != null
      ? {Half:food.halfPrice,Full:food.fullPrice} : {Regular:food.price};
  let amount = prices[size];
  if (!Number.isFinite(amount) || new Set(names).size !== names.length) return null;
  for (const name of names) {
    const extra = food.extras?.find(e => e.name === name);
    if (!extra) return null;
    amount += extra.price;
  }
  return amount;
}

export const servingKey = (food,size,names) => [size,...(food.extras || [])
  .filter(extra => names.includes(extra.name)).map(extra => extra.name)].join(" + ");
