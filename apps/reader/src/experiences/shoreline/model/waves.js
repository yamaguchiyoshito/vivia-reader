// Deterministic multi-event swash. Scene coordinates, not metres or a CFD solver.
import {MEMORY_WAVES as D} from '../design/memory-tokens.js?v=vds0200-memory1';
import {LIMINAL_SPEC as L} from '../design/tokens.js?v=vds0200-memory1';
import {clamp,mix,smooth,between,seededRandom} from '../../../../../../world-encounter.js';
const I=D.incident,P=D.propagation,TAU=2*Math.PI;
const derivative=u=>u<=0||u>=1?0:6*u*(1-u);
export function localDelay(s,e){s=clamp(s,0,1);const width=e?.delayWidth??1.2,phase=e?.phaseSeed??0;
 return width*clamp(.50+.32*Math.sin(s*TAU*.7-.85+phase*.38)+.18*Math.sin(s*TAU*1.2+.4-phase*.31),0,1)
}
export function pulseShape(e,age){
 if(age<=0||age>=e.duration+(e.recovery??0))return {value:0,derivative:0,flow:0,breaking:0,retreat:0,retreatDerivative:0};
 let value,rate;
 if(age<e.rise){const u=age/e.rise;value=u*u*(6+u*(-8+3*u));rate=12*u*(1-u)*(1-u)/e.rise}
 else if(age<e.rise+e.dwell){value=1;rate=0}
 else{const u=(age-e.rise-e.dwell)/e.fall;value=1-smooth(u);rate=-derivative(u)/e.fall}
 // Water parcels reverse before the maximum reach of the front.
 const turn=e.rise*.80;
 const flow=age>=e.duration?0:age<turn?Math.sin(Math.PI*age/turn)*1.65/e.rise:-Math.sin(Math.PI*(age-turn)/(e.duration-turn))*1.4/e.fall;
 const breaking=smooth(age/e.breakTime)*(1-smooth((age-e.breakTime)/(.55+.48*e.rise)));
 const onset=e.rise+e.dwell+e.fall*I.retreatOnsetFraction;
 let retreat=0,retreatDerivative=0;
 if(age>onset&&age<e.duration){const u=(age-onset)/(e.duration-onset);retreat=smooth(u);retreatDerivative=derivative(u)/(e.duration-onset)}
 else if(age>=e.duration&&e.recovery>0){const u=(age-e.duration)/e.recovery;retreat=1-smooth(u);retreatDerivative=-derivative(u)/e.recovery}
 return{value,derivative:rate,flow,breaking,retreat,retreatDerivative}
}
export function travelDistance(lead){const t=Math.max(0,lead);return P.nearSpeed*t+P.depthAcceleration*t*t/4}
export function propagationSpeed(distance){return Math.sqrt(P.nearSpeed**2+P.depthAcceleration*Math.max(0,distance))}
export function createWaveClock(seed){
 const rng=seededRandom(seed>>>0),waves=[];
 const slow=between(D.background.periodSeconds,rng),slowPhase=rng()*TAU;
 const ig=D.infragravity.periodSeconds.map((r,i)=>({period:between(r,rng),amp:D.infragravity.amplitudes[i],phase:rng()*TAU,along:i?-.55:.34}));
 const gp=between(D.group.periodSeconds,rng),gp2=between(D.group.secondaryPeriodSeconds,rng),g1=rng()*TAU,g2=rng()*TAU;
 function envelope(t){return clamp(.52+.34*Math.sin(TAU*t/gp+g1)+.13*Math.sin(TAU*t/gp2+g2),0,1)}
 function mean(s,t){
  s=clamp(s,0,1);
  let value=D.background.amplitude*Math.sin(t*TAU/slow+slowPhase),velocity=D.background.amplitude*TAU/slow*Math.cos(t*TAU/slow+slowPhase);
  for(const a of ig){const p=t*TAU/a.period+a.phase+a.along*(s-.5);value+=a.amp*Math.sin(p);velocity+=a.amp*TAU/a.period*Math.cos(p)}
  const p=t*TAU/gp+g1;value+=D.group.setupAmplitude*Math.sin(p);velocity+=D.group.setupAmplitude*TAU/gp*Math.cos(p);
  return{value,velocity}
 }
 function add(){
  const start=waves.length?waves.at(-1).start+waves.at(-1).period:-10;
  const group=envelope(start),energy=clamp(group+(rng()-.5)*.24,0,1);
  const band=energy<.27?'weak':energy>.77?'strong':'normal',range=band==='weak'?I.weakRunup:band==='strong'?I.strongRunup:I.normalRunup;
  const ordinary=between(I.intervalSeconds,rng),quietGap=group<I.quietGroupThreshold&&rng()<I.quietGapProbability;
  const period=quietGap?between(I.quietIntervalSeconds,rng):ordinary,rise=between(I.runupSeconds,rng),dwell=between(I.crestDwellSeconds,rng),fall=between(I.backwashSeconds,rng),duration=rise+dwell+fall;
  const e={id:waves.length,start,period,rise,dwell,fall,duration,peak:rise/period,end:duration/period,amplitude:between(range,rng),retreatAmplitude:between(I.retreatAmplitude,rng)*(.76+.24*energy),recovery:between(I.retreatRecoverySeconds,rng),quietGap,group,band,quiet:band==='weak',strength:mix(.18,.96,energy),phaseSeed:rng()*TAU,delayWidth:between(I.alongshoreDelaySeconds,rng),breakTime:between(I.breakSeconds,rng)};
  waves.push(e);return e
 }
 add();
 function ensure(t){while(waves.at(-1).start<t)add()}
 function indexAt(t){let lo=0,hi=waves.length-1;if(t<waves[0].start)return -1;while(lo<hi){const m=(lo+hi+1)>>1;if(waves[m].start<=t)lo=m;else hi=m-1}return lo}
 function eventsThrough(t){ensure(t);return waves.slice(0,indexAt(t)+1)}
 function variation(s,e){s=clamp(s,0,1);return .88+.08*Math.sin(s*TAU*1.8+e.phaseSeed)+.04*Math.sin(s*TAU*5.2-e.phaseSeed)}
 function arrival(e,s){return e.start+localDelay(s,e)}
 function sample(s,t){
  ensure(t);const idx=indexAt(t),m=mean(s,t);let total=0,rate=0,retreatTotal=0,retreatRate=0,flow=0,breaking=0,activeCount=0,dominant=waves[Math.max(0,idx)],weight=-1;
  for(let i=Math.max(0,idx-4);i<=idx;i++){
   const e=waves[i],age=t-arrival(e,s);if(age<=0||age>=e.duration+e.recovery)continue;
   const q=pulseShape(e,age),a=e.amplitude*variation(s,e);total+=a*q.value;rate+=a*q.derivative;flow+=a*q.flow;breaking+=e.strength*q.breaking;retreatTotal+=e.retreatAmplitude*variation(s,e)*q.retreat;retreatRate+=e.retreatAmplitude*variation(s,e)*q.retreatDerivative;if(age<e.duration)activeCount++;
   const w=e.strength*q.breaking+.3*q.value;if(w>weight){weight=w;dominant=e}
  }
  // Smooth cap prevents unrealistic deep overlap without clipping at a threshold.
  const max=I.frontRunupMax,r=total/max,runup=max*Math.tanh(r),gain=1-Math.tanh(r)**2;
  const back=Math.tanh(retreatTotal/I.frontRetreatMax),retreat=I.frontRetreatMax*back;
  const velocity=m.velocity+rate*gain-retreatRate*(1-back*back);
  return{wave:dominant,phase:clamp((t-arrival(dominant,s))/dominant.period,0,1),front:m.value+runup-retreat,tide:m.value,runup,retreat,velocity,flow:clamp(m.velocity+flow,-I.flowMax,I.flowMax),breaking:clamp(breaking,0,1),height:runup,activeCount,group:envelope(t)}
 }
 function offshoreEvents(t){ensure(t+P.lookaheadSeconds);const first=Math.max(0,indexAt(t)-1),last=indexAt(t+P.lookaheadSeconds);return waves.slice(first,last+1)}
 function crest(e,s,t,v=null){
  const lead=arrival(e,s)-t;if(lead<0)return null;
  const d=travelDistance(lead);if(d>P.farFadeEnd)return null;
  const water=v??sample(s,t),n=water.tide+(water.runup-water.retreat)*(1-smooth(d/P.mergeDistance))-d;
  const alpha=smooth(d/P.mergeDistance)*(1-smooth((d-P.farFadeStart)/(P.farFadeEnd-P.farFadeStart)));
  return{n,alpha,d,lead,speed:propagationSpeed(d),id:e.id}
 }
 function exposure(event,s,fraction=.62){
  const begin=arrival(event,s)+event.rise,covered=sample(s,begin),threshold=L.encounter.exposureThreshold;
  const reach=covered.runup;if(reach<2*threshold)return null;
  const n=covered.front-reach*(1-fraction);
  if(covered.front-n<threshold)return null;
  let lo=begin,hi=begin+.10;
  const limit=begin+event.fall+event.dwell+event.recovery+4;
  for(;hi<=limit;hi+=.10){if(sample(s,hi).front<=n-threshold){
    for(let i=0;i<22;i++){const mid=(lo+hi)/2;if(sample(s,mid).front>n-threshold)lo=mid;else hi=mid}
    return{s,n,due:hi,coveredAt:begin,waveId:event.id}
   }lo=hi}
  return null
 }
 return{seed,mean,envelope,sample,arrival,crest,offshoreEvents,exposure,eventsThrough,get waves(){return waves.slice()}}
}
