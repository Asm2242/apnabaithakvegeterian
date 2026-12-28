// Bulk catalogue changes are price-only, atomic, and intentionally do not send
// customer push notifications. The normal single-dish editor is unchanged.
export class PriceBatchError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const keysEqual = (v, keys) => v !== null && typeof v === "object" &&
  !Array.isArray(v) && Object.keys(v).length === keys.length &&
  keys.every(k => Object.hasOwn(v,k));
const PRICE_KEYS = ["price","halfPrice","fullPrice","isPizza"];
const validMoney = n => Number.isFinite(n) && n >= 0 && n <= 100000 &&
  Math.abs(n * 100 - Math.round(n * 100)) < 1e-7;
const same = (a,b) => PRICE_KEYS.every(k => a[k] === b[k]);
export function priceSnapshot(food) {
  const empty = !food.isPizza && food.price > 0 && food.halfPrice === 0 && food.fullPrice === 0;
  return { price:food.price, halfPrice:empty ? null : food.halfPrice ?? null,
    fullPrice:empty ? null : food.fullPrice ?? null, isPizza:food.isPizza === true };
}
function validSnapshot(v, target) {
  if (!keysEqual(v,PRICE_KEYS) || typeof v.isPizza !== "boolean" || !validMoney(v.price) || (target && v.price <= 0)) return false;
  if (v.halfPrice === null && v.fullPrice === null) return !v.isPizza;
  if (!validMoney(v.halfPrice) || !validMoney(v.fullPrice)) return false;
  return !target || (v.price === v.halfPrice && v.halfPrice > 0 && v.fullPrice >= v.halfPrice);
}
export function validatePriceBatch(updates) {
  if (!Array.isArray(updates) || !updates.length || updates.length > 150)
    throw new PriceBatchError("Supply 1–150 price updates.");
  const ids = new Set();
  return updates.map((row,i) => {
    const invalid = () => new PriceBatchError("Invalid price update at row " + (i+1) + ".");
    if (!keysEqual(row,["id","name","expected","next"]) ||
        typeof row.id !== "string" || !/^[a-f0-9]{24}$/.test(row.id) || ids.has(row.id) ||
        typeof row.name !== "string" || !row.name.trim() || row.name.length > 200 ||
        !validSnapshot(row.expected,false) || !validSnapshot(row.next,true) ||
        row.expected.isPizza !== row.next.isPizza || same(row.expected,row.next))
      throw invalid();
    ids.add(row.id);
    return { id:row.id,name:row.name,expected:{...row.expected},next:{...row.next} };
  });
}
// Mongoose transaction retries transient write conflicts. Each retry re-reads
// the expected prices, so a concurrent edit cannot be silently overwritten.
export async function applyPriceBatch(Food, input) {
  const rows = validatePriceBatch(input);
  return Food.db.transaction(async session => {
    const foods = await Food.find({_id:{$in:rows.map(r=>r.id)},archived:{$ne:true}})
      .session(session).lean();
    const byId = new Map(foods.map(food=>[String(food._id),food]));
    for (const r of rows) {
      const food = byId.get(r.id);
      if (!food || food.name !== r.name || !same(priceSnapshot(food),r.expected))
        throw new PriceBatchError("Catalogue changed: " + r.name + ". Refresh and prepare a new batch.",409);
    }
    const result = await Food.bulkWrite(rows.map(r=>({updateOne:{
      filter:{_id:r.id,archived:{$ne:true}},
      update:{$set:{price:r.next.price,halfPrice:r.next.halfPrice,fullPrice:r.next.fullPrice}},
      upsert:false
    }})),{session,ordered:true});
    if (result.matchedCount !== rows.length || result.modifiedCount !== rows.length)
      throw new PriceBatchError("Catalogue changed during update. No batch changes saved.",409);
    return {updated:rows.length,ids:rows.map(r=>r.id)};
  });
}
