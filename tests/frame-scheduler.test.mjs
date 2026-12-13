import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameScheduler} from '../apps/reader/src/runtime/animation/frames.js';
function fixture(){
  let id=0,time=0,clockReads=0;const native=new Map(),errors=[];
  const scheduler=createFrameScheduler({requestFrame:cb=>{native.set(++id,cb);return id},cancelFrame:n=>native.delete(n),now:()=>{clockReads++;return time},onError:e=>errors.push(e.message)});
  function tick(t){const batch=[...native];native.clear();for(const [,cb] of batch)cb(t)}
  return {scheduler,native,errors,tick,advance:ms=>{time+=ms},clockReads:()=>clockReads};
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

test('profiling is opt-in and separates owner callback cost from frame interval and batch count',()=>{
  const {scheduler,tick,advance,clockReads}=fixture(),a=scheduler.client('a'),b=scheduler.client('b');
  a.request(()=>advance(5));tick(0);assert.equal(clockReads(),0);
  const session=scheduler.startMeasurement({owner:'a',capacity:3,budgetMs:8});
  a.request(()=>advance(3));b.request(()=>advance(20));a.request(()=>advance(6));tick(16);
  a.request(()=>advance(2));tick(50);
  const result=session.stop();
  assert.deepEqual(result.samples,[{timestamp:16,intervalMs:null,callbackMs:9,callbacks:2},{timestamp:50,intervalMs:34,callbackMs:2,callbacks:1}]);
  assert.equal(result.frameCount,2);assert.equal(result.callbackCount,3);
  assert.equal(result.overBudgetFrames,1);assert.equal(result.multiCallbackFrames,1);assert.equal(result.totalCallbackMs,11);
  const reads=clockReads();a.request(()=>advance(4));tick(66);assert.equal(clockReads(),reads);
  result.samples[0].callbackMs=999;assert.equal(session.stop().samples[0].callbackMs,9);
});

test('profiling samples are bounded in chronological order; totals cover the full session',()=>{
  const {scheduler,tick,advance}=fixture(),a=scheduler.client('a');
  const session=scheduler.startMeasurement({owner:'a',capacity:2,budgetMs:1});
  assert.throws(()=>scheduler.startMeasurement({owner:'a'}),/already active/);
  for(let i=1;i<=4;i++){a.request(()=>advance(i));tick(i*10)}
  const r=session.stop();
  assert.deepEqual(r.samples.map(s=>s.timestamp),[30,40]);assert.equal(r.droppedSamples,2);
  assert.equal(r.frameCount,4);assert.equal(r.callbackCount,4);assert.equal(r.totalCallbackMs,10);assert.equal(r.overBudgetFrames,3);
  assert.throws(()=>scheduler.startMeasurement({owner:'a',capacity:16385}),/Invalid/);
  const next=scheduler.startMeasurement({owner:'a'});assert.equal(next.stop().frameCount,0);
});
