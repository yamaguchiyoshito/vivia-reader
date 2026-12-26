import test from 'node:test';
import assert from 'node:assert/strict';
import {MEMORY_WAVES as D} from '../apps/reader/src/experiences/shoreline/design/memory-tokens.js';
import {createWaveClock,travelDistance,propagationSpeed,pulseShape} from '../apps/reader/src/experiences/shoreline/model/waves.js';
import {projectShore} from '../apps/reader/src/experiences/shoreline/model/geometry.js';
import {createShore,WRACK} from '../apps/reader/src/experiences/shoreline/model/shore.js';
import {createShoreDrift} from '../apps/reader/src/experiences/shoreline/model/drift.js';
const pages=Array.from({length:90},(_,i)=>({id:String(i),title:'word '+i}));
const world={pages,byId:new Map(pages.map(p=>[p.id,p])),oldIds:new Set(),visited:new Set(),last:null};
test('100 seeds: dynamic swash has continuous boundaries, overlapping pulses, varied energy and independent parcel velocity',()=>{
 let overlap=0,reversal=0,peakSpeed=0,spanMin=Infinity,spanMax=0,energyKinds=new Set();
 const sampleSpeeds=[],ranges=[];
 for(let seed=0;seed<100;seed++){
  const clock=createWaveClock(seed),events=clock.eventsThrough(160);
  assert.deepEqual(events,createWaveClock(seed).eventsThrough(160));
  let lo=Infinity,hi=-Infinity;
  for(const e of events){
   energyKinds.add(e.band);
   assert.ok(e.quietGap?e.period>=9&&e.period<=12:e.period>=4.8&&e.period<=8.2);
   assert.ok(e.duration===e.rise+e.dwell+e.fall);
   assert.ok(e.amplitude>=.025&&e.amplitude<=.17);
   assert.equal(pulseShape(e,0).value,0);
   assert.equal(pulseShape(e,e.rise).value,1);
   assert.equal(pulseShape(e,e.duration).value,0);
   for(const s of [.08,.5,.92]){
    const a=clock.arrival(e,s);
    assert.ok(a>=e.start&&a<=e.start+1.8+1e-9);
    for(const b of [a,a+e.rise,a+e.rise+e.dwell,a+e.duration,a+e.duration+e.recovery]){
     const x=clock.sample(s,b-1e-5),y=clock.sample(s,b+1e-5);
     assert.ok(Math.abs(x.front-y.front)<1e-5);
    }
    const q=clock.crest(e,s,a-2),z=clock.crest(e,s,a-.000001);
    assert.ok(q&&z&&q.id===e.id&&q.d>z.d&&z.alpha<1e-6);
    assert.ok(Math.abs(z.n-clock.sample(s,a).front)<1e-6);
   }
  }
  for(let t=0;t<=150;t+=.25){
   const p=clock.sample(.5,t),before=clock.sample(.5,t-.001),after=clock.sample(.5,t+.001);
   assert.ok(Math.abs((after.front-before.front)/.002-p.velocity)<.001);
   assert.ok(Math.abs(p.flow)<=D.incident.flowMax+1e-9);
   assert.ok(p.runup>=0&&p.runup<=D.incident.frontRunupMax);
   assert.ok(p.retreat>=0&&p.retreat<=D.incident.frontRetreatMax);assert.ok(p.front>=-.191&&p.front<=.321);
   if(p.activeCount>1)overlap++;
   if(p.flow<-.002&&p.velocity>.002)reversal++;
   const y1=projectShore(.5,before.front,1440,700).y,y2=projectShore(.5,after.front,1440,700).y;
   const speed=(y2-y1)/.002;if(speed>0)sampleSpeeds.push(speed);
   peakSpeed=Math.max(peakSpeed,speed);lo=Math.min(lo,p.front);hi=Math.max(hi,p.front);
  }
  const span=hi-lo;ranges.push(span);spanMin=Math.min(spanMin,span);spanMax=Math.max(spanMax,span)
 }
 assert.ok(overlap>1000);assert.ok(reversal>100);assert.equal(energyKinds.size,3);
 assert.ok(spanMin>.055);assert.ok(peakSpeed>25&&peakSpeed<360);
 sampleSpeeds.sort((a,b)=>a-b);ranges.sort((a,b)=>a-b);
 console.log('Dynamic swash diagnostics',JSON.stringify({seeds:100,overlap,reversal,peakProjectedSpeed:peakSpeed,positiveSpeedP95:sampleSpeeds[Math.floor(sampleSpeeds.length*.95)],minWorldSpan:spanMin,maxWorldSpan:spanMax,medianWorldSpan:ranges[50]}));
});
test('offshore slows in shallows while projection increases apparent motion',()=>{
 const c=propagationSpeed(4),near=propagationSpeed(.12);
 assert.ok(c>near);
 assert.ok(Math.abs((travelDistance(10.0001)-travelDistance(9.9999))/.0002-propagationSpeed(travelDistance(10)))<1e-8);
 const p=(n,speed)=>(projectShore(.5,n+speed*.001,1440,700).y-projectShore(.5,n-speed*.001,1440,700).y)/.002;
 assert.ok(p(-4,c)<p(-1,propagationSpeed(1)));assert.ok(p(-1,propagationSpeed(1))<p(-.12,near));
});
test('independent encounter intervals and actual exposure remain stable',()=>{
 const m=createShore(world,42),b=createShore(world,42);
 let count=0,seen=new Set();
 for(let t=0;t<=600;t+=.25){
  m.tick(t,4);b.waves.sample(.5,t);assert.deepEqual(m.waves.sample(.5,t),b.waves.sample(.5,t));
  for(const w of m.words)if(!seen.has(w.key)){seen.add(w.key);count++;assert.ok(m.waves.sample(w.s,w.born).front<=w.n-.006+1e-6)}
 }
 const times=m.encounterTimes;
 const [low,high]=WRACK.intervalSeconds;
 assert.ok(times.length>=Math.floor(590/high)&&times.length<=Math.ceil(600/low)+1);assert.ok(count>=5&&count<=times.length*2);
 for(let i=1;i<times.length;i++)assert.ok(times[i]-times[i-1]>=low-1e-9&&times[i]-times[i-1]<=high+1e-9);
});
test('bottle retains identity through wet grounding and refloat',()=>{
 let refloat=0,ground=0;
 for(let seed=0;seed<24;seed++){
  const w=createWaveClock(seed),m=createShoreDrift(world,w,seed);
  let prev=null,serial=0,id=null,previousGrounded=false;
  for(let t=0;t<300;t+=.1){
   m.advance(t);const p=m.pose(1440,700,t);
   if(m.phase==='quiet'){prev=null;continue}
   if(m.serial!==serial){id=m.id;serial=m.serial;prev=null;previousGrounded=false}
   assert.equal(m.id,id);
   if(p.grounded)ground++;
   if(previousGrounded&&!p.grounded&&m.phase==='stranded')refloat++;
   if(prev)assert.ok(Math.abs(p.y-prev.y)<30);
   previousGrounded=p.grounded;prev=p
  }
 }
 assert.ok(ground>0&&refloat>0);console.log('Ground/refloat',ground,refloat);
});
