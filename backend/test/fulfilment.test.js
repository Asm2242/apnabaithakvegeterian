import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fulfilment} from '../utils/fulfilment.js';
test('scheduled handoff respects IST hours, advance notice, increments and horizon',()=>{
 const now=Date.parse('2026-01-04T01:30Z');
 const slot=scheduledFor=>fulfilment({scheduledFor},now);
 assert.equal(slot('2026-01-04T02:00Z').scheduledFor.toISOString(),'2026-01-04T02:00:00.000Z');
 assert.equal(slot('2026-01-04T16:30Z').scheduledFor.toISOString(),'2026-01-04T16:30:00.000Z');
 assert.equal(slot('2026-01-04T17:15Z').scheduledFor.toISOString(),'2026-01-04T17:15:00.000Z');
 for(const s of ['invalid','2026-01-04T01:45Z','2026-01-04T17:30Z','2026-01-05T02:01Z','2026-01-07T02:00Z'])assert.throws(()=>slot(s));
});
test('contactless is prepaid delivery only',()=>{
 const request={mode:'delivery',paymentMethod:'cod',contactless:true};
 assert.throws(()=>fulfilment(request));
 assert.equal(fulfilment({...request,paymentMethod:'online'}).contactless,true);
 assert.deepEqual(fulfilment({...request,mode:'takeaway'}),{});
});
