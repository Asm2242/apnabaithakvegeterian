import test from 'node:test';
import assert from 'node:assert/strict';
import {confirmedFailure} from '../utils/paymentFailure.js';
test('a dismissed checkout cannot release first order eligibility without provider failure',()=>{
  for(const payments of [null,{}, {items:[]},{items:[{status:'authorized'}]},
    {items:[{status:'captured'}]}, {items:[{status:'failed'},{status:'captured'}]}])
    assert.equal(confirmedFailure(payments),false);
  assert.equal(confirmedFailure({items:[{status:'failed'}]}),true);
});
