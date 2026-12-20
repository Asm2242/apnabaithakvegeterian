export const FRIDGE = "Drinks & Dairy";
export const groups = ["All", "Cold drinks", "Milk", "Dahi & Rabdi", "Water"];
export function fridgeGroup(item) {
  if (item.category !== FRIDGE) return "";
  if (/kinley|water/i.test(item.name)) return "Water";
  if (/dahi|curd|rab[dr]i/i.test(item.name)) return "Dahi & Rabdi";
  if (/milk|taaza|amul gold/i.test(item.name)) return "Milk";
  return "Cold drinks";
}
