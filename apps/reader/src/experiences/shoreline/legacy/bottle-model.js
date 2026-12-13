import {WORLD_SPEC} from '../../../../../../world-tokens.js';
import {between,clamp,sampleBottle,smooth} from '../../../../../../world-encounter.js';
const B=WORLD_SPEC.bottleArrival;
export function createBottle(world,rng=Math.random){
 let id=null,phase='empty',start=0,duration=0,serial=0;const recent=[];
 function next(t,first=false){const a=sampleBottle(world,recent,rng);id=a?.id??null;phase=id?'drifting':'empty';start=t;duration=between(first?B.initialArrivalSeconds:B.driftSeconds,rng);serial++;if(id){recent.push(id);if(recent.length>Math.min(12,Math.max(1,world.pages.length-1)))recent.shift()}}
 function tick(t){if(phase==='drifting'&&t>=start+duration){phase='arrived';start=t;duration=0}else if(phase==='releasing'&&t>=start+duration)next(t)}
 function receive(){if(!['drifting','arrived'].includes(phase)||!id)return null;phase='open';return world.byId.get(id)}
 function release(t,instant=false){if(!id)return;if(instant)next(t);else{phase='releasing';start=t;duration=between(B.releaseSeconds,rng)}}
 function settle(){if(phase==='drifting'){phase='arrived';duration=0}}
 function progress(t){return duration>0?smooth(clamp((t-start)/duration,0,1)):1}
 next(0,true);
 return {tick,receive,release,settle,progress,get id(){return id},get phase(){return phase},get serial(){return serial}};
}
