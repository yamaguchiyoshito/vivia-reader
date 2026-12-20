// 星空 motion — candidate values for VDS-MOT-001/002 and Ambient Temporality (VDS-MOT-101–108).
// Three independent layers (VDS-MOT-102): response (ms), the recognised object (about a second)
// and the environment (minutes). Article stars, their titles and their places never move or dim.
export const SKY_MOTION={
  clock:'visible-active-time',
  updateIntervalMs:250,
  // Response: the observer's line, then the catalog's fact, then the candidate. Input ends all three.
  line:{observerMs:320,factMs:480,candidateDelayMs:800,candidateMs:1200,arriveMs:300},
  noise:{kind:'seeded-quintic-value',weights:[.7,.3],secondaryScale:1.73},
  // Dark adaptation: decorative dust alone becomes visible; article stars are present from the start.
  adaptation:{from:.35,seconds:75,speckSeconds:6},
  // Breathing of the dust in four groups; time scales are not periods (VDS-MOT-104).
  twinkle:{amplitude:.08,scaleSeconds:[47,61,79,113],seeds:[3,19,41,67]},
  // A thin veil that crosses the field under the lines and the stars.
  haze:{alpha:{min:.1,max:.78,scaleSeconds:150,seed:23},x:{min:-.15,max:1.15,scaleSeconds:160,seed:53},y:{min:.15,max:.8,scaleSeconds:300,seed:71}},
  // The depth of the night follows the hour in Japan; it is not an animation.
  depth:{deepestHour:1,tintMax:.06},
  // External Disturbance (VDS-MOT-109–115): a meteor comes from outside the field and means nothing.
  // Its times are visible, active time and never depend on what the observer does.
  meteor:{initialQuietSeconds:60,firstWithinSeconds:240,intervalSeconds:[240,540],durationSeconds:[.7,1.2],
    clearancePx:44,compactClearancePx:24,attempts:48,lengthRatio:[.18,.3],trailRatio:.35,alpha:.55},
  reviewSeconds:[5,30,180,600]
};
const clamp=v=>Math.max(0,Math.min(1,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function hash(i,k){
  let v=Math.imul(i+1,0x9e3779b1)^Math.imul(k+7,0x85ebca6b);
  v=Math.imul(v^(v>>>16),0x7feb352d);
  v=Math.imul(v^(v>>>15),0x846ca68b);
  return ((v^(v>>>16))>>>0)/4294967295;
}
function noise(t,k){
  const i=Math.floor(t),f=t-i,u=f*f*f*(f*(6*f-15)+10);
  return lerp(hash(i,k),hash(i+1,k),u);
}
// The same two-scale bounded noise as the shared ambient environment, in 0..1.
function wander(seconds,scale,seed){
  const {weights,secondaryScale}=SKY_MOTION.noise;
  return clamp(weights[0]*noise(seconds/scale,seed)+weights[1]*noise(seconds/(scale*secondaryScale),seed+100));
}
const smooth=t=>{const u=clamp(t);return u*u*(3-2*u)};

// How much of the dust the eye has reached. Each speck has a rank in 0..1 and appears when the
// reach passes it, over `speckSeconds`; the reach therefore ends slightly above 1.
export function adaptationSpan(){
  const {from,seconds,speckSeconds}=SKY_MOTION.adaptation;
  return (1-from)*speckSeconds/seconds;
}
export function adaptationReach(seconds){
  const {from,seconds:total}=SKY_MOTION.adaptation,span=adaptationSpan();
  return lerp(from,1+span,smooth(seconds/total));
}
export function speckVisibility(rank,reach){return clamp((reach-rank)/adaptationSpan())}

// The whole environment at a moment of visible, active time.
export function skyState(seconds){
  const t=Math.max(0,Number.isFinite(seconds)?seconds:0),{twinkle,haze}=SKY_MOTION;
  const variable=p=>lerp(p.min,p.max,wander(t,p.scaleSeconds,p.seed));
  return {
    reach:adaptationReach(t),
    twinkle:twinkle.scaleSeconds.map((scale,i)=>1+twinkle.amplitude*(2*wander(t,scale,twinkle.seeds[i])-1)),
    haze:{alpha:variable(haze.alpha),x:variable(haze.x),y:variable(haze.y)}
  };
}
// The state shown when nothing moves: every speck visible, no breathing, no veil.
export const STILL_SKY={reach:1+adaptationSpan(),twinkle:[1,1,1,1],haze:{alpha:0,x:.5,y:.5}};

// 0 at the edges of the night, 1 at its deepest hour in Japan.
export function nightDepth(date=new Date()){
  const hour=((date.getUTCHours()+9)%24)+date.getUTCMinutes()/60;
  return clamp(Math.cos((hour-SKY_MOTION.depth.deepestHour)/24*2*Math.PI));
}
export const nightTint=date=>SKY_MOTION.depth.tintMax*(1-nightDepth(date));

const ease=t=>{const u=clamp(t);return 1-(1-u)*(1-u)*(1-u)};
const point=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
// Where the observer's dashed line ends at `ms` after the second star was chosen.
export function observerEnd(from,to,ms){return point(from,to,ease(ms/SKY_MOTION.line.observerMs))}
// The catalog link is drawn after the observer's line, in the direction the catalog states:
// from its source to its target, or outward from the middle when the two link each other.
export function factSegment(from,to,direction,ms){
  const {observerMs,factMs}=SKY_MOTION.line,t=ease((ms-observerMs)/factMs);
  if(ms<observerMs)return null;
  if(direction==='forward')return [from,point(from,to,t)];
  if(direction==='backward')return [point(to,from,t),to];
  const middle=point(from,to,.5);
  return [point(middle,from,t),point(middle,to,t)];
}
export const sequenceMs=direction=>SKY_MOTION.line.observerMs+(direction?SKY_MOTION.line.factMs:0);

// Only visible-active time: a pause forgets the timestamp, never the elapsed value (VDS-MOT-106/108).
export function createSkyClock(){
  let elapsed=0,last=null;
  return {
    get seconds(){return elapsed},
    tick(now){if(last!==null&&now>=last)elapsed+=(now-last)/1000;last=now;return elapsed},
    pause(){last=null}
  };
}

// Which meteor, if any, is crossing at this moment of visible time. Occurrences are irregular,
// never overlap, and are separated by minutes of quiet; `seed` differs with every page load.
export function meteorAt(seconds,seed){
  const m=SKY_MOTION.meteor,t=Number.isFinite(seconds)?seconds:0;
  let start=m.initialQuietSeconds+hash(0,seed)*m.firstWithinSeconds;
  for(let index=0;index<10000;index++){
    const duration=lerp(...m.durationSeconds,hash(index,seed+1));
    if(t<start)return null;
    if(t<start+duration)return {index,start,duration,progress:(t-start)/duration};
    start+=duration+lerp(...m.intervalSeconds,hash(index+1,seed));
  }
  return null;
}
const distance=(p,a,b)=>{
  const dx=b.x-a.x,dy=b.y-a.y,u=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1));
  return Math.hypot(p.x-a.x-u*dx,p.y-a.y-u*dy);
};
// A short descending path in field pixels that passes no article star within the clearance, so it
// cannot be read as pointing at one or joining two. With no such path the occurrence is skipped.
// On a narrow field the stars stand too close for the full clearance; the path then stays just
// outside each star's 44 px target instead.
export function meteorPath(index,seed,width,height,stars,compact=false){
  const m=SKY_MOTION.meteor,clearance=compact?m.compactClearancePx:m.clearancePx;
  for(let attempt=0;attempt<m.attempts;attempt++){
    const r=k=>hash(index*64+attempt,seed+10+k);
    const length=lerp(...m.lengthRatio,r(0))*Math.hypot(width,height);
    const angle=lerp(20,50,r(1))*Math.PI/180,side=r(2)<.5?-1:1;
    const from={x:r(3)*width,y:r(4)*height*.55};
    const to={x:from.x+side*Math.cos(angle)*length,y:from.y+Math.sin(angle)*length};
    if(to.x<0||to.x>width||to.y>height)continue;
    if(stars.every(star=>distance(star,from,to)>=clearance))return {from,to};
  }
  return null;
}
// The lit part of the path: a head with a short trail, appearing and fading without a jump.
export function meteorTrail({from,to},progress){
  const {trailRatio,alpha}=SKY_MOTION.meteor,head=clamp(progress),tail=clamp(head-trailRatio);
  return {tail:point(from,to,tail),head:point(from,to,head),alpha:alpha*Math.sin(Math.PI*head)};
}
