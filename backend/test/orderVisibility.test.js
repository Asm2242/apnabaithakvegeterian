import test from 'node:test';
import assert from 'node:assert/strict';
import Order from '../models/orderModel.js';
process.env.RAZORPAY_KEY_ID='fixture';
process.env.RAZORPAY_SECRET='fixture';
const cod={_id:'507f1f77bcf86cd799439011',status:'PLACED',paymentStatus:'COD',amount:230,mode:'delivery'};
test('a persisted COD order appears in the admin list and alert feed',async t=>{
 const {listOrders,listOrderAlerts}=await import('../controllers/orderController.js');
 t.mock.method(Order,'find',query=>{
  if(query?.status==='PLACED'){
   assert.deepEqual(query.paymentStatus.$in,['COD','PAID']);
   return {select:()=>({sort:()=>({limit:()=>({lean:async()=>[cod]})})})};
  }
  return {sort:()=>({limit:async()=>[cod]})};
 });
 const response=()=>({headers:{},set(k,v){this.headers[k]=v;return this},json(v){this.body=v;return this}});
 const list=response(),alert=response();
 await listOrders({},list);
 await listOrderAlerts({query:{}},alert);
 assert.deepEqual(list.body.data,[cod]);
 assert.deepEqual(alert.body.data,[cod]);
 assert.equal(list.headers['Cache-Control'],'no-store');
 assert.equal(alert.headers['Cache-Control'],'no-store');
});
