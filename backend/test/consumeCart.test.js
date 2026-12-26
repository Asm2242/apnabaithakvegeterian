import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/userModel.js';
import { cartConsumption, consumeCart } from '../utils/consumeCart.js';

const foodId = '507f1f77bcf86cd799439011';

test('consuming an order subtracts only purchased servings, never new cart items', async t => {
  const line = { foodId, size: 'Half + Extra butter', qty: 2 };
  const field = `cartData.${foodId}__${line.size}`;
  const fields = cartConsumption([line, { ...line, qty: 1 }]);
  assert.deepEqual(fields[field], { $max: [0, { $subtract: [{ $ifNull: [`$${field}`, 0] }, 3] }] });
  assert.equal(Object.keys(fields).length, 1);
  let written;
  t.mock.method(User, 'updateOne', async (query, pipeline) => { written = { query, pipeline }; });
  await consumeCart('customer', [line]);
  assert.equal(written.query._id, 'customer');
  assert.deepEqual(Object.keys(written.pipeline[0].$set), [field]);
  assert.equal(cartConsumption([{ ...line, foodId: '$bad' }])[field], undefined);
});
