import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryZone, validateZone, giftLine } from "../utils/delivery.js";

const gate = { lat: 26.94, lng: 80.91 };
const point = (lat, lng = 0) => ({ lat: gate.lat + lat, lng: gate.lng + lng });
const boundary = [gate, point(0,.01), point(.01,.01), point(.01)];
const zone = { gate, boundary };

test("validates a closed shape and rejects invalid, crossing, distant or degenerate points", () => {
  assert.equal(validateZone(zone), null);
  for (const points of [[], boundary.slice(1,3), [...boundary,gate], [gate,point(.01),point(.02)],
    [gate, boundary[2], boundary[1], boundary[3]], [...boundary,point(.1)], [...boundary,{}]]) {
    assert.ok(validateZone({gate,boundary:points}));
  }
  assert.ok(validateZone({boundary}));
});

test("uses Eldeco boundary, not proximity, and brackets exact road distances", async () => {
  const quote = (pin, metres) => deliveryZone(zone, pin, async () => metres);
  assert.equal((await deliveryZone(undefined, gate)).target,399);
  assert.equal((await quote({lat:null,lng:0}, 0)).area,"missing");
  for (const pin of [gate,point(.005),point(.005,.005)]) assert.equal((await quote(pin,2100)).target,100);
  const nearby = point(0,-.001);
  for (const [distance,target] of [[0,200],[1000,200],[1000.1,300],[2000,300],[2000.1,400],
    [3000,400],[3000.1,500],[4000,500],[4000.1,500],[5000,500]]) {
    assert.deepEqual(await quote(nearby,distance),
      {area:"nearby",metres:Math.ceil(distance),distanceBasis:"road",target});
  }
  assert.equal((await quote(nearby,5000.01)).area,"outside");
  assert.equal((await quote(point(.005,.005),5200)).area,"outside");
  assert.equal((await deliveryZone(zone,point(.2),assert.fail)).area,"outside");
});

test("no delivery quote on route failure or invalid distance", async () => {
  assert.deepEqual(await deliveryZone(zone,gate,async () => null), {area:"unreachable"});
  for (const bad of [-1,undefined,NaN,Infinity]) await assert.rejects(deliveryZone(zone,gate,async () => bad));
  await assert.rejects(deliveryZone(zone,gate,async () => {throw new Error("timeout")}),/timeout/);
});

test("driving route starts at gate, coalesces lookups, retries failures and rejects remote road snaps", async t => {
  const old = process.env.DELIVERY_OSRM_URL;
  process.env.DELIVERY_OSRM_URL = "https://router.example.test";
  t.after(() => { if (old) process.env.DELIVERY_OSRM_URL = old; else delete process.env.DELIVERY_OSRM_URL; });
  const pin = point(0,-.001);
  let reply = {code:"Ok",routes:[{distance:5010}],waypoints:[{distance:0},{distance:5}]};
  const stub = t.mock.method(globalThis, "fetch", async () => Response.json(reply));
  const results = await Promise.all([deliveryZone(zone,pin),deliveryZone(zone,pin)]);
  assert.equal(stub.mock.callCount(),1);
  assert.match(stub.mock.calls[0].arguments[0],/driving\/80.910000,26.940000;80.909000,26.940000/);
  assert.ok(results.every(x => x.area === "outside"));
  reply.waypoints[1].distance = 160;
  assert.equal((await deliveryZone(zone,point(-.002))).area,"unreachable");
  reply = {code:"NoRoute"};
  assert.equal((await deliveryZone(zone,point(-.003))).area,"unreachable");
  reply = {code:"Error"};
  await assert.rejects(deliveryZone(zone,point(-.004)));
  reply = {code:"Ok",routes:[{distance:920}],waypoints:[{distance:0},{distance:2}]};
  assert.equal((await deliveryZone(zone,point(-.004))).target,200);
});

test("one gift by paid subtotal only, strict price ceilings and valid menu variants", () => {
  const food = { _id:"1", name:"Test", available:true, price:69 };
  assert.equal(giftLine(food,"Half",70),null);
  assert.equal(giftLine({...food,available:false},"Regular",120),null);
  for (const cap of [70,120]) {
    assert.equal(giftLine({...food,price:cap},"Regular",cap),null);
    const line = giftLine({...food,price:cap-1},"Regular",cap);
    assert.ok(line.isGift && line.qty === 1 && line.price === 0);
  }
  const dual = {...food,halfPrice:60,fullPrice:125};
  assert.ok(giftLine(dual,"Half",70));
  assert.equal(giftLine(dual,"Full",120),null);
  assert.equal(giftLine(dual,"Regular",120),null);
  assert.equal(giftLine({...dual,isPizza:true},"Regular",120),null);
});
