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

import { orderingState } from "../utils/shopHours.js";

test("daily checkout in IST with an independent manual pause", () => {
  const at = (time, enabled = true) => orderingState(enabled, new Date("2026-08-01T" + time + "Z"));
  assert.equal(at("01:59:59").acceptingOrders, false);
  assert.equal(at("02:00:00").acceptingOrders, true);
  assert.equal(at("16:29:59").acceptingOrders, true);
  assert.equal(at("16:30:00").acceptingOrders, true);
  assert.equal(at("17:29:59").acceptingOrders, true);
  assert.equal(at("17:30:00").closedForHours, true);
  assert.equal(at("19:00:00").acceptingOrders, false);
  assert.deepEqual(at("06:00:00", false), { acceptingOrders:false, closedForHours:false });
});
