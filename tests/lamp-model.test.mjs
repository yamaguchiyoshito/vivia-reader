import test from 'node:test';
import assert from 'node:assert/strict';
import {createCity, sampleRoom, initialPhase, hitTargets, viewBounds, LAMP, windowRect, isObscured, skyline, facadeWindows} from '../apps/reader/src/experiences/lamp/model.js';
const pages=Array.from({length:60},(_,i)=>({id:i.toString(16).padStart(24,'0'),title:'記事'+i}));
test('30 independent fixed windows; identity is deterministic and viewport independent',()=>{
  const city=createCity(324,pages); assert.equal(city.rooms.length,LAMP.windows);
  assert.deepEqual(city,createCity(324,pages));
  assert.equal(new Set(city.rooms.map(r=>r.article.id)).size,30);
  assert.equal(new Set(city.rooms.map(r=>r.seed)).size,30);
  for(const w of [320,390,768,1440]){
    const targets=hitTargets(city.rooms.filter(r=>sampleRoom(r,0).lit),w,850);
    assert.ok(targets.length>=1);
    const bounds=viewBounds(w,850);
    for(const t of targets){assert.ok(t.w>=44&&t.h>=44);assert.ok(t.x>=bounds.left&&t.x+t.w<=bounds.right)}
    for(const [i,a] of targets.entries())for(const b of targets.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
  }
  const one=createCity(324,pages.slice(0,1));assert.ok(hitTargets(one.rooms.filter(r=>sampleRoom(r,0).lit),320,850).length>=1);
});
test('length-biased initial phases and bounded alternating dwell times',()=>{
  let on=0;
  for(let seed=0;seed<4000;seed++){
    const p=initialPhase(seed);on+=Number(p.on);
    const bounds=p.on?LAMP.onMs:LAMP.offMs;
    assert.ok(p.duration>=bounds[0]&&p.duration<=bounds[1]);assert.ok(-p.startMs<=p.duration);
  }
  assert.ok(on/4000>.25&&on/4000<.32);
  for(const r of createCity(42,pages).rooms){
    const t=r.initial.startMs+r.initial.duration, next=sampleRoom(r,t);
    assert.equal(next.on,!r.initial.on);assert.equal(next.phaseIndex,1);
    assert.ok(next.nextEventMs>t);
  }
});
test('single rises and falls with local ceiling-to-desk overlap, no breathing',()=>{
  const r={seed:21,initial:{index:0,on:true,startMs:0,duration:240000,kind:'ceiling',exchange:120000,delay:1000,final:'desk'}};
  const at=t=>sampleRoom(r,t);
  assert.equal(at(0).ceiling,0);assert.equal(at(90).ceiling,.5);assert.equal(at(180).ceiling,1);
  assert.equal(at(180).transitioning,false);assert.equal(at(180).nextEventMs,120000);
  assert.equal(at(120090).desk,.5);assert.equal(at(120090).ceiling,1);
  assert.equal(at(121080).ceiling,.5);assert.equal(at(121160).ceiling,0);assert.equal(at(121160).desk,1);
  assert.equal(at(240000).desk,1);assert.equal(at(240080).desk,.5);assert.equal(at(240160).desk,0);
  assert.equal(at(240160).lit,false);assert.equal(at(240160).transitioning,false);
});

test('distant city has four architectural layers and small unobscured source windows',()=>{
  const city=createCity(324,pages);
  assert.equal(LAMP.eye,62);assert.equal(city.buildings.length,89);
  assert.deepEqual([...new Set(city.buildings.map(b=>b.layer))],[0,1,2,3]);
  assert.ok(city.buildings.every(b=>b.z>=180&&b.z<=1160));
  assert.deepEqual(city.buildings,skyline());
  assert.ok(city.buildings.reduce((n,b)=>n+facadeWindows(b).length,0)>20000);
  assert.deepEqual(createCity(100,pages).rooms.map(r=>r.key),city.rooms.map(r=>r.key));
  for(const room of city.rooms){
    assert.ok(room.z>=240&&room.z<=620);assert.equal(isObscured(room,city.buildings),false);
    const r=windowRect(room,1440,850);assert.ok(r.w>=2&&r.w<=11);assert.ok(r.h<=11);
  }
});
