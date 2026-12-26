// VDS-WLD-139/141: words are anchored by an exposure event; physical RNG is independent.
import {SHORE_SPEC as S,LIMINAL_SPEC as L} from '../design/tokens.js?v=vds0200-memory1';
import {createWaveClock,projectShore} from './geometry.js?v=vds0200-memory1';
import {smooth,choose,seededRandom,between} from '../../../runtime/world/encounter.js';
import {DYNAMIC_SPEC as D} from '../design/dynamic-tokens.js?v=vds0200-memory1';
// 打ち上げ線: Reader tuning. A title is laid near the top of a wave's reach and stays until
// water covers that place again, so the titles lie along the line the water came to.
// Not part of the pinned VDS profiles; the values are scene proportions, not measurements.
export const WRACK=Object.freeze({
 reach:Object.freeze([.86,.94]),coverMargin:.010,fadeBand:.012,
 intervalSeconds:Object.freeze([7,11]),probability:1,secondWordProbability:.4,anchorMinSeparationRatio:.08,
 desktopMax:7,mobileMax:4
});
export function shoreOpacity(age){
 if(age<0)return 0;
 if(age<S.fadeInSeconds)return smooth(age/S.fadeInSeconds);
 if(age<S.fadeInSeconds+S.holdSeconds)return 1;
 return 1-smooth((age-S.fadeInSeconds-S.holdSeconds)/S.fadeOutSeconds);
}
export function createShore(world,rng=Math.random){
 const seed=typeof rng==='number'?rng>>>0:Math.floor(rng()*0xffffffff)>>>0;
 const waves=createWaveClock(seed^0xc77a5),manual=seededRandom(seed^0x555af),articleRng=seededRandom(seed^0x81b75);
 const words=[],history=new Map(),seen=new Set(),pending=[],encounterRng=seededRandom(seed^0x2bf031),encounterTimes=[];let nextEvent=0,serial=0,lastTime=0,nextEncounter=between(WRACK.intervalSeconds,encounterRng)*.45;
 const lifetime=S.fadeInSeconds+S.holdSeconds+S.fadeOutSeconds;
 // Only what the visitor picked up stays in the residue. What the water took back is not recorded.
 function keep(a){if(!a)return;history.delete(a.id);history.set(a.id,a);while(history.size>S.historyMax)history.delete(history.keys().next().value)}
 const covered=(w,time)=>waves.sample(w.s,time).front>=w.n+WRACK.coverMargin;
 function age(w,t){return (w.held?w.heldAt:t)-w.born}
 function validAnchor(anchor){
  if(!anchor)return false;const p=projectShore(anchor.s,anchor.n);
  if(p.x<.13||p.x>.87||p.y<.20||p.y>.87)return false;
  return words.every(w=>Math.abs(w.s-anchor.s)>=WRACK.anchorMinSeparationRatio||Math.abs(projectShore(w.s,w.n).y-p.y)>.12)
 }
 function manualAnchor(time){
  for(let i=0;i<24;i++){const s=.16+manual()*.68,n=waves.sample(s,time).front+.017+manual()*.055,a={s,n,waveId:null};if(validAnchor(a))return a}
  return null
 }
 function add(time,limit,staticWord=false,anchor=null){
  if(!world.pages.length||words.length>=limit)return null;
  if(!anchor)anchor=manualAnchor(time);
  if(!validAnchor(anchor))return null;
  const active=new Set(words.map(w=>w.id));let pool=world.pages.filter(p=>!active.has(p.id)&&!seen.has(p.id));
  if(!pool.length)pool=world.pages.filter(p=>!active.has(p.id));
  const p=choose(pool,articleRng);if(!p)return null;
  const w={key:++serial,id:p.id,s:anchor.s,n:anchor.n,waveId:anchor.waveId,born:time-(staticWord?S.fadeInSeconds:0),held:false,heldAt:null,manual:staticWord};
  words.push(w);seen.add(p.id);return w
 }
 function plan(event){
  const r=seededRandom(seed^Math.imul(event.id+1,0x9e3779b9)^0xa7c21);
  if(r()>=WRACK.probability)return;
  const count=r()<WRACK.secondWordProbability?2:1;
  for(let j=0;j<count;j++){
   const s=.16+r()*.68,anchor=waves.exposure(event,s,WRACK.reach[0]+r()*(WRACK.reach[1]-WRACK.reach[0]));
   if(anchor)pending.push(anchor)
  }
 }
 function tick(time,limit){
  time=Math.max(lastTime,time);lastTime=time;
  // A title leaves when the water reaches it again, not after a set number of seconds.
  for(let i=words.length-1;i>=0;i--)if(!words[i].held&&!words[i].manual&&covered(words[i],time))words.splice(i,1);
  for(let i=words.length-1;i>=0;i--)if(!words[i].held&&words[i].manual&&age(words[i],time)>=lifetime)words.splice(i,1);
  const events=waves.eventsThrough(time);
  while(nextEvent<events.length){
   const e=events[nextEvent++];if(e.start<nextEncounter)continue;
   encounterTimes.push(nextEncounter);nextEncounter+=between(WRACK.intervalSeconds,encounterRng);plan(e)
  }
  pending.sort((a,b)=>a.due-b.due);
  while(pending.length&&pending[0].due<=time){
   const anchor=pending.shift();
   if(time-anchor.due<lifetime&&waves.sample(anchor.s,time).front<=anchor.n-L.encounter.exposureThreshold+1e-7)add(anchor.due,limit,false,anchor)
  }
  return waves.sample(.5,time).runup
 }
 function hold(w,on,time){
  if(on&&!w.held){w.held=true;w.heldAt=time}
  else if(!on&&w.held){w.born+=Math.max(0,time-w.heldAt);w.held=false;w.heldAt=null}
 }
  // It fades as the water comes up to it and is gone when it is covered.
 function opacity(w,t){
  if(w.held)return 1;
  if(w.manual)return shoreOpacity(age(w,t));
  return smooth(age(w,t)/S.fadeInSeconds)*Math.max(0,Math.min(1,(w.n+WRACK.coverMargin-waves.sample(w.s,t).front)/WRACK.fadeBand));
 }
 return{seed,waves,words,history,keep,tick,add,hold,age,get encounterTimes(){return encounterTimes.slice()},opacity};
}
