import test from "node:test";
import assert from "node:assert/strict";
import { dishOptions,extrasFor,configuredPrice,menuView } from "../utils/dishOptions.js";
import { menuPrice,giftLine } from "../utils/delivery.js";
import { portionPrice,servingKey } from "../../frontend/src/lib/portions.js";
import { indexFoodSearch,scoreFoodSearch } from "../../frontend/src/lib/foodSearch.js";
import { homeInsights } from "../utils/homeInsights.js";

test("kitchen and customer use the same price for each configured serving",()=>{
  const foods = [
    [{name:"Aloo Paratha", price:50},"Regular",10],
    [{name:"Tawa Roti",price:8},"Regular",10],
    [{name:"Butter Roti",price:10},"Regular",0],
    [{category:"Pizza",isPizza:true,halfPrice:120,fullPrice:200},"Small",20],
    [{category:"Pizza",isPizza:true,halfPrice:120,fullPrice:200},"Regular",20],
    [{category:"Maggi",price:70},"Regular",20],
    [{category:"Sandwich",price:70},"Regular",20],
    [{category:"Burger",price:70},"Regular",20],
    [{category:"Burger",price:70,extras:[]},"Regular",0],
    [{halfPrice:20,fullPrice:40,extras:[{name:"A",price:5},{name:"B",price:10}]},"Full",15],
  ];
  for (const [food,size,add] of foods) {
    food.available=true;
    const display={...food,extras:extrasFor(food)};
    const key=servingKey(display,size,display.extras.map(e=>e.name).reverse());
    const price=menuPrice(food,size)+add;
    assert.equal(configuredPrice(food,key,menuPrice),price);
    assert.equal(portionPrice(display,key),price);
    if (add) assert.equal(giftLine(food,key,500),null);
  }
});
test("removed or invalid options, bad names, duplicate and negative charges are refused",()=>{
  const food = {available:true, price:50,extras:[{name:"Butter",price:10}]};
  for (const key of ["Half + Butter","Regular + Butter + Butter","Regular + Cheese","Regular + "]) {
    assert.equal(portionPrice(food,key),null);
    assert.equal(configuredPrice(food,key,menuPrice),null);
  }
  for (const extras of [[{name:"A__B",price:10}],[{name:"A",price:-10}],[{name:"A",price:1},{name:"a",price:3}]])
    assert.throws(()=>dishOptions({extras}));
  assert.deepEqual(dishOptions({available:false}),{});
  assert.equal(dishOptions({prepMinutes:"12",extras:'[]'}).prepMinutes,12);
});
test("repeat meal pairings only, never a single basket",()=>{
  const baskets = [{ids:["a","b","c"]},{ids:["a","b"]}];
  assert.deepEqual(homeInsights({baskets}).pairs,{a:["b"],b:["a"]});
  assert.equal(homeInsights({baskets:baskets.slice(1)}).pairs,undefined);
});
test("Hindi quantities, milk colour, pack aliases, Hinglish spelling and toppings",()=>{
  const foods=[{name:"Amul Taaza Milk · 500 ml"},{name:"Amul Gold Milk · 1 L"},
    {name:"Amul Masti Dahi Pouch · 400 g"},{name:"Paneer Pizza",extras:[{name:"Extra cheese"}]}];
  const index=indexFoodSearch(foods);
  for (const [i,term] of [[0,"नीला दूध आधा लीटर"],[1,"lal dudh १लीटर"],[2,"दही packet 400gm"],[3,"panir pizaa"],[3,"पनीर extra cheese"]])
    assert.deepEqual([...scoreFoodSearch(index,term).keys()],[foods[i]],term);
});

import { packRate } from "../../frontend/src/lib/fridge.js";
test("pack unit prices compare like units only",()=>{
  assert.equal(packRate("Water · 500 ml",10),"₹20 / litre");
  assert.equal(packRate("Curd · 400 g",37),"₹9.25 / 100 g");
  assert.equal(packRate("Milk · 1 L",68),"₹68 / litre");
  assert.equal(packRate("Unknown",50),"");
});

test("two empty portion fields present a single regular price and reject stale size keys",()=>{
  const food={name:"Double Masala Maggi",category:"Maggi",price:60,halfPrice:0,fullPrice:0,available:true};
  const menu=menuView(food);
  assert.equal(menu.halfPrice,null);
  assert.equal(menu.fullPrice,null);
  assert.equal(portionPrice(menu,"Regular"),60);
  assert.equal(configuredPrice(food,"Regular + Extra cheese",menuPrice),80);
  assert.equal(portionPrice(menu,"Regular + Extra cheese"),80);
  for(const key of ["Half","Full","Half + Extra cheese","Full + Extra cheese"]){
    assert.equal(configuredPrice(food,key,menuPrice),null);
    assert.equal(portionPrice(menu,key),null);
  }
  assert.equal(menuPrice({...food,halfPrice:40,fullPrice:80},"Half"),40);
});
