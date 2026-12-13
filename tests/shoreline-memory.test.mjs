import test from 'node:test';
import assert from 'node:assert/strict';
import {MEMORY_SPEC as M,MEMORY_WAVES as D} from '../apps/reader/src/experiences/shoreline/design/memory-tokens.js';
import {createWaveClock,pulseShape} from '../apps/reader/src/experiences/shoreline/model/waves.js';
import {projectShore} from '../apps/reader/src/experiences/shoreline/model/geometry.js';
import {createSurfaceFields} from '../apps/reader/src/experiences/shoreline/model/residue.js';
import {surfacePigment} from '../apps/reader/src/experiences/shoreline/rendering/renderer.js';
const quantile=(values,q)=>{const a=[...values].sort((x,y)=>x-y),p=(a.length-1)*q,i=Math.floor(p);return a[i]+(a[Math.min(a.length-1,i+1)]-a[i])*(p-i)};
test('signed retreat is smooth through maximum reach, peak retreat and recovery',()=>{
 const clock=createWaveClock(42);
 for(const e of clock.eventsThrough(120)){
  assert.ok(e.recovery>=3&&e.recovery<=4.5);
  assert.equal(pulseShape(e,e.duration).value,0);
  assert.equal(pulseShape(e,e.duration).retreat,1);
  assert.equal(pulseShape(e,e.duration+e.recovery).retreat,0);
  for(const b of [0,e.rise,e.rise+e.dwell,e.rise+e.dwell+e.fall*D.incident.retreatOnsetFraction,e.duration,e.duration+e.recovery]){
   const a=pulseShape(e,b-1e-5),z=pulseShape(e,b+1e-5);
   // At retreat onset the positive pulse is still moving. Test continuity of both value and slope.
   assert.ok(Math.abs(a.value-z.value)<2e-5&&Math.abs(a.retreat-z.retreat)<2e-5);
   assert.ok(Math.abs(a.derivative-z.derivative)<1e-4&&Math.abs(a.retreatDerivative-z.retreatDerivative)<1e-4)
  }
 }
});
test('100 seeds: 120 s at 10 Hz, measured projected motion and long gaps',()=>{
 const spans=[],full=[],advance=[],retreat=[],overlap=[],gaps=[];let negative=0;
 for(let seed=0;seed<100;seed++){
  const clock=createWaveClock(seed),ys=[];let over=0,count=0;
  for(let k=0;k<=1200;k++){
   const t=k*.1,v=clock.sample(.5,t),p=projectShore(.5,v.front,1440,700);
   assert.ok(Number.isFinite(p.y)&&v.retreat>=0&&v.retreat<=.085+1e-9);
   if(v.front<v.tide-.005)negative++;
   if(v.activeCount>1)over++;
   count++;ys.push(p.y);const speed=1.25*700*p.scale*p.scale*v.velocity;
   if(speed>0)advance.push(speed);else retreat.push(-speed);
  }
  spans.push(quantile(ys,.95)-quantile(ys,.05));full.push(Math.max(...ys)-Math.min(...ys));overlap.push(over/count);
  const events=clock.eventsThrough(120).filter(e=>e.start>=0);
  gaps.push(events.filter(e=>e.quietGap).length/events.length);
 }
 const actual={normalSpanPx:quantile(spans,.5),largeSpanPx:quantile(full,.90),advanceSpeedP95:quantile(advance,.95),retreatSpeedP95:quantile(retreat,.95),overlapRatio:quantile(overlap,.5),quietGapRatio:gaps.reduce((a,b)=>a+b,0)/gaps.length};
 const goals=Object.fromEntries(Object.keys(actual).map(k=>[k,{target:M.review[k],actual:actual[k],met:actual[k]>=M.review[k][0]&&actual[k]<=M.review[k][1]}]));
 console.log('Littoral Memory measured targets',JSON.stringify(goals));
 // Functional floor and ceiling are separate from aesthetic calibration goals.
 assert.ok(actual.normalSpanPx>90&&actual.largeSpanPx<260);
 assert.ok(negative>1000&&actual.quietGapRatio>0&&actual.overlapRatio>0);
});
test('residual film is generated only at exposure, drains seaward, and does not become main depth',()=>{
 const make=()=>createSurfaceFields(createWaveClock(27),27,80,64),a=make(),b=make(),M=D.fields.film;
 let wetFilm=0,uncoveredFilm=0;
 for(let t=.25;t<=35;t+=.25){
  a.advance(t);b.advance(t);assert.deepEqual(a.film,b.film);assert.deepEqual(a.wet,b.wet);
  for(let i=0;i<a.film.length;i++){
   const f=a.film[i];assert.ok(Number.isFinite(f)&&f>=0&&f<=M.maxThickness+1e-8);
   if(!a.everWet[i])assert.equal(f,0);
   if(a.depth[i]>0){assert.equal(f,0);wetFilm++}
   else if(f>=M.visibleThreshold)uncoveredFilm++;
  }
  assert.ok(a.drainage.every(x=>x>=0&&x<=M.drainSpeed[1]+1e-8))
 }
 assert.ok(wetFilm>0&&uncoveredFilm>0);
});
test('isolated retreat leaves a visible film, drains without rewetting, and preserves wet ground',()=>{
 // Deterministic prescribed front: a single drawdown, then fixed boundary.
 // Main depth is independently derived from front; no film is used in it.
 const fake={sample(s,t){return {front:t<=1?.14:t<=3?.14-(t-1)*.10:-.06,flow:t>1&&t<3?-.018:0,breaking:0,height:0}},eventsThrough(){return []}};
 const a=createSurfaceFields(fake,7,48,120),col=24,rows=a.rows,cols=a.cols;
 const n=j=>a.nRange[0]+(a.nRange[1]-a.nRange[0])*j/(rows-1);
 const trace=[];
 for(let t=0;t<=14;t+=.1){a.advance(t);let amount=0,center=0;for(let j=0;j<rows;j++){const k=j*cols+col;amount+=a.film[k];center+=a.film[k]*n(j)}
  trace.push({t,amount,center:amount?center/amount:null});}
 const at=t=>trace[Math.round(t*10)],f3=at(3),f5=at(5),f9=at(9);
 assert.ok(f3.amount>0&&f5.amount<f3.amount&&f9.amount<f5.amount);
 assert.ok(f5.center<f3.center);
 let dryWet=0;for(let i=0;i<a.depth.length;i++)if(a.depth[i]===0&&a.wet[i]>.5)dryWet++;
 assert.ok(dryWet>0);assert.ok(a.stats().maxFilm<.002);
 const sand=surfacePigment(0,1,0),film=surfacePigment(0,1,0,.5,.085,[0,0,0],.006);
 assert.notDeepEqual(film,sand);assert.ok(film[1]>sand[1]);
 console.log('Isolated residual film',JSON.stringify({at3:f3,at5:f5,at9:f9}));
});