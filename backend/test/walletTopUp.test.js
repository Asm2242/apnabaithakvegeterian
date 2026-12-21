import test from "node:test";
import assert from "node:assert/strict";
import { reconcile, topUpAmount } from "../controllers/walletController.js";
import { includeTopUps, ledger } from "../utils/wallet.js";

const orderId = "order_topup1";
const paid = { id:"pay_1", order_id:orderId, amount:20000, currency:"INR", status:"captured", captured:true, amount_refunded:0 };
function setup() {
  const row = { _id:orderId, userId:"customer", amountPaise:20000 };
  const model = {
    findOne: filter => ({lean:async () => filter.userId === row.userId && filter._id === orderId ? {...row} : null}),
    updateOne: async (filter, update) => {
      assert.deepEqual(filter, {_id:orderId, userId:"customer", paidAt:null});
      if (row.paidAt) return {modifiedCount:0};
      Object.assign(row, update.$set);
      return {modifiedCount:1};
    },
    exists: async filter => row.paymentId === filter.paymentId,
  };
  return {row,model};
}

test("whole-rupee input limits use exact paise", () => {
  assert.equal(topUpAmount(1),100);
  assert.equal(topUpAmount(5000),500000);
  for (const n of [null,0,-1,0.2,5001,"100",NaN,Infinity,{}]) assert.equal(topUpAmount(n),null);
});

test("no credit to an unrelated account, wrong amount, currency, refund or uncaptured payment", async () => {
  const {model,row} = setup();
  assert.equal(await reconcile("other",orderId,assert.fail,model),"unknown");
  for (const patch of [{amount:10},{status:"authorized"},{captured:false},{order_id:"other"},{currency:"USD"},{amount_refunded:200}]) {
    assert.equal(await reconcile("customer",orderId,async () => ({items:[{...paid,...patch}]}),model),"pending");
  }
  assert.equal(includeTopUps(ledger([]),[row]).balance,0);
  assert.equal(row.paymentId,undefined);
});

test("recheck after lost response and concurrent confirmations credit exactly once alongside spends", async () => {
  const {model,row} = setup();
  const verify = () => reconcile("customer",orderId,async () => ({items:[paid]}),model);
  await assert.rejects(reconcile("customer",orderId,async () => { throw new Error("offline"); },model));
  assert.deepEqual(await Promise.all([verify(),verify()]), ["credited","credited"]);
  assert.equal(await reconcile("customer",orderId,assert.fail,model),"credited");
  const account = includeTopUps(ledger([{date:0,walletUsed:18.25,status:"PLACED",paymentStatus:"PAID"}]),[row]);
  assert.equal(account.balance,181.75);
  assert.equal(account.unconfirmed.length,0);
  assert.equal(account.history[0].label,"Money added");
});
