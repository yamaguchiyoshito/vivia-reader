import test from 'node:test';
import assert from 'node:assert/strict';
import {LIMINAL_SPEC as L,SHORE_SPEC as S} from '../apps/reader/src/experiences/shoreline/design/tokens.js';
import {coastBase,perspective,projectShore,unprojectShore,localDelay,createWaveClock,runupShape} from '../apps/reader/src/experiences/shoreline/model/geometry.js';
import {createSurfaceFields,decayFor,foamVisibility} from '../apps/reader/src/experiences/shoreline/model/residue.js';
import {surfacePigment} from '../apps/reader/src/experiences/shoreline/rendering/renderer.js';
import {createShore,shoreOpacity,WRACK} from '../apps/reader/src/experiences/shoreline/model/shore.js';
const pages=Array.from({length:64},(_,i)=>({id:String(i),title:'波際 '+i,excerpt:'原文 '+i}));
const world={pages,byId:new Map(pages.map(p=>[p.id,p]))};
test('100 seeds: asymmetric wave recurrence, continuity, perspective and exposure',()=>{
 let exposures=0;
 for(let seed=0;seed<100;seed++){
  const a=createWaveClock(seed),b=createWaveClock(seed),events=a.eventsThrough(130);
  assert.deepEqual(events,b.eventsThrough(130));
  for(const event of events){
   assert.ok(event.quietGap?event.period>=9&&event.period<=12:event.period>=4.8&&event.period<=8.2);assert.ok(event.rise<event.fall);
   assert.ok(event.amplitude>=.025&&event.amplitude<=.17);
   for(const s of [.08,.30,.56,.82,.94]){
    const boundary=event.start+event.period+localDelay(s,event);
    const x=a.sample(s,boundary-.00001),y=a.sample(s,boundary+.00001);
    assert.ok(Math.abs(x.front-y.front)<1e-5);
    const peak=event.start+event.period*event.peak+localDelay(s,event),p=a.sample(s,peak);
    assert.ok(p.runup>=0&&p.runup<=.22+1e-9);
    const e=a.exposure(event,s,.61);
    if(e){
     exposures++;
     assert.equal(e.waveId,event.id);assert.ok(a.sample(s,e.coveredAt).front>=e.n+L.encounter.exposureThreshold-1e-7);
     assert.ok(a.sample(s,e.due).front<=e.n-L.encounter.exposureThreshold+1e-7);
    }
   }
  }
  for(const s of [0,.3,.7,1]){
   const p=projectShore(s,.025,1440,850),q=unprojectShore(p.x,p.y,1440,850);
   assert.ok(Math.abs(q.s-s)<1e-7&&Math.abs(q.n-.025)<1e-7);
  }
 }
 assert.ok(exposures>1000);assert.ok(perspective(0)>perspective(1));
 const shape=runupShape(.38,.38,.90);assert.equal(shape.value,1);assert.equal(shape.derivative,0);
 console.log('Shore geometry seeds 100, verified exposed sites',exposures);
});
test('finite surface fields, deterministic bounded density, wetness, sparse marks',()=>{
 const a=createSurfaceFields(createWaveClock(42),42,96,48),b=createSurfaceFields(createWaveClock(42),42,96,48);
 for(const t of [1,5,10,30,60]){
  a.advance(t);b.advance(t);
  assert.deepEqual(a.foam,b.foam);assert.deepEqual(a.wet,b.wet);assert.deepEqual(a.visibleMarks(t),b.visibleMarks(t));
  for(const arr of [a.foam,a.wet,a.depth])assert.ok(arr.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  const s=a.stats();assert.ok(s.whiteAreaRatio<.16&&s.marks<=L.comfort.maxDetachedMarks);
 }
 assert.equal(a.time,60);const rev=a.revision;a.advance(60);assert.equal(a.revision,rev);
 assert.ok(a.stats().maxWet>.95);assert.ok(a.stats().maxFoam>=0);
 assert.equal(decayFor(5,5),.5);
 assert.ok(foamVisibility(.75)>foamVisibility(.1));
});
test('wetness remains after exposure and is independent of foam',()=>{
 const clock=createWaveClock(27),a=createSurfaceFields(clock,27,80,64);
 let exposed=null,prevDepth=Float32Array.from(a.depth);
 for(let t=.5;t<=25;t+=.5){
  a.advance(t);
  for(let i=0;i<a.depth.length;i++)if(prevDepth[i]>.0002&&a.depth[i]===0&&a.wet[i]>.5){exposed=i;break}
  if(exposed!==null)break;
  prevDepth=Float32Array.from(a.depth);
 }
 assert.notEqual(exposed,null);assert.ok(a.wet[exposed]>.5);
 const dry=surfacePigment(0,0,0),damp=surfacePigment(0,1,0),water=surfacePigment(.22,1,0);
 assert.ok(damp[0]<dry[0]&&damp[1]<dry[1]);assert.notDeepEqual(damp,water);
});
test('dense foam integrates into a restrained range of luminous tones',()=>{
 function lum(rgb){const c=rgb.map(x=>{const v=x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return c[0]*.2126+c[1]*.7152+c[2]*.0722}
 const values=[];for(const f of [.76,.85,.94,1])for(const texture of [.15,.5,.85])values.push(lum(surfacePigment(.025,.9,f,texture)));
 const ratio=(Math.max(...values)+.05)/(Math.min(...values)+.05);
 assert.ok(ratio<=L.comfort.innerLuminanceRatioTarget,String(ratio));
 assert.equal(L.comfort.allowSparseIndividualFoam,true);
 assert.equal(L.comfort.highDensityClosedContours,false);
 console.log('Dense pigment proxy luminance ratio',ratio);
});
test('natural words originate at exposed places, retain anchors and independent lifetimes',()=>{
 const m=createShore(world,42),control=createShore(world,42);
 assert.ok(m.add(0,4,true));const manual=m.words[0],a=m.age(manual,0);
 m.hold(manual,true,0);m.tick(3,4);assert.equal(m.age(manual,3),a);
 m.hold(manual,false,3);assert.equal(m.age(manual,3),a);
 assert.equal(shoreOpacity(0),0);assert.equal(shoreOpacity(2.5),1);assert.equal(shoreOpacity(19),0);
 let natural=0;const seen=new Map();
 for(let t=4;t<=600;t++){
  m.tick(t,4);control.tick(t,4);
  assert.deepEqual(m.waves.sample(.3,t),control.waves.sample(.3,t));
  assert.ok(m.words.length<=4&&m.history.size<=42);
  for(const w of m.words){
   if(!w.manual){const e=m.waves.waves[w.waveId];assert.ok(e);const peak=m.waves.arrival(e,w.s)+e.rise;
    assert.ok(m.waves.sample(w.s,peak).front>=w.n+L.encounter.exposureThreshold-1e-7);
    assert.ok(m.waves.sample(w.s,w.born).front<=w.n-L.encounter.exposureThreshold+1e-6);
   }
   if(seen.has(w.key))assert.deepEqual(seen.get(w.key),[w.s,w.n,w.id]);else{seen.set(w.key,[w.s,w.n,w.id]);if(!w.manual)natural++}
   assert.ok(world.byId.has(w.id));
  }
 }
 assert.ok(natural>4);
 // 打ち上げ線: nothing enters the residue until the visitor picks it up.
 assert.equal(m.history.size,0);m.keep(world.pages[0]);m.keep(world.pages[0]);assert.equal(m.history.size,1);
});
test('a laid title stays until the water reaches it again, with no fixed lifetime',()=>{
 const m=createShore(world,42);let longest=0,checked=0;const born=new Map(),last=new Map();
 for(let t=0;t<=600;t+=.25){
  m.tick(t,WRACK.desktopMax);
  for(const w of m.words){
   if(!born.has(w.key))born.set(w.key,t);last.set(w.key,t);
   // Whatever is still lying there is not under water, and it is fully faded before it is covered.
   const front=m.waves.sample(w.s,t).front;
   assert.ok(front<w.n+WRACK.coverMargin);assert.ok(m.opacity(w,t)>=0&&m.opacity(w,t)<=1);
   if(front>=w.n+WRACK.coverMargin-1e-4)assert.ok(m.opacity(w,t)<.05);
   checked++;
  }
  assert.ok(m.words.length<=WRACK.desktopMax);
 }
 for(const [key,start] of born)longest=Math.max(longest,last.get(key)-start);
 // Some titles outlast the 19 seconds they used to be given.
 assert.ok(checked>0&&longest>19);
 console.log('WRACK_MEASURE '+JSON.stringify({titles:born.size,longestSeconds:longest,medianSeconds:[...born].map(([k,v])=>last.get(k)-v).sort((a,b)=>a-b)[Math.floor(born.size/2)]}));
});
test('empty content never affects physical waves',()=>{
 const m=createShore({pages:[],byId:new Map()},12);assert.equal(m.add(0,3,true),null);
 for(let t=0;t<=100;t++)assert.ok(m.tick(t,3)>=0);
 assert.equal(m.words.length,0);assert.equal(m.history.size,0)
});
