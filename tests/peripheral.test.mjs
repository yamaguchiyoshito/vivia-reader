import test from 'node:test';
import assert from 'node:assert/strict';
import {PERIPHERAL_SPEC as S,peripheralInsets,windResponse,paintPeripheralForeground,paintPeripheralWater} from '../peripheral.js';
import {paintDisturbance} from '../disturbance.js';
test('edge reserves leave central water available on all target widths',()=>{
 for(const W of [320,390,540,768,1440,2560]){
  const {edge,wordInset}=peripheralInsets(W);
  assert.ok(edge<=W*.135+1e-9&&edge<=184);
  assert.equal(wordInset,edge+6);
  assert.ok(W-2*edge>=W*.73-1e-9);
  if(W<540)assert.equal(edge,W*.11);
 }
 assert.equal(S.composition,'asymmetric');
});
test('wind response follows one bounded, signed envelope with no independent motion',()=>{
 for(const progress of [0,.1,.3,.5,.8,1]){
  for(const direction of [-1,1]){
   assert.equal(windResponse({type:'wind',progress,direction,envelope:0}),0);
   const bend=windResponse({type:'wind',progress,direction,envelope:1});
   assert.ok(bend*direction>0&&Math.abs(bend)<=1);
  }
 }
 assert.equal(windResponse(null),0);assert.equal(windResponse({type:'distantWave',envelope:1}),0);
});
function canvasStub(){
 const calls=[];
 const p=new Proxy({},{
  get(_t,k){return (...a)=>{calls.push([k,...a]);if(k==='createRadialGradient'||k==='createLinearGradient')return {addColorStop(){}}}},
  set(_t,k,v){calls.push([k,typeof v==='object'&&v!==null?'gradient':v]);return true}
 });return {calls,p};
}
test('static scene is deterministic, wind changes foreground, non-wind does not',()=>{
 const render=s=>{const {calls,p}=canvasStub();paintPeripheralForeground(p,390,600,s);return calls};
 const baseline=render(null);
 assert.deepEqual(baseline,render(null));
 assert.deepEqual(baseline,render({type:'subsurface',envelope:1}));
 assert.deepEqual(baseline,render({type:'wind',envelope:0,direction:1}));
 assert.notDeepEqual(baseline,render({type:'wind',envelope:1,direction:1,progress:.5}));
 assert.equal(baseline.filter(x=>x[0]==='clip').length,2);
 const {calls,p}=canvasStub();paintPeripheralWater(p,390,600,.5);
 assert.equal(calls.filter(x=>x[0]==='createRadialGradient').length,4);
});
test('Pond Gaze suppresses duplicate grass while preserving airborne wind trace',()=>{
 const surface=canvasStub(),air=canvasStub();
 paintDisturbance(surface.p,air.p,390,600,{type:'wind',envelope:1,progress:.5,direction:1,seed:.5,variant:.5,airborne:true},{stillGrass:false,drawGrass:false});
 assert.ok(air.calls.some(c=>c[0]==='fill'));
 assert.ok(!air.calls.some(c=>c[0]==='stroke'));
 assert.ok(surface.calls.every(c=>c[0]==='clearRect'));
});
