import test from 'node:test';
import assert from 'node:assert/strict';
import {extractFogPassage,loadFogEncounter,FOG_REQUEST_LIMIT} from '../apps/reader/src/experiences/fog/model.js';
import {FOG,createNoiseVolume,sampleVolume,cameraRay,rayDistance,phaseHG,densityAt,integrateRay,luminance,linear,renderSize} from '../apps/reader/src/experiences/fog/volume-model.js';
const makePage=(n,lines)=>({id:n.toString(16).padStart(24,'0'),title:'記事'+n,lines:['記事'+n,...lines].map(text=>({text}))});
const excerpt=lines=>lines[1].text.trim();
const phrases=['この言葉が生まれる条件を考えます。','同じ言葉でも異なる文脈では異なる認識が形成されます。','その後に別の解釈を見いだすことができます。'];
test('fog extracts only contiguous source sentences and requires both contexts',()=>{
  assert.deepEqual(extractFogPassage(makePage(1,phrases),excerpt,()=>.1),{before:phrases[0],fragment:phrases[1],after:phrases[2]});
  assert.equal(extractFogPassage(makePage(1,phrases.slice(0,2)),excerpt),null);
  for(const separator of ['table:test','FIG.1 Figure',''])assert.equal(extractFogPassage(makePage(1,[phrases[0],separator,phrases[1],phrases[2]]),excerpt),null);
});
test('single encounter, bounded by twenty requests and four in flight; first eligible only',async()=>{
  const pages=Array.from({length:40},(_,i)=>makePage(i+1,phrases));
  let count=0,inflight=0,peak=0;
  const opts={signal:new AbortController().signal,random:()=>.5,excluded:new Set([pages[0].id]),routeExcerpt:excerpt};
  const encounter=await loadFogEncounter(pages,{...opts,readPage:async id=>{count++;inflight++;peak=Math.max(peak,inflight);await Promise.resolve();inflight--;return pages.find(p=>p.id===id)}});
  assert.ok(encounter.id!==pages[0].id);assert.equal(count,4);assert.equal(peak,4);
  count=0;assert.equal(await loadFogEncounter(pages,{...opts,readPage:async()=>{count++;return {lines:[]}}}),null);assert.equal(count,FOG_REQUEST_LIMIT);
  await assert.rejects(loadFogEncounter(pages,{...opts,readPage:async()=>{throw Error('network')}}));
  const controller=new AbortController();controller.abort();
  await assert.rejects(loadFogEncounter(pages,{...opts,signal:controller.signal,readPage:async()=>{throw Error('not reached')}}),{name:'AbortError'});
});
const volume=createNoiseVolume(42);
test('seeded periodic 64³ volume is deterministic and interpolates through boundaries',()=>{
  assert.equal(volume.length,64**3);assert.deepEqual(volume,createNoiseVolume(42));assert.notDeepEqual(volume,createNoiseVolume(43));
  assert.ok(Math.abs(sampleVolume(volume,.15,.27,.31)-sampleVolume(volume,1.15,-.73,2.31))<1e-10);
});
test('fixed camera, ground stop, directionality and physically bounded optical integration',()=>{
  assert.deepEqual(cameraRay(0,0,1),[0,0,1]);assert.equal(rayDistance([0,0,1]),60);
  assert.equal(rayDistance([0,-.5,Math.sqrt(.75)]),3.2);assert.ok(phaseHG(1)>phaseHG(-1));
  assert.equal(phaseHG(0,0),1/(4*Math.PI));
  const d=cameraRay(.3,.1,1.5);
  assert.deepEqual(integrateRay(volume,d,0,48,{ambient:0,direct:0,boundary:0}),[0,0,0]);
  const noDensity=integrateRay(volume,d,0,48,{density:0});
  assert.ok(noDensity.every((v,i)=>Math.abs(v-linear(FOG.sky)[i])<1e-12));
  for(const t of [0,5,30,120,600])for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const c=integrateRay(volume,cameraRay(x,y,1.7),t,48);assert.ok(c.every(v=>v>=0));assert.ok(luminance(c)<=FOG.maxLuminance+1e-12);
  }
});
test('advected field changes without a discrete time reset; zero wind/warp stays fixed',()=>{
  const p=[4,1.6,13];
  assert.equal(densityAt(volume,p,0,{wind:0,warp:0}),densityAt(volume,p,600,{wind:0,warp:0}));
  assert.notEqual(densityAt(volume,p,0),densityAt(volume,p,600));
  assert.ok(Math.abs(densityAt(volume,p,120)-densityAt(volume,p,120.0001))<1e-6);
  for(const level of FOG.levels){const [w,h]=renderSize(1440,850,level);assert.ok(w<=640&&h<=640&&w*h<=level.budget+640)}
});
