import Food from "../models/foodModel.js";
import Setting from "../models/settingModel.js";

// One database item per pack. The pack remains identifiable on kitchen tickets,
// rider manifests and receipts, all of which use the stored food name.
const packs = [
  ["Coca-Cola", "250 ml", 20, "coke", "Classic cola cold drink · chilled PET bottle"],
  ["Sprite", "750 ml", 40, "sprite", "Lemon-lime cold drink · PET bottle"],
  ["Thums Up", "250 ml", 20, "thums-up", "Strong cola cold drink · chilled PET bottle"],
  ["Amul Taaza Milk", "500 ml", 31, "taaza-half", "Toned milk · blue pouch"],
  ["Amul Masti Dahi Cup", "100 g", 10, "dahi-cup", "Plain curd · single-serve cup"],
  ["Amul Rabdi", "85 g", 30, "rabdi", "Chilled dessert · single-serve cup"],
  ["Kinley Water", "500 ml", 10, "kinley", "Packaged drinking water · bottle"],
  ["Amul Gold Milk", "500 ml", 38, "gold-half", "Full cream milk · red pouch"],
  ["Coca-Cola", "750 ml", 40, "coke", "Classic cola cold drink · chilled PET bottle"],
  ["Thums Up", "750 ml", 40, "thums-up", "Strong cola cold drink · chilled PET bottle"],
  ["Sprite", "250 ml", 20, "sprite", "Lemon-lime cold drink · PET bottle"],
  ["Amul Taaza Milk", "1 L", 61, "taaza-litre", "Toned milk · blue pouch"],
  ["Amul Gold Milk", "1 L", 76, "gold-litre", "Full cream milk · red pouch"],
  ["Amul Masti Dahi Pouch", "400 g", 37, "dahi-pouch", "Plain curd · family pouch"],
  ["Kinley Water", "1 L", 20, "kinley", "Packaged drinking water · bottle"],
  ["Kinley Water", "2 L", 30, "kinley", "Packaged drinking water · bottle"],
];

export const chilledMenu = packs.map(([product, size, price, image, description], index) => ({
  name: product + " · " + size, description, price, category: "Drinks & Dairy",
  image: "https://apnabaithak.com/fridge/" + image + ".jpg",
  available: true, isVeg: true, isPizza: false, bestSeller: false, sortOrder: index + 1,
}));

// Run once on the existing restaurant service. Later edits, stock changes and
// deletions belong to the menu manager and must survive every redeployment.
export async function installChilledMenu() {
  const key = "chilledMenuInstalledV1";
  if (process.env.RENDER !== "true" || await Setting.exists({ key })) return;
  if (!await Food.exists({ _id: "6aac4b76e3287fae9f71b357" })) return;
  await Food.bulkWrite(chilledMenu.map((item, index) => ({
    updateOne: {
      filter: { name: item.name },
      update: { $setOnInsert: { ...item, _id: "6b27822220261220" + String(index).padStart(8, "0") } },
      upsert: true,
    }
  })));
  await Setting.updateOne({ key }, { $set: { value: true } }, { upsert: true });
}
