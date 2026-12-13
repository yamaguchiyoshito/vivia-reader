import {LIMINAL_SPEC as L} from './shoreline-tokens.js?v=vds0180-spatial1';
import {clamp,mix,smooth,between,seededRandom} from './world-encounter.js';
import {SPATIAL_SPEC as V} from './shoreline-spatial-tokens.js?v=vds0180-spatial1';
const P=L.projection,Q=L.wave,TAU=Math.PI*2;
const HORIZON=V.horizonRatio,K=V.depthPerNormalUnit;
export const coastBase=s=>mix(P.baseNear,P.baseFar,s)+P.curveAmplitude*(.75*Math.sin(s*TAU+.7)+.25*Math.sin(s*TAU*2.1+1.2));
// Common rectified ground-plane projection. s labels a point on the shore;
// n is camera-depth displacement in scene units, NOT a screen displacement.
export const shoreDepth=s=>1/(coastBase(clamp(s,0,1))-HORIZON);
export const cameraDepth=(s,n)=>shoreDepth(s)-K*n;
export const worldX=s=>(s-.5)*shoreDepth(s);
export const perspective=(s,n=0)=>1/Math.max(.08,cameraDepth(s,n));
export function projectShore(s,n,W=1,H=1){
 const scale=perspective(s,n);return{x:W*(.5+worldX(s)*scale),y:H*(HORIZON+scale),scale}
}
export function normalAtY(s,yRatio){return(shoreDepth(s)-1/Math.max(.00001,yRatio-HORIZON))/K}
function xDerivative(s){
 if(s<=0||s>=1)return shoreDepth(s);
 const b=coastBase(s),d=P.baseFar-P.baseNear+P.curveAmplitude*(.75*TAU*Math.cos(s*TAU+.7)+.25*TAU*2.1*Math.cos(s*TAU*2.1+1.2)),z=1/(b-HORIZON);
 return z-(s-.5)*d*z*z
}
const TABLE_SIZE=1024,X_TABLE=Float64Array.from({length:TABLE_SIZE+1},(_,i)=>worldX(i/TABLE_SIZE));
export function shoreSAtX(x){
 if(x<=X_TABLE[0])return .5+x/shoreDepth(0);
 if(x>=X_TABLE[TABLE_SIZE])return .5+x/shoreDepth(1);
 let lo=0,hi=TABLE_SIZE;while(hi-lo>1){const m=(lo+hi)>>1;if(X_TABLE[m]<=x)lo=m;else hi=m}
 let s=(lo+(x-X_TABLE[lo])/(X_TABLE[hi]-X_TABLE[lo]))/TABLE_SIZE;
 s-=(worldX(s)-x)/xDerivative(s);return s
}
export function unprojectShore(x,y,W=1,H=1){
 const z=1/Math.max(.00001,y/H-HORIZON),s=shoreSAtX((x/W-.5)*z);
 return{s,n:(shoreDepth(s)-z)/K}
}
export const projectedAreaScale=(s,n)=>Math.abs(xDerivative(s)*K*perspective(s,n)**3);
export function scenePixelUnit(W,H){return Math.min(W*V.bottleLength.widthRatio,H*V.bottleLength.heightRatio)}
export function projectLength(W,H,s,n,length=1){return scenePixelUnit(W,H)*perspective(s,n)*length}
export function visibleSpan(n){return [Math.min(-.02,K*n/(2*shoreDepth(0))-.04),Math.max(1.02,1-K*n/(2*shoreDepth(1))+.04)]}
export function localDelay(s){return Q.alongshoreDelaySeconds[1]*(.50+.32*Math.sin(s*TAU*.7-.85)+.18*Math.sin(s*TAU*1.2+.4))}
const easeDerivative=u=>u<=0||u>=1?0:6*u*(1-u);
export function runupShape(phase,peak,end){
 if(phase<=0||phase>=end)return{value:0,derivative:0};
 if(phase<=peak){const p=phase/peak;return{value:smooth(p),derivative:easeDerivative(p)/peak}}
 const p=(phase-peak)/(end-peak);return{value:1-smooth(p),derivative:-easeDerivative(p)/(end-peak)}
}
export function createWaveClock(seed){
 const rng=seededRandom(seed>>>0),waves=[];
 const tidePeriod=between(Q.tideSeconds,rng),tidePhase=rng()*TAU;
 function add(){
  const period=between(Q.periodSeconds,rng),peak=between(Q.peakPhase,rng),end=between(Q.recedeEndPhase,rng),quiet=rng()<Q.quietWaveProbability;
  const wave={id:waves.length,period,peak,end,quiet,amplitude:between(Q.amplitudeRatio,rng),strength:between(quiet?Q.quietStrength:Q.breakingStrength,rng),phaseSeed:rng()*TAU};
  wave.start=waves.length?waves.at(-1).start+waves.at(-1).period:-period*peak-1.05;
  waves.push(wave);return wave
 }
 add();
 function ensure(t){while(waves.at(-1).start+waves.at(-1).period<=t+1e-9)add()}
 function eventAt(local){ensure(local);let lo=0,hi=waves.length-1;while(lo<hi){const mid=(lo+hi+1)>>1;if(waves[mid].start<=local)lo=mid;else hi=mid-1}return waves[lo]}
 function sample(s,t){
  const delay=localDelay(s),wave=eventAt(t-delay),phase=clamp((t-delay-wave.start)/wave.period,0,1),shape=runupShape(phase,wave.peak,wave.end);
  const variation=.89+.065*Math.sin(s*TAU*1.8+wave.phaseSeed)+.045*Math.sin(s*TAU*5.2-wave.phaseSeed);
  const a=wave.amplitude*variation,runup=a*shape.value,tide=Q.tideAmplitude*Math.sin(t*TAU/tidePeriod+tidePhase);
  const velocity=a*shape.derivative/wave.period+Q.tideAmplitude*TAU/tidePeriod*Math.cos(t*TAU/tidePeriod+tidePhase);
  // Local breaking envelope is broad but asymmetric; no white on every wave.
  const rising=smooth((phase-.12)/Math.max(.1,wave.peak-.12)),fall=1-smooth((phase-wave.peak)/(Math.max(.08,wave.end-wave.peak)*.65));
  return{wave,phase,front:tide+runup,tide,runup,velocity,breaking:wave.strength*rising*fall,height:wave.amplitude*shape.value};
 }
 function exposure(event,s,fraction=.62){
  const peakTime=event.start+event.period*event.peak+localDelay(s),endTime=event.start+event.period*event.end+localDelay(s);
  const peak=sample(s,peakTime),n=peak.tide+peak.runup*fraction,threshold=L.encounter.exposureThreshold;
  if(peak.front-n<=threshold||sample(s,endTime).front>n-threshold)return null;
  let lo=peakTime,hi=endTime;
  for(let i=0;i<24;i++){const t=(lo+hi)/2;if(sample(s,t).front>n-threshold)lo=t;else hi=t}
  return{s,n,due:hi,coveredAt:peakTime,waveId:event.id};
 }
 return{seed,sample,exposure,eventsThrough(t){ensure(t);return waves.filter(w=>w.start<=t)},get waves(){return waves.slice()}};
}
