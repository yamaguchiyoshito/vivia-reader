import {LIMINAL_SPEC as L} from './shoreline-tokens.js?v=vds0160-shore1';
import {clamp,mix,smooth,between,seededRandom} from './world-encounter.js';
const P=L.projection,Q=L.wave,TAU=Math.PI*2;
export const coastBase=s=>mix(P.baseNear,P.baseFar,s)+P.curveAmplitude*(.75*Math.sin(s*TAU+.7)+.25*Math.sin(s*TAU*2.1+1.2));
export const perspective=s=>mix(P.scaleNear,P.scaleFar,s);
export function projectShore(s,n,W=1,H=1){return{x:s*W,y:(coastBase(s)+perspective(s)*n)*H}}
export function unprojectShore(x,y,W=1,H=1){const s=x/W;return{s,n:(y/H-coastBase(s))/perspective(s)}}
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
