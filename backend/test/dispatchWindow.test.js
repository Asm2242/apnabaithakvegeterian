import {test} from "node:test";
import assert from "node:assert/strict";
import {dispatchWindow} from "../utils/dispatchWindow.js";
test("short histories skip the additional lookup",async()=>{
 const model={find:()=>({sort:()=>({limit:()=>[]})})};
 assert.deepEqual(await dispatchWindow(model,{},50),[]);
});
test("extra work stays within rider scope and uses IST midnight",async()=>{
 const scope={riderId:"assigned",mode:{$ne:"takeaway"}};
 const model={find:q=>({sort:()=>{
  if(q===scope)return {limit:()=>[{_id:"recent"}]};
  assert.equal(q.riderId,"assigned");
  assert.deepEqual(q.mode,scope.mode);
  assert.deepEqual(q._id.$nin,["recent"]);
  assert.ok(q.$or[0].status.$in.includes("OUT_FOR_DELIVERY"));
  assert.equal(q.$or[1]["statusTimes.DELIVERED"].$gte.toISOString(),"2026-12-20T18:30:00.000Z");
  return [{_id:"older"}];
 }})};
 assert.equal((await dispatchWindow(model,scope,1,Date.parse("2026-12-20T18:31Z"))).length,2);
});
