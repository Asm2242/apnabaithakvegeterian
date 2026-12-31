import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/userModel.js';
import Order from '../models/orderModel.js';
import Food from '../models/foodModel.js';
import Review from '../models/reviewModel.js';
import Coupon from '../models/couponModel.js';
import { stats, new20Stats } from '../controllers/adminController.js';

test('dashboard counts payable live work and aggregates revenue from all saved orders in IST', async t => {
  assert.ok(Order.schema.indexes().some(([fields]) => fields.date === -1 && Object.keys(fields).length === 1));
  const orderCounts = [];
  const pipelines = [];
  t.mock.method(User, 'countDocuments', async () => 2);
  t.mock.method(Food, 'countDocuments', async () => 3);
  t.mock.method(Review, 'aggregate', async () => [{ avg: 4.5, count: 2 }]);
  t.mock.method(Order, 'countDocuments', async query => {
    orderCounts.push(query);
    return orderCounts.length === 1 ? 4 : 203;
  });
  t.mock.method(Order, 'aggregate', async pipeline => {
    pipelines.push(pipeline);
    return pipelines.length === 1
      ? [{ _id: 'PAID', amount: 1200 }, { _id: 'COD', amount: 350 }]
      : [{ _id: '2026-12-19', count: 203 }];
  });
  const res = { set() { return this; }, json(value) { this.body = value; } };
  await stats({}, res);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.pendingOrders, 4);
  assert.equal(res.body.data.todayOrders, 203);
  assert.equal(res.body.data.onlineRevenue, 1200);
  assert.equal(res.body.data.codRevenue, 350);
  assert.equal(res.body.data.dailyOrders['2026-12-19'], 203);
  assert.deepEqual(orderCounts[0].paymentStatus.$in, ['COD', 'PAID']);
  assert.deepEqual(orderCounts[0].status.$in, ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY']);
  assert.equal(pipelines[0][0].$match.$or[1].cashCollected, true);
  assert.equal(pipelines[1][1].$group._id.$dateToString.timezone, 'Asia/Kolkata');
});

test('NEW20 report excludes unpaid and cancelled orders from redemption totals', async t => {
  let pipeline;
  t.mock.method(Coupon, 'findOne', () => ({select: async () => ({active:true, expiresAt:null})}));
  t.mock.method(Order, 'aggregate', async stages => {
    pipeline = stages;
    return [{ orders: 7, discount: 420, foodSubtotal: 2100 }];
  });
  const res = { headers: {}, set(key, value) { this.headers[key] = value; return this; },
    json(value) { this.body = value; return this; } };
  await new20Stats({}, res);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.body.data.orders, 7);
  assert.equal(res.body.data.discount, 420);
  assert.equal(res.body.data.configured, true);
  assert.equal(res.body.data.active, true);
  assert.equal(pipeline[0].$match.couponCode, 'NEW20');
  assert.equal(pipeline[0].$match.status.$ne, 'CANCELLED');
  assert.deepEqual(pipeline[0].$match.paymentStatus.$in, ['COD', 'PAID']);
});
