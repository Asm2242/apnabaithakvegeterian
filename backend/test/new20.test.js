import test from 'node:test';
import assert from 'node:assert/strict';
import Coupon from '../models/couponModel.js';
import Order from '../models/orderModel.js';
import User from '../models/userModel.js';
import {couponDiscount,validateCoupon} from '../controllers/couponController.js';
import {withWallet} from '../utils/wallet.js';

const campaign={code:'NEW20',active:true,type:'percent',value:20,minOrder:100,maxDiscount:500,firstOrderOnly:true};
test('NEW20 uses food subtotal, a minimum and a cap', async t=>{
 t.mock.method(Coupon,'findOne',async()=>campaign);
 t.mock.method(Order,'exists',async()=>false);
 for(const [subtotal,expected] of [[100,20],[250,50],[500,100],[1000,200],[2000,400],[2500,500],[3000,500]]){
  const result=await couponDiscount('NEW20',subtotal,'customer');
  assert.equal(result.discount,expected);
 }
 assert.match((await couponDiscount('NEW20',99,'customer')).error,/minimum/);
});
test('applied NEW20 response carries the cap and first-order terms',async t=>{
 t.mock.method(Coupon,'findOne',async()=>campaign);
 t.mock.method(Order,'exists',async()=>false);
 const res={json(value){this.body=value}};
 await validateCoupon({body:{code:'NEW20',subtotal:3000,userId:'customer'}},res);
 assert.equal(res.body.success,true);
 assert.equal(res.body.discount,500);
 assert.equal(res.body.offer.maxDiscount,500);
 assert.equal(res.body.offer.firstOrderOnly,true);
});
test('paid or cash orders block the offer while failed orders do not', async t=>{
 t.mock.method(Coupon,'findOne',async()=>campaign);
 let used=false;
 t.mock.method(Order,'exists',async()=>used);
 assert.equal((await couponDiscount('NEW20',250,'customer')).discount,50);
 used=true;
 assert.match((await couponDiscount('NEW20',250,'customer')).error,/First order/);
});
test('first order redemption takes a customer transaction lock and checks pending orders', async t=>{
 let query;
 t.mock.method(User,'updateOne',async()=>({matchedCount:1}));
 t.mock.method(Order,'exists',q=>{query=q;return {session:async()=>false}});
 t.mock.method(Order.db,'transaction',async callback=>callback({id:'session'}));
 let written=false;
 await withWallet({userId:'customer',walletUsed:0},async session=>{written=true;assert.equal(session.id,'session')},false,true);
 assert.equal(written,true);
 assert.equal(query.userId,'customer');
 assert.equal(query.$or[1].paymentStatus,'PENDING');
});
