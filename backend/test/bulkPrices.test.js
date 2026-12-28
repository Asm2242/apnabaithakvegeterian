import { test } from "node:test";
import assert from "node:assert/strict";
import { applyPriceBatch, priceSnapshot, validatePriceBatch } from "../utils/bulkPrices.js";

const id = "123456789012345678901234";
const id2 = "123456789012345678901235";
const single = {price:250,halfPrice:null,fullPrice:null,isPizza:false};
const next = {price:140,halfPrice:140,fullPrice:250,isPizza:false};
const row = {id,name:"Kadai Paneer",expected:single,next};
const old2 = {price:60,halfPrice:60,fullPrice:110,isPizza:false};
const next2 = {price:70,halfPrice:70,fullPrice:110,isPizza:false};
const row2 = {id:id2,name:"Veg Noodles",expected:old2,next:next2};
const foods = [
  {_id:id,name:row.name,price:250,halfPrice:0,fullPrice:0,isPizza:false,image:"a.webp",available:false,extras:[{name:"Extra",price:10}]},
  {_id:id2,name:row2.name,...old2,image:"b.webp",available:true}
];
function fakeModel({current=foods,fail=false}={}) {
  const session={},writes=[];
  let committed=structuredClone(current);
  const model={
    db:{transaction:async cb=>{
      const draft=structuredClone(committed);
      model.draft=draft;
      const value=await cb(session);
      committed=draft;
      return value;
    }},
    find(query) {
      assert.deepEqual(query.archived,{$ne:true});
      return {session(s){assert.equal(s,session);return {lean:async()=>model.draft.filter(x=>query._id.$in.includes(x._id)&&x.archived!==true)}}};
    },
    async bulkWrite(ops,options) {
      assert.deepEqual(options,{session,ordered:true});
      writes.push(...ops);
      let matched=0;
      for(const {updateOne:op} of ops) {
        assert.equal(op.upsert,false);
        assert.deepEqual(Object.keys(op.update.$set).sort(),["fullPrice","halfPrice","price"]);
        assert.deepEqual(op.filter.archived,{$ne:true});
        const target=model.draft.find(x=>x._id===op.filter._id&&x.archived!==true);
        if(target) {Object.assign(target,op.update.$set);matched++;}
      }
      if(fail)throw Error("simulated transaction failure");
      return {matchedCount:matched,modifiedCount:matched};
    }
  };
  return {model,writes,get committed(){return committed}};
}
test("normalizes only stored legacy zero portion placeholders",()=>{
  assert.deepEqual(priceSnapshot(foods[0]),single);
  assert.deepEqual(priceSnapshot(foods[1]),old2);
});
test("price batch rejects duplicate, invalid, extra, untrusted, no-op and mismatched price data",()=>{
  for (const bad of [
    [],[row,row],[{...row,id:"bad"}],[{...row,available:true}],
    [{...row,next:{...next,price:0}}],[{...row,next:{...next,price:150}}],
    [{...row,next:{...next,fullPrice:120}}],[{...row,next:{...next,isPizza:true}}],
    [{...row,next:{...next,halfPrice:"140"}}],[{...row,next:{...next,price:140.001}}],
    [{...row,next:{...next,description:"bad"}}],[{...row,next:single}],
    [{...row,next:{...next,price:Infinity}}],Array.from({length:151},()=>row)
  ]) assert.throws(()=>validatePriceBatch(bad),/Invalid|Supply/);
});
test("updates two exact existing IDs atomically, without changing other fields",async()=>{
  const f=fakeModel();
  const result=await applyPriceBatch(f.model,[row,row2]);
  assert.deepEqual(result,{updated:2,ids:[id,id2]});
  assert.deepEqual(f.committed,[{...foods[0],price:140,halfPrice:140,fullPrice:250},{...foods[1],price:70,halfPrice:70,fullPrice:110}]);
});
test("any missing, renamed, archived or stale-price dish aborts whole batch before writes",async()=>{
  for(const current of [
    [foods[0]],
    [foods[0],{...foods[1],name:"Other"}],
    [foods[0],{...foods[1],archived:true}],
    [foods[0],{...foods[1],price:65}]
  ]) {
    const f=fakeModel({current});
    await assert.rejects(applyPriceBatch(f.model,[row,row2]),e=>e.status===409);
    assert.equal(f.writes.length,0);assert.deepEqual(f.committed,current);
  }
});
test("write failure rolls back in transaction and retry of already applied batch is rejected",async()=>{
  const fail=fakeModel({fail:true});
  await assert.rejects(applyPriceBatch(fail.model,[row,row2]),/simulated/);
  assert.deepEqual(fail.committed,foods);
  const f=fakeModel();
  await applyPriceBatch(f.model,[row,row2]);
  const saved=structuredClone(f.committed);
  await assert.rejects(applyPriceBatch(f.model,[row,row2]),e=>e.status===409);
  assert.deepEqual(f.committed,saved);
});

test("database transaction preserves non-price fields and rejects a stale batch", {skip:process.env.TEST_LOCAL_MENU_DB!=="1"}, async t=>{
  const {default:mongoose}=await import("mongoose");
  const {default:Food}=await import("../models/foodModel.js");
  const database="price_batch_test_"+new mongoose.Types.ObjectId();
  await mongoose.connect("mongodb://127.0.0.1:28172/"+database+"?replicaSet=cardqa",{serverSelectionTimeoutMS:5000});
  t.after(async()=>{await Food.db.dropDatabase();await mongoose.disconnect();});
  await Food.insertMany(foods.map(x=>({...x,category:"Test",description:"Test"})));
  const before=await Food.findById(id).lean();
  await assert.rejects(applyPriceBatch(Food,[row,{...row2,expected:{...old2,price:99}}]),e=>e.status===409);
  assert.deepEqual(await Food.findById(id).lean(),before);
  const result=await applyPriceBatch(Food,[row,row2]);
  assert.equal(result.updated,2);
  assert.deepEqual(await Food.findById(id).lean(),{...before,price:140,halfPrice:140,fullPrice:250});
});
