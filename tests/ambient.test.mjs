import test from 'node:test';
import assert from 'node:assert/strict';
import {AMBIENT_SPEC as spec,atmosphericState,createAmbientClock,paintAtmosphere} from '../apps/reader/src/runtime/animation/ambient.js';

test('clock uses visible active time only and preserves elapsed time on pause',()=>{
 const clock=createAmbientClock();
 assert.equal(clock.tick(0),0);assert.equal(clock.tick(1000),1);
 clock.pause();assert.equal(clock.tick(90000),1);assert.equal(clock.tick(91000),2);
 clock.pause();clock.pause();assert.equal(clock.tick(200000),2);
 assert.equal(createAmbientClock(42).seconds,42);
});
test('state is deterministic, bounded, continuous and coupled',()=>{
 for(let t=0;t<=3600;t+=.25){
  const m=atmosphericState(t);
  for(const [key,p] of [['x',spec.lightPosition],['light',spec.lightStrength],['fog',spec.fog],['tone',spec.skyTone],['reflect',spec.reflection]]){
   assert.ok(m[key]>=p.min-1e-12&&m[key]<=p.max+1e-12,key);
   assert.ok(Math.abs(m[key]-atmosphericState(t+.001)[key])<.0001,key);
  }
  const expected=spec.reflection.min+(spec.reflection.max-spec.reflection.min)*(
   spec.reflection.lightWeight*(m.light-spec.lightStrength.min)/(spec.lightStrength.max-spec.lightStrength.min)+
   spec.reflection.fogWeight*(spec.fog.max-m.fog)/(spec.fog.max-spec.fog.min));
  assert.ok(Math.abs(m.reflect-expected)<1e-12);
 }
 assert.deepEqual(atmosphericState(180),atmosphericState(180));
 assert.notDeepEqual(atmosphericState(0),atmosphericState(180));
 const dist=t=>Object.keys(atmosphericState(0)).reduce((sum,k)=>sum+Math.abs(atmosphericState(t)[k]-atmosphericState(0)[k]),0);
 assert.ok(dist(5)<dist(180));assert.ok(dist(30)<dist(600));
});
test('atmosphere renderer uses separate canvas, bounds and fixed horizon',()=>{
 const calls=[],gradient=()=>({addColorStop:(...a)=>calls.push(['stop',...a])});
 const canvas={clearRect:(...a)=>calls.push(['clear',...a]),fillRect:(...a)=>calls.push(['fill',...a]),createLinearGradient:gradient,createRadialGradient:gradient,save(){},restore(){},beginPath(){},rect:(...a)=>calls.push(['clip',...a]),clip(){}};
 const state=paintAtmosphere(canvas,1000,600,180);
 assert.deepEqual(state,atmosphericState(180));
 assert.deepEqual(calls[0],['clear',0,0,1000,600]);
 assert.ok(calls.some(c=>c[0]==='clip'&&c[2]===600*spec.horizonRatio));
 assert.ok(calls.filter(c=>c[0]==='fill').length>=4);
});
