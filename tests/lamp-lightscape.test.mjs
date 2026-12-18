import test from 'node:test';
import assert from 'node:assert/strict';
import {createCity,isObscured} from '../apps/reader/src/experiences/lamp/model.js';
import {createLightscape,sampleBeacon,sampleOffice,sampleTraffic,sampleLightscape,AMBIENT_INTERVAL,mastFor} from '../apps/reader/src/experiences/lamp/lightscape.js';
const pages=Array.from({length:80},(_,i)=>({id:i.toString(16).padStart(24,'0'),title:'記事'+i}));
const city=createCity(324,pages),lights=createLightscape(city);
test('architecture-bound context lights remain independent of article identity and never overlap article windows',()=>{
  assert.equal(lights.beacons.length,13);assert.equal(lights.beacons.filter(b=>b.steady).length,4);
  assert.equal(lights.office.length,13);assert.equal(lights.residential.length,21);assert.ok(lights.streetLights.length>100);assert.ok(lights.traffic.length>=5);
  assert.deepEqual(lights,createLightscape(createCity(53,pages)));
  const keys=new Set(city.rooms.map(r=>r.key));
  for(const q of [...lights.office.flatMap(p=>p.windows),...lights.residential]){
    assert.ok(!keys.has(q.key));keys.add(q.key);assert.equal(isObscured(q,city.buildings),false);
  }
  assert.deepEqual(keys,lights.reserved);
  for(const b of lights.beacons){
    const host=city.buildings.find(q=>q.id===b.building);
    assert.ok(b.y>host.h);assert.equal(isObscured(b,city.buildings),false);
    assert.equal(b.x,mastFor(host).x);assert.equal(b.z,mastFor(host).z);
  }
});
test('beacons have independent periodic phases, steady lights and bounded eased edges',()=>{
  const b={period:3000,offset:0,rise:130,hold:230,fall:230,steady:false};
  const at=t=>sampleBeacon(b,t);
  assert.equal(at(0).level,.055);assert.equal(at(130).level,1);assert.equal(at(360).level,1);
  assert.ok(at(475).level>.055&&at(475).level<1);assert.ok(Math.abs(at(590).level-.055)<1e-8);
  assert.equal(at(900).nextEventMs,3000);
  assert.equal(at(3300).level,at(300).level);
  assert.equal(sampleBeacon({...b,steady:true},33).nextEventMs,Infinity);
  assert.equal(new Set(lights.beacons.filter(b=>!b.steady).map(b=>b.period)).size,9);
  assert.equal(AMBIENT_INTERVAL,1000/18);
});
test('office changes together by floor on independent minute-scale intervals',()=>{
  const f={onMs:720000,offMs:1080000,offset:0};
  assert.equal(sampleOffice(f,0).level,0);
  assert.equal(sampleOffice(f,225).level,.5);
  assert.equal(sampleOffice(f,450).level,1);
  assert.equal(sampleOffice(f,720000).level,1);
  assert.equal(sampleOffice(f,720225).level,.5);
  assert.equal(sampleOffice(f,720450).level,0);
  assert.equal(sampleOffice(f,720450).nextEventMs,1800000);
});
test('traffic moves on valid ground corridors, may stop, and is occluded by nearer buildings',()=>{
  let visible=0,stopped=0;
  for(const r of lights.traffic){
    for(let age=0;age<r.period;age+=250){
      const t=(age-r.offset+r.period)%r.period,s=sampleTraffic(r,t,city.buildings);
      if(s.visible){
        visible++;assert.equal(isObscured(s,city.buildings),false);
        assert.ok(!city.buildings.some(b=>s.z>=b.z&&s.z<=b.z+b.depth&&s.x>=b.x-b.w/2&&s.x<=b.x+b.w/2));
      }
      if(s.x!==undefined&&!s.moving&&!s.transitioning)stopped++;
      assert.ok(s.nextEventMs>t);
    }
  }
  assert.ok(visible>20);assert.ok(stopped>0);assert.notDeepEqual(sampleLightscape(lights,0,city.buildings),sampleLightscape(lights,1300,city.buildings));
  assert.deepEqual(sampleLightscape(lights,1000,city.buildings),sampleLightscape(lights,1000,city.buildings));
});
