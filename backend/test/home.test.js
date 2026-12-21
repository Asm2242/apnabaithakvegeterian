import test from "node:test";
import assert from "node:assert/strict";
import {homePipeline,homeInsights} from "../utils/homeInsights.js";
import {dailyMeal,homePicks} from "../../frontend/src/lib/homePicks.js";

test("home statistics include completed settled orders and omit free gifts", () => {
  const [scope, facet] = homePipeline(1800000000000);
  assert.equal(scope.$match.status, "DELIVERED");
  assert.deepEqual(scope.$match.$or, [{paymentStatus:"PAID"},{paymentStatus:"COD",cashCollected:true}]);
  assert.equal(facet.$facet.sales[1].$match["items.isGift"].$ne,true);
  assert.equal(facet.$facet.times[0].$match.mode, "delivery");
  const times = [30,10,20,5,60].map(m => ({duration:m*60000, area:"eldeco"}));
  assert.equal(homeInsights({times:times.slice(1)}).estimates.overall,null);
  assert.deepEqual(homeInsights({sales:[{_id:"a",sold:3}],times}),{
    bestsellers:["a"],estimates:{overall:20,eldeco:20,nearby:null}
  });
});

test("daily specials follow IST, unavailable meals and free gifts never enter order again", () => {
  const foods = ["a","b","c"].map((_id,i) => ({_id,category:"Thali",price:i?105:100,available:i!==2,bestSeller:true}));
  const day = Date.parse("2026-01-01T18:30:00Z");
  assert.notEqual(dailyMeal(foods,day-1),dailyMeal(foods,day));
  assert.equal(dailyMeal([],day),null);
  const orders = [{status:"DELIVERED",paymentStatus:"PAID",items:[
    {foodId:"b",price:105},{foodId:"c",price:99},{foodId:"a",price:0,isGift:true}
  ]},{status:"CANCELLED",paymentStatus:"PAID",items:[{foodId:"a",price:100}]}];
  const result = homePicks(foods,["c","b","b","a"],orders);
  assert.deepEqual(result.best,[foods[1],foods[0]]);
  assert.deepEqual(result.budget,[foods[0]]);
  assert.deepEqual(result.repeat,[foods[1]]);
});
