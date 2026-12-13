import test from 'node:test';import assert from 'node:assert/strict';import {createShoreDrift,bottleLength} from '../apps/reader/src/experiences/shoreline/model/drift.js';import {createWaveClock,perspective,projectShore,unprojectShore,normalAtY,projectLength,visibleSpan} from '../apps/reader/src/experiences/shoreline/model/geometry.js';const pages=Array.from({length:20},(_,i)=>({id:String(i),title:'word '+i}));const world={pages,byId:new Map(pages.map(p=>[p.id,p])),oldIds:new Set(),visited:new Set(),last:null};test('quiet period and stable sealed identity',()=>{const m=createShoreDrift(world,createWaveClock(42),42);m.advance(29);assert.equal(m.phase,'quiet');m.advance(61);assert.ok(m.id);const id=m.id;m.hold(true);m.advance(100);assert.equal(m.id,id);assert.equal(m.receive(100).id,id);m.release(100,true);assert.equal(m.phase,'quiet');assert.equal(m.id,null)});test('static access without waiting',()=>{const m=createShoreDrift(world,createWaveClock(1),1);assert.ok(m.receive(0,true));m.release(0,true);assert.equal(m.phase,'quiet')});
test('physical trajectory and fixed identity over 100 seeds',()=>{for(let seed=0;seed<100;seed++){const m=createShoreDrift(world,createWaveClock(seed),seed);let seen=false,landed=false,id=null,serial=0;for(let t=0;t<=300;t++){m.advance(t);const p=m.pose(1440,850,t);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.wet>=0&&p.wet<=1);if(m.phase==='drifting'||m.phase==='stranded'){seen=true;if(m.serial===serial)assert.equal(m.id,id);else{serial=m.serial;id=m.id}if(m.phase==='stranded')landed=true}}assert.ok(seen&&landed,'seed '+seed)}});


test('constant bottle dimension and shared depth projection',()=>{
 for(const W of [390,768,1440])for(const s of [.16,.5,.82]){
  let prev=0;for(const n of [-6,-4,-2,-1,-.3,0,.05]){
   const p=projectShore(s,n,W,700),size=bottleLength(W,700,s,n);
   assert.ok(Math.abs(size/projectLength(W,700,s,n)-1)<1e-9);
   assert.ok(Math.abs(size/p.scale-Math.min(W*.20,700*.18))<1e-8);
   assert.ok(size>prev);prev=size;
  }
  const a=projectShore(s,-4).y,b=projectShore(s,-3).y,c=projectShore(s,-2).y,d=projectShore(s,-1).y;
  assert.ok(b-a<c-b&&c-b<d-c);
 }
});
test('common projection inverse also works beyond screen edges',()=>{
 for(const s of [-3,-1,0,.13,.5,.87,1,2,4])for(const n of [-7,-3,-.34,0,.1]){
  const p=projectShore(s,n,1440,850),q=unprojectShore(p.x,p.y,1440,850);
  assert.ok(Math.abs(s-q.s)<1e-7&&Math.abs(n-q.n)<1e-7,JSON.stringify({s,n,q}));
 }
});
test('100 seeds: first natural bottle starts fully above screen and enters at the top',()=>{
 for(let seed=0;seed<100;seed++){
  const m=createShoreDrift(world,createWaveClock(seed),seed);
  let spawned=false,entered=false,landed=false,previous=null,id=null;
  for(let t=0;t<=180;t+=.2){
   m.advance(t);if(m.phase==='quiet')continue;
   const p=m.pose(1440,700,t);
   if(!spawned){spawned=true;id=m.id;assert.ok(p.y+p.length*.52<0,'spawn '+seed)}
   if(!entered&&p.y+p.length*.52>0){entered=true;assert.ok(p.y/700<.04,'entry '+seed)}
   if(m.phase==='stranded'){landed=true;break}
   assert.equal(m.id,id);if(previous)assert.ok(Math.abs(p.y-previous.y)<24,'jump '+seed);
   previous=p;
  }
  assert.ok(spawned&&entered&&landed,'seed '+seed)
 }
});
