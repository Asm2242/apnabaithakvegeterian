import {test} from "node:test";
import assert from "node:assert/strict";
import {ledger} from "../utils/wallet.js";
import {giftTerms, priceGifts} from "../utils/freeItems.js";
import {giftOffers} from "../seed/giftOffers.js";
import {budget, milestones} from "../../frontend/src/lib/couponProgress.js";

test("cart and API agree on every gift budget and the next milestone", () => {
  for (const n of [499,500,999,1000,1499,1500,1999,2000,2499,2500,3000,10500]) {
    const {next,unlocked} = milestones(giftOffers,n);
    const cap = Math.floor(n/500)*50;
    if (cap) {
      assert.equal(giftTerms(unlocked[0],n).limit, cap);
      assert.equal(budget(unlocked[0],n),cap);
    } else assert.equal(unlocked.length,0);
    assert.equal(next[0].minOrder,cap*10+500);
    assert.equal(budget(next[0],n),cap+50);
  }
});

test("gift quantities, sizes and credit are priced from available food only", () => {
  const foods = [20,45,100,101].map(price=>({_id:String(price),name:"Test",price,available:true}));
  const pick = (price,qty=1) => ({foodId:String(price),size:"Regular",qty,price:0});
  const price = (...items) => priceGifts(giftOffers[1],1000,items,foods);
  const result = price(pick(20,2),pick(45));
  assert.equal(result.credit,15);
  assert.equal(result.lines[0].qty,2);
  assert.ok(result.lines.every(l=>l.price === 0 && l.isGift));
  assert.equal(price(pick(20),pick(20,4)).credit,0);
  assert.equal(price(pick(100)).credit,0);
  assert.equal(price(pick(45,2),pick(20)),null);
  assert.equal(price(pick(101)),null);
  assert.equal(price(),null);
  for (const qty of [0,-1,1.5,"1",Infinity]) assert.equal(price(pick(20,qty)),null);
  foods[0].available=false;
  assert.equal(price(pick(20)),null);
  assert.equal(price({...pick(45),size:"Half"}),null);
});

test("credits mature on delivery, debits release on cancellation, failure or expired payment hold", () => {
  const order = {status:"DELIVERED",paymentStatus:"COD",cashCollected:true,walletCredit:15};
  const balance = changes => ledger([order,{date:0,walletUsed:12,status:"PLACED",paymentStatus:"PAID",...changes}], 1800001);
  assert.equal(balance({}).balance,3);
  assert.equal(balance({walletCredit:9}).pending,9);
  assert.equal(balance({paymentStatus:"PENDING",date:10000}).balance,3);
  assert.equal(balance({paymentStatus:"PENDING"}).balance,15);
  assert.equal(balance({status:"CANCELLED"}).balance,15);
  for (const paymentStatus of ["FAILED","REFUNDED"]) assert.equal(balance({paymentStatus}).balance,15);
  assert.equal(ledger([{...order,status:"CANCELLED"}]).balance,0);
});
