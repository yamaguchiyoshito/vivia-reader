import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameScheduler} from '../apps/reader/src/runtime/animation/frames.js';
function fixture(){
  let id=0;const native=new Map(),errors=[];
  const scheduler=createFrameScheduler({requestFrame:cb=>{native.set(++id,cb);return id},cancelFrame:n=>native.delete(n),onError:e=>errors.push(e.message)});
  function tick(t){const batch=[...native];native.clear();for(const [,cb] of batch)cb(t)}
  return {scheduler,native,errors,tick};
}
test('one native frame dispatches all pending owners with the same timestamp in request order',()=>{
  const {scheduler,native,tick}=fixture(),events=[];
  const a=scheduler.client('a'),b=scheduler.client('b');
  a.request(t=>events.push(['a',t]));b.request(t=>events.push(['b',t]));
  assert.equal(native.size,1);tick(42);
  assert.deepEqual(events,[['a',42],['b',42]]);
  assert.equal(native.size,0);assert.equal(scheduler.stats().maxBatch,2);
  assert.equal(scheduler.stats().nativeRequests,1);assert.equal(scheduler.stats().pending,0);
});
test('recursive requests defer to next frame and a callback can cancel a later callback',()=>{
  const {scheduler,native,tick}=fixture(),events=[];
  const a=scheduler.client('a'),b=scheduler.client('b');
  let second;
  a.request(t=>{events.push(t);b.cancel(second);a.request(n=>events.push(n))});
  second=b.request(()=>assert.fail('cancelled callback executed'));
  tick(10);assert.deepEqual(events,[10]);assert.equal(native.size,1);
  tick(20);assert.deepEqual(events,[10,20]);assert.equal(native.size,0);
  assert.equal(scheduler.stats().owners.b.cancelled,1);
});
test('abort, inactive owner and cancellation remove queued work without affecting other owners',()=>{
  const {scheduler,native,tick}=fixture();const controller=new AbortController();
  let active=true,calls=0;
  const a=scheduler.client('a',controller.signal),b=scheduler.client('b',undefined,()=>active),c=scheduler.client('c');
  a.request(()=>assert.fail());b.request(()=>assert.fail());c.request(()=>calls++);
  controller.abort();active=false;assert.equal(b.request(()=>assert.fail()),0);
  tick(16);assert.equal(calls,1);assert.equal(scheduler.stats().owners.b.skipped,2);
  const pending=c.request(()=>assert.fail());c.cancel(pending);
  assert.equal(native.size,0);assert.equal(scheduler.stats().pending,0);
  assert.equal(a.request(()=>assert.fail()),0);
});
test('callback failure is isolated and stats are snapshots',()=>{
  const {scheduler,errors,tick}=fixture();const a=scheduler.client('a');let ran=false;
  a.request(()=>{throw Error('expected')});a.request(()=>{ran=true});tick(1);
  assert.deepEqual(errors,['expected']);assert.equal(ran,true);
  const stats=scheduler.stats();stats.owners.a.executed=0;
  assert.equal(scheduler.stats().owners.a.executed,2);
});
