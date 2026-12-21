import test from "node:test";
import assert from "node:assert/strict";
import {validateHandoff} from "../utils/checkoutSafety.js";
import {ledger} from "../utils/wallet.js";

const cod = {status:"OUT_FOR_DELIVERY", mode:"delivery", paymentStatus:"COD", walletCredit:15};
test("delivery requires cash confirmation or completed digital payment", () => {
  assert.ok(validateHandoff(cod));
  assert.ok(validateHandoff(cod, true));
  assert.ok(validateHandoff({...cod,status:"READY",cashCollected:true}));
  assert.equal(validateHandoff({...cod,cashCollected:true}),null);
  assert.equal(validateHandoff({...cod,paymentStatus:"PAID"}),null);
  for (const paymentStatus of ["PENDING","FAILED","REFUNDED"]) assert.ok(validateHandoff({...cod,paymentStatus}));
});
test("pickup needs an explicit counter receipt, and only after preparation", () => {
  const pickup = {...cod,mode:"takeaway",status:"READY"};
  assert.ok(validateHandoff(pickup));
  assert.ok(validateHandoff(pickup,"true"));
  assert.equal(validateHandoff(pickup,true),null);
  assert.ok(validateHandoff({...pickup,status:"PLACED"},true));
});
test("completion alone never unlocks uncollected COD rewards", () => {
  const delivered = {...cod,status:"DELIVERED"};
  assert.equal(ledger([delivered]).balance,0);
  assert.equal(ledger([{...delivered,cashCollected:true}]).balance,15);
  assert.equal(ledger([{...delivered,paymentStatus:"PAID"}]).balance,15);
});
