export const FRIDGE = "Drinks & Dairy";
export const isWaterJar = item => item.category === FRIDGE && /water jar/i.test(item.name);
export const groups = ["All", "Cold drinks", "Milk", "Dahi & Rabdi", "Water"];
export function fridgeGroup(item) {
  if (item.category !== FRIDGE) return "";
  if (/kinley|water/i.test(item.name)) return "Water";
  if (/dahi|curd|rab[dr]i/i.test(item.name)) return "Dahi & Rabdi";
  if (/milk|taaza|amul gold/i.test(item.name)) return "Milk";
  return "Cold drinks";
}

// Compare packs by volume or weight, never change what the store charges.
export function packRate(name, price) {
  const match = name.match(/·\s*(\d+(?:\.\d+)?)\s*(ml|l|g)$/i);
  if (!match || !Number(match[1]) || !(price>0)) return "";
  const unit = match[2].toLowerCase();
  const rate = price * (unit === "ml" ? 1000 : unit === "g" ? 100 : 1) / Number(match[1]);
  return "₹" + Number(rate.toFixed(2)) + (unit === "g" ? " / 100 g" : " / litre");
}
