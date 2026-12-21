import test from "node:test";
import assert from "node:assert/strict";
import {dropCode} from "../utils/dropCode.js";
test("handoff code available only during active secured trip",()=>{
  process.env.JWT_SECRET="test-only";
  const trip={secureDrop:true,_id:"test",riderId:"a",status:"OUT_FOR_DELIVERY"};
  assert.match(dropCode(trip),/^\d{6}$/);
  assert.equal(dropCode({...trip,secureDrop:false}),null);
  for(const status of ["DELIVERED","CANCELLED","READY"]) assert.equal(dropCode({...trip,status}),null);
});
