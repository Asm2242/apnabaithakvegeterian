import User from "../models/userModel.js";

// Remove only the servings committed to this order. A concurrent add on
// another device survives because subtraction happens inside MongoDB.
export function cartConsumption(lines) {
  const counts = new Map();
  for (const line of lines) {
    const key = `${line.foodId}__${line.size}`;
    if (!/^[a-f0-9]{24}__[A-Za-z0-9 +()\-]{1,60}$/i.test(key) || !Number.isSafeInteger(line.qty) || line.qty < 1) continue;
    counts.set(key, (counts.get(key) || 0) + line.qty);
  }
  return Object.fromEntries([...counts].map(([key,qty]) => {
    const path = `cartData.${key}`;
    return [path, { $max: [0, { $subtract: [{ $ifNull: [`$${path}`, 0] }, qty] }] }];
  }));
}

export async function consumeCart(userId, lines) {
  const fields = cartConsumption(lines);
  if (!Object.keys(fields).length) return;
  await User.updateOne({ _id: userId }, [{ $set: fields }]);
}
