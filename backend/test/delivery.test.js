import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryZone, validateZone, giftLine, giftLimit } from "../utils/delivery.js";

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

test("pin selects a zone, including boundary and exactly 5 km, with no fallback on bad pins", () => {
  assert.equal(deliveryZone(undefined, gate).target,399);
  assert.equal(deliveryZone(zone, {lat:null,lng:0}).area,"missing");
  for (const pin of [gate,point(.005),point(.005,.005)]) assert.equal(deliveryZone(zone,pin).target,100);
  const north = metres => point(metres/6371000*180/Math.PI);
  assert.equal(deliveryZone(zone,north(5000)).target,199);
  assert.equal(deliveryZone(zone,north(5000.01)).area,"outside");
  assert.equal(deliveryZone(zone,point(0,-.01)).target,199);
});

test("one gift by paid subtotal only, strict price ceilings and valid menu variants", () => {
  for (const area of ["legacy","outside","missing","pickup"]) assert.equal(giftLimit(2000,area),0);
  for (const area of ["eldeco","nearby"]) {
    assert.deepEqual([499,500,999,1000].map(n=>giftLimit(n,area)),[0,70,70,120]);
  }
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
