import {FOG,densityAt} from './volume-model.js?v=situated2';
export const WORDS=Object.freeze({enter:.48,exit:.36,enterMs:1500,exitMs:2000,maxVisible:3,raySteps:12});
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function hash(seed,i,j=0){
  let h=seed^Math.imul(i+1,0x9e3779b1)^Math.imul(j+1,0x85ebca77);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export function seedRandom(seed){let i=0;return ()=>hash(seed,i++)}
const rad=d=>d*Math.PI/180;
const ranges=[[6,12],[14,24],[28,42]];
// Coordinates depend only on the world seed and slot, never content or viewport.
export function createWordField(pool,seed){
  const r=seedRandom(seed^0x4f9cf731),anchors=[],positions=[];
  const yaws=[[-8,-3],[15,32],[3,8],[-32,-15],[12,35],[-35,-12]];
  for(let slot=0;slot<6;slot++){
    const band=Math.floor(slot/2),[a,b]=ranges[band],[c,d]=yaws[slot];
    let p;
    for(let retry=0;retry<24;retry++){
      const z=a+(b-a)*r(),yaw=c+(d-c)*r(),y=.9+1.6*r();
      p=[z*Math.tan(rad(yaw)),y,z];
      if(positions.every(q=>Math.hypot(p[0]/p[2]-q[0]/q[2],(p[1]-FOG.eye)/p[2]-(q[1]-FOG.eye)/q[2])>.095))break;
    }
    positions.push(p);
    anchors.push({slot,band,anchor:p,seed:Math.floor(r()*2**32),interval:90+70*r(),phase:160*r()});
  }
  const shuffled=[...pool];
  for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
  return shuffled.slice(0,6).map((article,i)=>({...anchors[i],article}));
}
export function worldPose(entity,timeS){
  const t=(timeS+entity.phase)/entity.interval,k=Math.floor(t),f=t-k,s=f*f*(3-2*f);
  return entity.anchor.map((v,i)=>{const knot=n=>i===2?.65*(hash(entity.seed,n,0)*2-1)+.35*(hash(entity.seed,n,2)*2-1):hash(entity.seed,n,i)*2-1;const a=knot(k),b=knot(k+1);return v+[.65,.18,.4][i]*(a+(b-a)*s)});
}
export function projectPoint([x,y,z],w,h){
  const f=h/(2*Math.tan(rad(FOG.fov/2)));
  return {x:w/2+f*x/z,y:h/2-f*(y-FOG.eye)/z};
}
export function transmittance(volume,position,t,sample=densityAt){
  if(!position.every(Number.isFinite)||position[2]<=0||position[1]<0)return 0;
  const delta=[position[0],position[1]-FOG.eye,position[2]],ds=Math.hypot(...delta)/WORDS.raySteps;
  if(!ds||ds*WORDS.raySteps>FOG.far)return 0;
  let optical=0;
  for(let i=0;i<WORDS.raySteps;i++){
    const f=(i+.5)/WORDS.raySteps;
    optical+=sample(volume,[delta[0]*f,FOG.eye+delta[1]*f,delta[2]*f],t)*ds;
  }
  return Math.exp(-optical);
}
export const visibilityState=()=>({natural:false,enterSince:null,exitSince:null});
export function advanceVisibility(state,T,ms){
  if(state.natural){
    state.enterSince=null;
    if(T<=WORDS.exit){state.exitSince??=ms;if(ms-state.exitSince>=WORDS.exitMs){state.natural=false;state.exitSince=null}}
    else state.exitSince=null;
  }else{
    state.exitSince=null;
    if(T>=WORDS.enter){state.enterSince??=ms;if(ms-state.enterSince>=WORDS.enterMs){state.natural=true;state.enterSince=null}}
    else state.enterSince=null;
  }
  return state.natural;
}
export function bounds(p,size){return {left:p.x-size.w/2,right:p.x+size.w/2,top:p.y-size.h/2,bottom:p.y-size.h/2+size.h+size.tail}}
export function inside(r,w,h,pad){return r.left>=pad&&r.right<=w-pad&&r.top>=pad&&r.bottom<=h-pad}
export function overlap(a,b,gap=12){return a.left<b.right+gap&&a.right+gap>b.left&&a.top<b.bottom+gap&&a.bottom+gap>b.top}
export function clampPoint(p,size,w,h,pad=8){
  return {x:clamp(p.x,pad+size.w/2,Math.max(pad+size.w/2,w-pad-size.w/2)),y:clamp(p.y,pad+size.h/2,Math.max(pad+size.h/2,h-pad-size.h/2-size.tail))};
}
export function selectVisible(candidates,w,h){
  const ordered=[...candidates].sort((a,b)=>Number(b.protected)-Number(a.protected)||Number(b.previous)-Number(a.previous)||a.slot-b.slot),out=[];
  for(const c of ordered){
    if(out.length>=WORDS.maxVisible)break;
    if(!c.protected&&(!c.eligible||!inside(c.rect,w,h,c.previous?8:16)||out.some(o=>overlap(o.rect,c.rect))))continue;
    out.push(c);
  }
  return out;
}
