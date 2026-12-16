// Ambient Temporality — VDS 0.3.0; pinned 45f6c70853b37a3c806c03609b5afce8f0939a22.
// Generated configuration from motion.ambientEnvironment; no runtime network dependency.
export const AMBIENT_SPEC = {
  "scope": "interface.contemplative",
  "clock": "visible-active-time",
  "updateIntervalMs": 250,
  "terrainSeed": 428,
  "horizonRatio": 0.79,
  "noise": {
    "kind": "seeded-quintic-value",
    "weights": [
      0.7,
      0.3
    ],
    "secondaryScale": 1.73
  },
  "lightPosition": {
    "min": 0.52,
    "max": 0.64,
    "scaleSeconds": 240,
    "seed": 11,
    "phaseSeconds": 1680
  },
  "lightStrength": {
    "min": 0.24,
    "max": 0.42,
    "scaleSeconds": 300,
    "seed": 31,
    "phaseSeconds": 1800
  },
  "fog": {
    "min": 0.1,
    "max": 0.26,
    "scaleSeconds": 180,
    "seed": 17,
    "phaseSeconds": 1620
  },
  "skyTone": {
    "min": 0,
    "max": 1,
    "scaleSeconds": 420,
    "seed": 47,
    "phaseSeconds": 540,
    "warm": "#F5F5E9",
    "cool": "#E4F0EC"
  },
  "reflection": {
    "min": 0.12,
    "max": 0.26,
    "lightWeight": 0.75,
    "fogWeight": 0.25
  },
  "reviewSeconds": [
    5,
    30,
    180,
    600
  ]
};
const clamp = v => Math.max(0, Math.min(1, v));
const lerp = (a,b,t) => a+(b-a)*t;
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
function variable(t,p){
  const s=AMBIENT_SPEC.noise;
  const time=t+p.phaseSeconds;
  const n=s.weights[0]*noise(time/p.scaleSeconds,p.seed)+s.weights[1]*noise(time/(p.scaleSeconds*s.secondaryScale),p.seed+100);
  return lerp(p.min,p.max,clamp(n));
}
export function atmosphericState(seconds){
  const p=AMBIENT_SPEC,t=Math.max(0,Number.isFinite(seconds)?seconds:0);
  const x=variable(t,p.lightPosition),light=variable(t,p.lightStrength),fog=variable(t,p.fog),tone=variable(t,p.skyTone);
  const strength=(light-p.lightStrength.min)/(p.lightStrength.max-p.lightStrength.min);
  const clarity=(p.fog.max-fog)/(p.fog.max-p.fog.min);
  return {x,light,fog,tone,reflect:lerp(p.reflection.min,p.reflection.max,clamp(p.reflection.lightWeight*strength+p.reflection.fogWeight*clarity))};
}
// Only visible-active time; pause resets the timestamp, never the elapsed value.
export function createAmbientClock(initial=0){
  let elapsed=Number.isFinite(initial)?Math.max(0,initial):0,last=null;
  return {
    get seconds(){return elapsed},
    tick(now){
      if(!Number.isFinite(now))return elapsed;
      if(last!==null&&now>=last)elapsed+=(now-last)/1000;
      last=now;
      return elapsed;
    },
    pause(){last=null}
  };
}
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function rgba(c,a){return 'rgba('+c.map(Math.round).join(',')+','+a+')'}
function mix(a,b,t){return a.map((v,i)=>lerp(v,b[i],t))}
// An independent atmosphere canvas overlays the original fixed terrain and its textures.
// No per-frame terrain generation, no changes to rain simulation or DOM interaction.
export function paintAtmosphere(p,W,H,seconds,dark=false){
  const m=atmosphericState(seconds),lake=H*AMBIENT_SPEC.horizonRatio;
  const tone=mix(rgb(dark?'#354C3D':AMBIENT_SPEC.skyTone.warm),rgb(dark?'#263D30':AMBIENT_SPEC.skyTone.cool),m.tone);
  const light=dark?[185,200,174]:[255,253,234],mist=dark?[70,90,75]:[239,245,239],reflection=dark?[141,165,142]:[255,253,237];
  p.clearRect(0,0,W,H);
  const sky=p.createLinearGradient(0,0,0,lake);
  sky.addColorStop(0,rgba(tone,.64));
  sky.addColorStop(.45,rgba(tone,.38));
  sky.addColorStop(1,rgba(tone,0));
  p.fillStyle=sky;p.fillRect(0,0,W,lake);
  const glow=p.createRadialGradient(W*m.x,H*.48,0,W*m.x,H*.48,Math.max(W,H)*.56);
  glow.addColorStop(0,rgba(light,m.light));
  glow.addColorStop(1,rgba(light,0));
  p.fillStyle=glow;p.fillRect(0,0,W,lake);
  const haze=p.createLinearGradient(0,H*.36,0,lake);
  haze.addColorStop(0,rgba(mist,0));
  haze.addColorStop(.46,rgba(mist,m.fog));
  haze.addColorStop(.82,rgba(mist,m.fog*.65));
  haze.addColorStop(1,rgba(mist,0));
  p.fillStyle=haze;p.fillRect(0,H*.36,W,lake-H*.36);
  const water=p.createLinearGradient(0,lake,0,H);
  water.addColorStop(0,rgba(tone,.30));
  water.addColorStop(1,rgba(tone,.09));
  p.fillStyle=water;p.fillRect(0,lake,W,H-lake);
  p.save();
  p.beginPath();p.rect(0,lake,W,H-lake);p.clip();
  const reflected=p.createRadialGradient(W*m.x,lake+H*.035,0,W*m.x,lake+H*.035,Math.max(W*.28,H*.13));
  reflected.addColorStop(0,rgba(reflection,m.reflect));
  reflected.addColorStop(1,rgba(reflection,0));
  p.fillStyle=reflected;p.fillRect(0,lake,W,H-lake);p.restore();
  return m;
}
