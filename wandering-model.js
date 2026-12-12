import {WORLD_SPEC} from './world-tokens.js';
import {clamp,seededRandom,sampleWalk} from './world-encounter.js';
export function createWalk(world,seed){
 const rng=seededRandom(seed),route=[];
 let position=0,target=0,start=0,started=0;
 function ensure(n){while(route.length<=n&&world.pages.length){const i=route.length,p=sampleWalk(world,route[i-1]?.id,route.slice(-Math.min(16,world.pages.length-1)).map(a=>a.id),rng);if(!p)break;route.push({id:p.id,side:i%2===0?-1:1,offset:(rng()-.5)*.065});}return route}
 function advance(now){if(position===target)return position;const t=clamp((now-started)/WORLD_SPEC.wandering.settleMaxMs,0,1);position=start+(target-start)*(1-Math.pow(1-t,3));if(t===1)position=target;return position}
 function move(delta,now,instant=false){advance(now);start=position;target=Math.max(0,target+clamp(delta,-3,3));started=now;if(instant)position=target;ensure(Math.ceil(target)+10);return target}
 function stop(){target=position;start=position}
 function center(s){return Math.sin(s*.63+seed*.000001)*.12+Math.sin(s*.23+1.4)*.17}
 ensure(10);
 return {seed,route,ensure,move,advance,stop,center,get position(){return position},get target(){return target}};
}
export function projectWalk(w,h,walk,d){
 const p=1/(1+Math.max(0,d)*.66),x=w*(.5+(walk.center(walk.position+d)-walk.center(walk.position))*p);
 return {x,y:h*(.30+.70*p),half:w*(.014+.20*p),scale:p};
}
