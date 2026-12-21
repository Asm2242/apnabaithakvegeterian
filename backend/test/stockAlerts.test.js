import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import Food from "../models/foodModel.js";
import Message from "../models/customerMessageModel.js";
import {stockAlerts,restocked} from "../controllers/stockAlerts.js";

test("one customer can subscribe and unsubscribe only for their own account and a sold-out dish", async t => {
  const Watch = mongoose.model("stockWatch");
  const dish = new mongoose.Types.ObjectId().toString();
  const customerId = new mongoose.Types.ObjectId();
  const req = {method:"POST",user:{_id:customerId},body:{dish,enabled:true,customerId:"other"}};
  let saved=false;
  const res = {set(){return this},json(data){return data}};
  const exists=t.mock.method(Food,"exists",async()=>true);
  t.mock.method(Watch,"updateOne",async filter=>{assert.deepEqual(filter,{customerId,dish});saved=true});
  t.mock.method(Watch,"deleteOne",async filter=>{assert.deepEqual(filter,{customerId,dish});saved=false});
  t.mock.method(Watch,"distinct",async (key,filter)=>{assert.deepEqual(filter,{customerId});return saved?[dish]:[]});
  assert.deepEqual((await stockAlerts(req,res)).ids,[dish]);
  req.body.enabled=false;
  assert.deepEqual((await stockAlerts(req,res)).ids,[]);
  req.body.enabled=true;
  exists.mock.mockImplementation(async()=>false);
  assert.equal((await stockAlerts(req,res)).success,false);
  assert.equal(saved,false);
});

test("restock only notifies the subscribers for this dish, once", async t => {
  const Watch = mongoose.model("stockWatch");
  const dish = "abc", row = {_id:"watch1",customerId:"c"};
  let pending=[row];
  t.mock.method(Watch,"find",filter=>({lean:async()=>filter.dish===dish?pending:[]}));
  t.mock.method(Watch,"deleteMany",async filter=>{
    assert.deepEqual(filter._id.$in,[row._id]); pending=[];
  });
  const message=t.mock.method(Message,"insertMany",async()=>{});
  const pushes=[];
  const send = async (filter,data)=>pushes.push([filter,data]);
  await restocked("other","Different",send);
  await restocked(dish,"Aloo Paratha",send);
  await restocked(dish,"Aloo Paratha",send);
  assert.equal(message.mock.callCount(),1);
  assert.equal(message.mock.calls[0].arguments[0][0].customerId,"c");
  assert.equal(pushes.length,1);
  assert.deepEqual(pushes[0][0].customerId.$in,["c"]);
  assert.equal(pushes[0][1].url,"/food/abc");
});
