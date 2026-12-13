import test from 'node:test';
import assert from 'node:assert/strict';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const view=id=>({id});
function fixture(){
  const log=[],pending=[];
  const lifecycle=createExperienceLifecycle({
    mount:(entry,panel,scope,resumeId)=>new Promise((resolve,reject)=>pending.push({entry,panel,scope,resumeId,resolve,reject})),
    onStart:r=>log.push(['start',r.entry.id,r.generation]),
    onState:(r,s)=>log.push(['state',r.entry.id,s]),
    onClear:r=>log.push(['clear',r.entry.id]),
    onError:(r,e)=>log.push(['error',r.entry.id,e.message])
  });
  return {lifecycle,log,pending};
}
test('a superseded incomplete mount is disposed, aborted and fenced from late success or rejection',async()=>{
  const {lifecycle,log,pending}=fixture(),a=view('a'),b=view('b');
  const first=lifecycle.select(a,{});await turn();
  const second=lifecycle.select(b,{});await turn();
  assert.equal(lifecycle.getState('a'),'idle');assert.ok(pending[0].scope.signal.aborted);assert.ok(pending[0].scope.activeSignal.aborted);
  assert.equal(lifecycle.getState('b'),'loading');
  pending[0].reject(Error('late failure'));await first;
  assert.ok(!log.some(e=>e[0]==='error'));
  pending[1].resolve();await second;
  assert.equal(lifecycle.getState('b'),'active');
  const third=lifecycle.select(a,{});await turn();assert.equal(pending.length,3);
  pending[2].resolve();await third;assert.equal(lifecycle.getState('a'),'active');assert.equal(lifecycle.getState('b'),'inactive');
});
test('mounted view keeps its lifetime and state, with a new activation signal on re-entry',async()=>{
  const {lifecycle,pending}=fixture(),a=view('a'),b=view('b'),panel={};
  const first=lifecycle.select(a,panel);await turn();
  const scope=pending[0].scope,activation=scope.activeSignal;
  pending[0].resolve();await first;assert.ok(scope.active);
  const other=lifecycle.select(b,{});await turn();
  assert.ok(activation.aborted);assert.equal(scope.signal.aborted,false);assert.equal(scope.active,false);
  pending[1].resolve();await other;
  await lifecycle.select(a,panel);assert.equal(pending.length,2);
  assert.notEqual(scope.activeSignal,activation);assert.equal(scope.activeSignal.aborted,false);assert.ok(scope.active);
  lifecycle.disposeAll();assert.ok(scope.signal.aborted);assert.ok(scope.activeSignal.aborted);assert.equal(lifecycle.selected,null);
});
test('resume remounts exactly once; old completion cannot mark a new generation active',async()=>{
  const {lifecycle,pending,log}=fixture(),a=view('shidoku');
  const first=lifecycle.select(a,{});await turn();const same=lifecycle.select(a,{});assert.equal(first,same);
  const second=lifecycle.select(a,{},'saved');await turn();
  assert.ok(pending[0].scope.signal.aborted);assert.equal(pending[1].resumeId,'saved');
  pending[0].resolve();await first;assert.equal(lifecycle.getState('shidoku'),'loading');
  pending[1].resolve();await second;assert.equal(lifecycle.getState('shidoku'),'active');
  assert.equal(log.filter(e=>e[0]==='start').length,2);
});
test('current mount failure clears its lifetime and permits retry',async()=>{
  const {lifecycle,pending,log}=fixture(),a=view('a');
  const first=lifecycle.select(a,{});await turn();pending[0].reject(Error('temporary'));await first;
  assert.ok(pending[0].scope.signal.aborted);assert.equal(lifecycle.getState('a'),'idle');
  assert.deepEqual(log.at(-1),['error','a','temporary']);
  const second=lifecycle.select(a,{});await turn();pending[1].resolve();await second;
  assert.equal(lifecycle.getState('a'),'active');
});
