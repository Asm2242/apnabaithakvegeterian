import { createHash } from "node:crypto";
import Food from "../models/foodModel.js";
import { menuView } from "../utils/dishOptions.js";
import { additions, baselineHash, changes, retire } from "./restaurantCard.js";

export const revision = "restaurant-card-2026-12-27";

// Ignore changes to live stock, pictures and customisations. Never overwrite
// a different menu, a new price, or an admin's later edit on another restart.
export function planCard(before) {
  const baseline = before.map(menuView).map(f => [
    String(f._id), f.name, f.category, f.price, f.halfPrice ?? null, f.fullPrice ?? null, !!f.isPizza,
  ]).sort();
  if (before.some(f => f.archived) ||
      createHash("sha256").update(JSON.stringify(baseline)).digest("hex") !== baselineHash) {
    throw new Error("Restaurant catalogue changed. Review menu before applying this revision.");
  }
  const updates = [...changes, ...retire.map(([id, name]) => [id, name, { available:false, archived:true }])];
  const ops = updates.map(([_id, name, patch]) => ({
    updateOne: { filter: { _id, name }, update: { $set:patch } },
  }));
  for (const item of additions) {
    const document = new Food(item);
    const error = document.validateSync();
    if (error) throw error;
    ops.push({ insertOne: { document } });
  }
  return ops;
}

export async function installRestaurantCard() {
  if (process.env.RENDER !== "true" || process.env.RENDER_EXTERNAL_HOSTNAME !== "apnabaithak.onrender.com") return;
  const history = Food.db.collection("menuRevisions");
  const key = { _id: revision };
  if (await history.findOne(key, { projection:{ _id:1 } })) return;
  // Snapshot, archive and changes all succeed together or all roll back.
  // The unique revision ID also protects against two simultaneous cold starts.
  await Food.db.transaction(async session => {
    if (await history.findOne(key, { session, projection:{ _id:1 } })) return;
    const before = await Food.collection.find({}, { session }).toArray();
    const operations = planCard(before);
    await history.insertOne({ ...key, appliedAt:new Date(), before }, { session });
    const result = await Food.bulkWrite(operations, { session, ordered:true });
    if (result.matchedCount !== changes.length + retire.length ||
        result.insertedCount !== additions.length ||
        await Food.countDocuments({}).session(session) !== 122) {
      throw new Error("Incomplete menu update");
    }
  });
}
