import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/userModel.js';
import {addToCart,removeFromCart} from '../controllers/cartController.js';
const key='507f1f77bcf86cd799439011__Half + Extra butter';
function response(){return {statusCode:200,status(n){this.statusCode=n;return this},json(v){this.body=v;return this}}}
test('cart increments atomically and rejects field injection',async t=>{
 let field;
 t.mock.method(User,'findOneAndUpdate',async(q,u)=>{field=Object.keys(u.$inc)[0];return {_id:q._id}});
 const res=response();
 await addToCart({body:{userId:'test',itemId:key}},res);
 assert.equal(res.body.success,true);assert.equal(field,'cartData.'+key);
 const bad=response();await addToCart({body:{userId:'test',itemId:'x.$where'}},bad);
 assert.equal(bad.statusCode,400);
});
test('cart remove uses conditional atomic decrement, then conditional unset',async t=>{
 const writes=[];
 t.mock.method(User,'updateOne',async(q,u)=>{writes.push({q,u});return {modifiedCount:0}});
 await removeFromCart({body:{userId:'test',itemId:key}},response());
 assert.deepEqual(writes[0].q['cartData.'+key],{$gt:1});
 assert.equal(writes[1].q['cartData.'+key],1);
});
