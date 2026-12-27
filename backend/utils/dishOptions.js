import { additions } from "../seed/restaurantCard.js";

// Replace only the original category placeholders. An admin upload wins.
const illustratedDishes = new Map(additions
  .filter(item => item.image.startsWith("https://apnabaithak.com/categories/"))
  .map(item => [item.name, {
    category: item.category,
    placeholder: item.image,
    image: "https://apnabaithak.com/dishes/dec27/" + item.name.toLowerCase().replaceAll(" ", "-") + ".webp",
  }]));

// Keep the stored line description readable on existing receipts and kitchen tickets.
export function dishOptions(body) {
  const patch = {};
  for (const [key, limit] of Object.entries({serving:60,ingredients:600,allergens:300,spice:12})) {
    if (body[key] === undefined) continue;
    const value = body[key];
    if (typeof value !== "string" || value.length > limit) throw new Error("Check " + key);
    patch[key] = value.trim();
  }
  if (patch.spice && !["Mild","Medium","Hot","Extra hot"].includes(patch.spice)) throw new Error("Check spice level");
  if (body.prepMinutes !== undefined) {
    const minutes = body.prepMinutes === "" ? null : Number(body.prepMinutes);
    if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 240)) throw new Error("Check kitchen prep time");
    patch.prepMinutes = minutes;
  }
  if (body.extras !== undefined) {
    let list = body.extras;
    if (typeof list === "string") {
      try { list = JSON.parse(list); } catch { throw new Error("Check extras"); }
    }
    if (!Array.isArray(list) || list.length > 8) throw new Error("Choose up to 8 extras");
    const seen = new Set();
    patch.extras = list.map(option => {
      const name = typeof option?.name === "string" ? option.name.trim() : "";
      const price = option?.price;
      if (!/^[\p{L}\p{M}\p{N} &()-]{1,32}$/u.test(name) || seen.has(name.toLowerCase()) ||
          !Number.isSafeInteger(price) || price < 0 || price > 5000) throw new Error("Use unique extra names and prices from ₹0 to ₹5000");
      seen.add(name.toLowerCase());
      return {name,price};
    });
  }
  return patch;
}

export function configuredPrice(food, choice, basePrice) {
  if (typeof choice !== "string" || choice.length > 300) return null;
  const [size, ...selected] = choice.split(" + ");
  let price = basePrice(food, size);
  if (!Number.isFinite(price) || new Set(selected).size !== selected.length) return null;
  for (const name of selected) {
    const option = extrasFor(food).find(e => e.name === name);
    if (!option || !Number.isSafeInteger(option.price) || option.price < 0) return null;
    price += option.price;
  }
  return price;
}

// Explicitly saving [] in the catalogue switches off the suggested extras.
export function extrasFor(food) {
  if (Array.isArray(food.extras)) return food.extras;
  if (["Pizza","Maggi","Burger","Sandwich"].includes(food.category))
    return [{name:"Extra cheese",price:20}];
  if (/\bparatha$|^(?:plain |tawa )?roti$/i.test(food.name?.trim()))
    return [{name:"Extra butter",price:10}];
  return [];
}

// Older single-size records can have zero placeholders in both portion fields.
// The stored regular price is authoritative. Never treat placeholders as free sizes.
export function hasEmptyPortions(food) {
  return !food.isPizza && food.price > 0 && food.halfPrice === 0 && food.fullPrice === 0;
}

export function menuView(food) {
  const art = illustratedDishes.get(food.name);
  const view = {...food, ...(hasEmptyPortions(food) ? {halfPrice:null,fullPrice:null} : {}), extras:extrasFor(food)};
  if (art && food.category === art.category && food.image === art.placeholder) view.image = art.image;
  return view;
}
