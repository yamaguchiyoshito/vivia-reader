import {WORLD_SPEC} from './world-tokens.js';
import {clamp,smooth,between,choose,eligible} from './world-encounter.js';
const S=WORLD_SPEC.shoreline;
export function shoreOpacity(age){
 if(age<0)return 0;
 if(age<S.fadeInSeconds)return smooth(age/S.fadeInSeconds);
 if(age<S.fadeInSeconds+S.holdSeconds)return 1;
 return 1-smooth((age-S.fadeInSeconds-S.holdSeconds)/S.fadeOutSeconds);
}
export function createShore(world,rng=Math.random){
 let start=0,period=between(S.wavePeriodSeconds,rng),amplitude=between(S.waveAmplitudeRatio,rng),fired=false,serial=0;
 const words=[],history=new Map();
 function remember(a){history.delete(a.id);history.set(a.id,a);while(history.size>S.historyMax)history.delete(history.keys().next().value)}
 function add(time,limit,staticWord=false){if(!world.pages.length)return;
   const active=new Set(words.map(w=>w.id));let pool=world.pages.filter(p=>!active.has(p.id)&&!history.has(p.id));
   if(!pool.length)pool=world.pages.filter(p=>!active.has(p.id));if(!pool.length||words.length>=limit)return;
   const p=choose(pool,rng),slot=[0,1,2,3].find(i=>!words.some(w=>w.slot===i));
   if(slot===undefined)return;words.push({key:++serial,id:p.id,slot,born:time-(staticWord?S.fadeInSeconds:0),held:false});remember(p);
 }
 function tick(time,limit){
   for(let i=words.length-1;i>=0;i--)if(!words[i].held&&shoreOpacity(time-words[i].born)<=0&&time>words[i].born)words.splice(i,1);
   while(time>=start+period){start+=period;period=between(S.wavePeriodSeconds,rng);amplitude=between(S.waveAmplitudeRatio,rng);fired=false}
   const phase=clamp((time-start)/period,0,1);
   if(phase>=.34&&!fired){fired=true;if(rng()<S.occurrenceProbability){const n=1+Math.floor(rng()*2);for(let i=0;i<n;i++)add(time,limit)}}
   return amplitude*(1-Math.cos(phase*2*Math.PI))/2;
 }
 function hold(word,on,time){if(on){word.held=true}else if(word.held){word.held=false;word.born=time-S.fadeInSeconds}}
 return {words,history,tick,add,hold,opacity:(word,t)=>word.held?1:shoreOpacity(t-word.born)};
}
