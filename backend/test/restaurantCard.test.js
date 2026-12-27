import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import mongoose from "mongoose";
import Food from "../models/foodModel.js";
import { installRestaurantCard, planCard, revision } from "../seed/installRestaurantCard.js";
import { menuView } from "../utils/dishOptions.js";
import { menuPrice } from "../utils/delivery.js";
import { portionPrice } from "../../frontend/src/lib/portions.js";
import { fridgeGroup, isWaterJar } from "../../frontend/src/lib/fridge.js";
import { indexFoodSearch, scoreFoodSearch } from "../../frontend/src/lib/foodSearch.js";

const before = JSON.parse(readFileSync(new URL("./dec27-baseline.json",import.meta.url)))
  .map(([_id,name,category,price,halfPrice,fullPrice,isPizza]) =>
    ({ _id,name,category,price,halfPrice,fullPrice,isPizza,available:true,image:"old.jpg",description:"old" }));
const preserved = before.filter(f => ["Drinks & Dairy","Combo"].includes(f.category) || f.name.endsWith(" Chaap"));
const ops = planCard(before);
const items = new Map(before.map(f=>[f._id,{...f}]));
for (const { updateOne,insertOne } of ops) {
  if (updateOne) {
    const food = items.get(updateOne.filter._id);
    assert.equal(food.name,updateOne.filter.name);
    Object.assign(food,updateOne.update.$set);
  } else {
    const f = insertOne.document.toObject();
    items.set(String(f._id), f);
  }
}
const live = [...items.values()].filter(f=>!f.archived);
const byName = name => live.find(f=>f.name===name);

test("only the reviewed restaurant catalogue is eligible for the one-time change",()=>{
  assert.throws(()=>planCard(before.slice(1)), /catalogue changed/);
  assert.throws(()=>planCard(before.map((x,i)=>i?x:{...x,price:1})), /catalogue changed/);
  assert.throws(()=>planCard(live), /catalogue changed/);
  assert.equal(live.length,122);
  assert.equal(new Set(live.map(f=>f.name)).size,122);
  assert.equal(preserved.length,23);
  for (const old of preserved) assert.deepEqual(items.get(old._id),old);
  assert.equal([...items.values()].filter(f=>f.archived && !f.available).length,10);
});

test("menu, portions and checkout agree for all dishes, including handwritten corrections",()=>{
  for (const f of live) {
    for (const key of ["Regular","Half","Full","Small"]) {
      assert.equal(menuPrice(f,key),portionPrice(menuView(f),key),f.name+" "+key);
    }
    assert.ok(f.price>0 && (!f.fullPrice || f.fullPrice>f.halfPrice));
  }
  for (const [name,small,large] of [["Chilli Paneer",100,190],["Onion Pizza",150,280],["Paneer Pizza",180,220]]) {
    const f = byName(name);
    assert.equal(menuPrice(f,f.isPizza?"Small":"Half"),small);
    assert.equal(menuPrice(f,f.isPizza?"Regular":"Full"),large);
  }
  assert.equal(byName("Paneer Burger").price,90);
  assert.equal(byName("Kebab Tikki").serving,"2 pcs");
  assert.equal(live.filter(f=>f.name.endsWith("Momos") && f.serving==="12 pcs").length,6);
  for(const name of ["Steam Veg Momos","French Fries","Jeera Aloo","Plain Maggi"]) {
    assert.equal(menuPrice(byName(name),"Half"),null);
    assert.equal(menuPrice(byName(name),"Full"),null);
  }
  const jar=byName("RO Water Jar · 20 L");
  assert.ok(isWaterJar(jar));
  assert.equal(menuPrice(jar,"Regular"),50);
  assert.deepEqual(live.filter(f=>fridgeGroup(f)==="Water" && !isWaterJar(f)).map(f=>f.price).sort(),[10,20,30]);
});

test("each new dish has its own WebP, preserving water jar art and custom uploads",()=>{
  const newItems = ops.filter(op=>op.insertOne).map(op=>op.insertOne.document.toObject());
  const images = new Set();
  for (const item of newItems) {
    if (isWaterJar(item)) {
      assert.equal(menuView(item).image,item.image);
      continue;
    }
    const { image } = menuView(item);
    const path = "/dishes/dec27/" + item.name.toLowerCase().replaceAll(" ","-") + ".webp";
    assert.equal(image, "https://apnabaithak.com" + path);
    const file = readFileSync(new URL("../../frontend/public" + path,import.meta.url));
    assert.equal(file.toString("ascii",8,12),"WEBP");
    images.add(image);
    assert.equal(menuView({...item,image:"custom.jpg"}).image,"custom.jpg");
    assert.equal(menuView({...item,category:"Other"}).image,item.image);
  }
  assert.equal(images.size,25);
});

test("the new dishes and water packs are searchable by local names",()=>{
  const index=indexFoodSearch(live);
  for (const [q,name] of [["इडली सांभर","Idli Sambar"],["आरओ जार २० लीटर","RO Water Jar · 20 L"],
    ["गोभी पराठा","Gobi Paratha"],["पनीर लबाबदार","Paneer Lababdar"],["किनले २ लीटर","Kinley Water · 2 L"]]) {
    assert.ok(scoreFoodSearch(index,q).has(byName(name)),q);
  }
});

// Integration tests only use a disposable loopback replica set, never MONGO_URI.
test("atomic backup, failure rollback, archive filters and idempotent restart", {skip:process.env.TEST_LOCAL_MENU_DB!=="1"}, async t=>{
  const dbName="menu_test_"+new mongoose.Types.ObjectId();
  await mongoose.connect("mongodb://127.0.0.1:28172/"+dbName+"?replicaSet=cardqa",{serverSelectionTimeoutMS:5000});
  t.after(async()=>{await Food.db.dropDatabase();await mongoose.disconnect();});
  await Food.insertMany(before);
  const history=Food.db.collection("menuRevisions");
  process.env.RENDER="true";
  process.env.RENDER_EXTERNAL_HOSTNAME="wrong-site.onrender.com";
  await installRestaurantCard();
  assert.equal(await Food.countDocuments(),106);
  process.env.RENDER_EXTERNAL_HOSTNAME="apnabaithak.onrender.com";
  const write=Food.bulkWrite.bind(Food);
  const failure=t.mock.method(Food,"bulkWrite",async (...args)=>{
    await write(...args);
    throw Error("simulated rollback");
  });
  await assert.rejects(installRestaurantCard(),/simulated rollback/);
  failure.mock.restore();
  assert.equal(await Food.collection.countDocuments(),106);
  assert.equal(await history.countDocuments(),0);
  await installRestaurantCard();
  const saved=await history.findOne({_id:revision});
  assert.equal(saved.before.length,106);
  assert.equal(await Food.countDocuments(),122);
  assert.equal((await Food.find({}).lean()).length,122);
  for (const old of preserved) assert.deepEqual(await Food.findById(old._id).lean(),saved.before.find(x=>String(x._id)===old._id));
  const hidden=before.find(f=>f.name==="Namak Para");
  assert.equal(await Food.findById(hidden._id),null);
  assert.equal(await Food.findByIdAndUpdate(hidden._id,{available:true}),null);
  assert.equal(await Food.collection.countDocuments({archived:true,available:false}),10);
  await Food.findOneAndUpdate({name:"Idli Sambar"},{price:75,available:false});
  await installRestaurantCard();
  assert.equal(await Food.countDocuments({name:"Idli Sambar",price:75,available:false}),1);
  assert.equal(await history.countDocuments(),1);
});
