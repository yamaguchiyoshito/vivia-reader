import test from 'node:test';
import assert from 'node:assert/strict';
import {DISTURBANCE_SPEC as S,createDisturbanceScheduler,disturbanceState,ringPerturbation,paintDisturbance} from '../apps/reader/src/experiences/ripple/rendering/disturbance.js';

function rng(seed=42){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
test('rare events have a quiet initial period, bounded duration, single occurrence and global quiet gap',()=>{
 const scheduler=createDisturbanceScheduler(rng());let last=null,previousEnd=-Infinity;const seen=new Set(),lastEnd={};
 for(let t=0;t<7200;t+=.25){
  const s=scheduler.advance(t);
  if(t<S.initialQuietSeconds)assert.equal(s,null);
  if(s&&(!last||s.start!==last.start)){
   const m=S.motifs[s.type];seen.add(s.type);
   assert.ok(s.start>=previousEnd+S.quietGapSeconds-1e-9);
   if(lastEnd[s.type]!=null)assert.ok(s.start>=lastEnd[s.type]+m.intervalSeconds[0]-1e-9);
   assert.ok(s.duration>=m.durationSeconds[0]&&s.duration<=m.durationSeconds[1]);
   previousEnd=s.start+s.duration;lastEnd[s.type]=previousEnd;
  }
  if(s){assert.ok(s.envelope>=0&&s.envelope<=1);assert.ok(!('articleId' in s));}
  last=s;
 }
 assert.equal(seen.size,4);
});
test('same visible time freezes state; cancellation for reduced motion preserves quiet interval',()=>{
 const scheduler=createDisturbanceScheduler(()=>0);
 assert.equal(scheduler.advance(59),null);const first=scheduler.advance(60);
 assert.equal(first.type,'wind');
 const at=scheduler.advance(63);assert.deepEqual(scheduler.advance(63),at);
 scheduler.cancel(63);assert.equal(scheduler.advance(63),null);
 assert.equal(scheduler.advance(92.99),null);
});
test('each event appears and relaxes smoothly; no movement outside lifetime',()=>{
 const event={type:'distantWave',start:10,duration:20,direction:1,seed:.4,variant:.5};
 assert.equal(disturbanceState(event,9),null);
 assert.equal(disturbanceState(event,10).envelope,0);
 assert.equal(disturbanceState(event,20).envelope,1);
 assert.ok(disturbanceState(event,29.999).envelope<.001);
 assert.equal(disturbanceState(event,30),null);
});
test('physical distortion is bounded and absent for wind, drift or inactive state',()=>{
 for(const type of Object.keys(S.motifs)){
  const state=disturbanceState({type,start:0,duration:20,direction:1,seed:.4,variant:.5},10);
  for(const W of [390,768,1440])for(let x=0;x<=W;x+=20)for(let y=0;y<=600;y+=30){
   const p=ringPerturbation(state,W,600,x,y);
   assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y));
   assert.ok(Math.hypot(p.x,p.y)<=(S.motifs[type].ringDeformationMaxPx??0)+1e-9);
  }
 }
 assert.deepEqual(ringPerturbation(null,390,600,0,0),{x:0,y:0});
});
test('all four drawing branches execute; wind is foreground only',()=>{
 const calls=[];const stub=name=>new Proxy({},{
  get(_t,k){return (...args)=>{calls.push([name,k,...args]);if(k==='createRadialGradient')return {addColorStop(){}}}},
  set(){return true}
 });
 for(const type of Object.keys(S.motifs)){
  calls.length=0;paintDisturbance(stub('surface'),stub('air'),390,600,{type,progress:.5,envelope:1,direction:1,seed:.4,variant:.5,airborne:true});
  assert.ok(calls.some(c=>c[0]===(type==='wind'?'air':'surface')&&['stroke','fill','fillRect'].includes(c[1])));
  if(type==='wind')assert.ok(calls.filter(c=>c[0]==='surface').every(c=>c[1]==='clearRect'));
 }
 calls.length=0;paintDisturbance(stub('surface'),stub('air'),390,600,null,{stillGrass:false});
 assert.ok(calls.every(c=>c[1]==='clearRect'));
});
