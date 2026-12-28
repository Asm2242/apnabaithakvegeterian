import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readEvents,patchRows} from "../../frontend/src/live.mjs";
import {orderEvent,pickupAlert} from "../utils/live.js";

const o = {_id:"1",userId:"a",riderId:"b",status:"READY",paymentStatus:"COD",phone:"123",razorpayPaymentId:"private",attemptKey:"secret",address:{street:"lane"}};
test("scope order events by audience, exclude payment internals and delivery codes",()=>{
  for (const id of [undefined,"other"]) {
    assert.equal(orderEvent(o,{audience:"customer",id},{},true),undefined);
    assert.equal(orderEvent(o,{audience:"rider",id},{},true),undefined);
  }
  for (const [audience,id] of [["customer","a"],["rider","b"],["admin","c"]]) {
    const {order} = orderEvent(o,{audience,id},{},true);
    assert.equal(order.status,"READY");
    assert.equal(order.attemptKey,undefined);
    assert.equal(order.razorpayPaymentId,undefined);
    assert.equal(order.address?.street,audience==="customer"?undefined:"lane");
  }
  assert.equal(orderEvent({...o,paymentStatus:"PENDING"},{audience:"rider",id:"b"},{},true),undefined);
});

test("only assigned eligible deliveries signal pickup, acceptance and readiness",()=>{
  for (const status of ["READY","CONFIRMED"]) assert.ok(pickupAlert({...o,status},{status},false));
  assert.ok(pickupAlert(o,{riderId:"b"},false));
  for (const change of [{status:"DELIVERED"},{mode:"takeaway"},{riderId:""},{paymentStatus:"FAILED"},{paymentStatus:"PENDING"}])
    assert.equal(pickupAlert({...o,...change},{},true),false);
  assert.equal(pickupAlert(o,{notes:"change"},false),false);
});

test("SSE parser handles arbitrary packet boundaries, INR UTF-8, multiple events and heartbeats",async()=>{
  const bytes = new TextEncoder().encode('data: {"type":"ready"}\n\ndata: {"price":"₹150"}\n\n');
  const events = [];
  const stream = new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}});
  await readEvents(stream,e=>events.push(e),new AbortController().signal);
  assert.deepEqual(events,[{type:"ready"},{price:"₹150"}]);
  assert.deepEqual(patchRows([o],{_id:"1",status:"DELIVERED"}),[{...o,status:"DELIVERED"}]);
  for (const app of ["admin","rider"]) assert.deepEqual(readFileSync(new URL("../../"+app+"/src/live.mjs",import.meta.url)),readFileSync(new URL("../../frontend/src/live.mjs",import.meta.url)));
});
