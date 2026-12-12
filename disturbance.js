// VDS 0.7.0 — External Disturbance, pinned a34f88a617134a5541ed698c4542ee92b43294f4
// Non-instrumental events: no article IDs, graph references, user state or inputs.
export const DISTURBANCE_SPEC = {
  "scope": "interface.contemplative.pond-gaze",
  "clock": "visible-active-time",
  "maxConcurrent": 1,
  "quietGapSeconds": 30,
  "initialQuietSeconds": 60,
  "motifs": {
    "wind": {
      "intervalSeconds": [
        60,
        150
      ],
      "durationSeconds": [
        5,
        12
      ],
      "layer": "observer-periphery",
      "grassCount": 5,
      "airborneProbability": 0.45,
      "grassOpacity": 0.32,
      "airborneOpacity": 0.3,
      "grassMaxBendDeg": 16
    },
    "distantWave": {
      "intervalSeconds": [
        90,
        240
      ],
      "durationSeconds": [
        12,
        24
      ],
      "layer": "outside-frame",
      "lineCount": 3,
      "lineWidthPx": 0.75,
      "alpha": 0.28,
      "ringDeformationMaxPx": 2.4
    },
    "drift": {
      "intervalSeconds": [
        120,
        300
      ],
      "durationSeconds": [
        30,
        60
      ],
      "layer": "surface",
      "objectOpacity": 0.5,
      "objectLengthPx": [
        8,
        15
      ],
      "wakeAlpha": 0.23
    },
    "subsurface": {
      "intervalSeconds": [
        180,
        420
      ],
      "durationSeconds": [
        8,
        18
      ],
      "layer": "below-surface",
      "shadowAlpha": 0.14,
      "wakeAlpha": 0.22,
      "ringDeformationMaxPx": 1.5
    }
  },
  "appearance": {
    "attackFraction": 0.22,
    "releaseFraction": 0.32
  },
  "semantic": "independent-no-article-or-link",
  "audio": "none",
  "reducedMotion": "no-disturbance",
  "scheduler": "per-motif-eligibility-after-end-with-global-quiet-gap"
};
const S=DISTURBANCE_SPEC;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
const between=(a,b,r)=>a+(b-a)*r();
const types=Object.keys(S.motifs);
export function disturbanceState(event,seconds){
 if(!event||seconds<event.start||seconds>=event.start+event.duration)return null;
 const progress=clamp((seconds-event.start)/event.duration);
 const envelope=ease(progress/S.appearance.attackFraction)*ease((1-progress)/S.appearance.releaseFraction);
 return {...event,progress,envelope};
}
// Input is elapsed visible-active seconds. No timers or wall-clock scheduling.
export function createDisturbanceScheduler(random=Math.random){
 const due=new Map(types.map(type=>[type,Math.max(S.initialQuietSeconds,between(...S.motifs[type].intervalSeconds,random))]));
 let active=null,quietUntil=S.initialQuietSeconds;
 function finish(end){
  if(!active)return;
  due.set(active.type,end+between(...S.motifs[active.type].intervalSeconds,random));
  quietUntil=end+S.quietGapSeconds;active=null;
 }
 return {
  advance(seconds){
   if(!Number.isFinite(seconds)||seconds<0)return null;
   if(active&&seconds>=active.start+active.duration)finish(active.start+active.duration);
   if(!active&&seconds>=quietUntil){
    const ready=types.filter(type=>due.get(type)<=seconds).sort((a,b)=>due.get(a)-due.get(b));
    if(ready.length){
     const type=ready[0],m=S.motifs[type];
     active={type,start:seconds,duration:between(...m.durationSeconds,random),direction:random()<.5?-1:1,seed:random(),variant:random(),airborne:type==='wind'&&random()<m.airborneProbability};
    }
   }
   return disturbanceState(active,seconds);
  },
  cancel(seconds){if(active)finish(seconds);quietUntil=Math.max(quietUntil,seconds+S.quietGapSeconds)},
  pending(){return Object.fromEntries(due)}
 };
}
function waveFront(state,W,H,y,index=0){
 const {direction:d,progress:u,seed}=state,y0=.3+.38*seed;
 const travel=-.20+1.51*u-index*.095;
 const x=travel-.15*((y/H-y0)/.8)**2;
 return W*(d===1?x:1-x);
}
function movingPoint(state,W,H){
 const {direction:d,progress:u,seed,variant,type}=state;
 // Drift speed varies smoothly without reversing; water has its own slow time.
 const travel=type==='drift'?u+.065*Math.sin(Math.PI*2*u):u;
 const x=(-.08+1.16*travel)*W;
 const y=H*(type==='subsurface'?.48+.20*seed+.105*Math.sin(Math.PI*u+variant):
                           .30+.32*seed+.10*Math.sin(Math.PI*u)+.022*Math.sin(2*Math.PI*u+variant));
 return {x:d===1?x:W-x,y};
}
export function ringPerturbation(state,W,H,x,y){
 if(!state||!state.envelope)return {x:0,y:0};
 if(state.type==='distantWave'){
  const m=S.motifs.distantWave;
  const dx=(x-waveFront(state,W,H,y))/Math.max(18,W*.09);
  return {x:state.direction*m.ringDeformationMaxPx*state.envelope*Math.exp(-dx*dx)*Math.sin(dx*2),y:0};
 }
 if(state.type==='subsurface'){
  const p=movingPoint(state,W,H),r=Math.max(18,Math.min(W,H)*.13);
  const dx=(x-p.x)/r,dy=(y-p.y)/r;
  return {x:0,y:S.motifs.subsurface.ringDeformationMaxPx*state.envelope*Math.exp(-dx*dx-dy*dy)*Math.sin(dx*2+dy)};
 }
 return {x:0,y:0};
}
const ink=(alpha)=>'rgba(70,111,94,'+clamp(alpha)+')';
function distant(p,W,H,s){
 const m=S.motifs.distantWave;
 for(let i=0;i<m.lineCount;i++){
  p.strokeStyle=ink(m.alpha*s.envelope*(1-i*.19));p.lineWidth=m.lineWidthPx;p.beginPath();
  for(let j=0;j<=48;j++){const y=H*j/48,x=waveFront(s,W,H,y,i);if(j===0)p.moveTo(x,y);else p.lineTo(x,y)}
  p.stroke();
 }
}
function drift(p,W,H,s){
 const m=S.motifs.drift,{x,y}=movingPoint(s,W,H),d=s.direction,u=s.progress,e=s.envelope;
 const near=clamp(y/H),len=between(...m.objectLengthPx,()=>near);
 // Small drifting shape, not a sign, label, or interactive article.
 p.save();p.translate(x,y);p.scale(d,1);
 p.strokeStyle=ink(m.wakeAlpha*e);p.lineWidth=.65;
 for(let i=0;i<2;i++){
  const l=len*(1.1+i*.65);
  p.beginPath();p.moveTo(-l,-len*.13-i*1.7);p.quadraticCurveTo(-len*.55,-len*.25-i*2,0,0);p.quadraticCurveTo(-len*.55,len*.25+i*2,-l,len*.13+i*1.7);p.stroke();
 }
 p.rotate(.26*Math.sin(u*5.2+s.variant*6.28)+.18);
 p.fillStyle='rgba(112,139,105,'+(m.objectOpacity*e)+')';p.strokeStyle=ink(.36*e);p.lineWidth=.6;
 p.beginPath();p.moveTo(-len*.55,0);p.quadraticCurveTo(-len*.05,-len*.48,len*.55,0);p.quadraticCurveTo(0,len*.36,-len*.55,0);p.fill();p.stroke();p.restore();
}
function subsurface(p,W,H,s){
 const m=S.motifs.subsurface,{x,y}=movingPoint(s,W,H),e=s.envelope,d=s.direction;
 const size=clamp(Math.min(W,H)*.085,22,64);
 p.save();p.translate(x,y);p.rotate(-d*.18);p.scale(size,size*.25);
 const g=p.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,'rgba(48,88,75,'+(m.shadowAlpha*e)+')');g.addColorStop(.5,'rgba(48,88,75,'+(m.shadowAlpha*.55*e)+')');g.addColorStop(1,'rgba(48,88,75,0)');
 p.fillStyle=g;p.fillRect(-1,-1,2,2);p.restore();
 p.save();p.translate(x,y);p.scale(d,1);p.strokeStyle=ink(m.wakeAlpha*e);p.lineWidth=.65;
 for(let i=0;i<2;i++){p.beginPath();p.moveTo(-size*(1.2+i*.5),size*(.1+i*.07));p.quadraticCurveTo(-size*.65,-size*(.16+i*.05),-size*.05,0);p.stroke()}
 p.restore();
}
function windForeground(p,W,H,s,showStill,drawGrass){
 const m=S.motifs.wind,active=s?.type==='wind',e=active?s.envelope:0;
 if(!showStill&&!active)return;
 const span=Math.min(W,H)*.12,base=clamp(span,24,52);
 // Fixed foreground blades provide a reference: the breeze is visible in what bends.
 if(drawGrass){p.save();p.lineCap='round';p.lineJoin='round';
 for(let i=0;i<m.grassCount;i++){
  const side=i<3?1:-1,j=i<3?i:i-3;
  const rootX=side===1?7+j*11:W-8-j*10;
  const h=base*(.9-j*.19+(i%2)*.15);
  const rest=side*(.17+j*.20),gust=active?s.direction*Math.tan(m.grassMaxBendDeg*Math.PI/180)*e*(.72+.28*Math.sin(s.progress*8+i*.9)):0;
  const bend=rest+gust;
  p.strokeStyle='rgba(83,109,88,'+(m.grassOpacity*(.42+.58*e))+')';
  p.lineWidth=i%2?.8:1.15;p.beginPath();p.moveTo(rootX,H+2);
  p.quadraticCurveTo(rootX+gust*h*.20,H-h*.58,rootX+bend*h,H-h);p.stroke();
 }
 p.restore();}
 if(active&&s.airborne){
  // One tiny airborne trace traverses the observer's space and never strikes the water.
  const u=s.progress,d=s.direction,x=W*(d===1?-.05+1.1*u:1.05-1.1*u);
  const y=H*(.13+.06*s.seed+.035*Math.sin(u*Math.PI*2+s.variant));
  const a=m.airborneOpacity*e*ease(u/.2)*ease((1-u)/.2);
  p.save();p.translate(x,y);p.rotate(d*(u*4.5+.35));
  p.fillStyle='rgba(113,133,101,'+a+')';p.beginPath();p.moveTo(-3,0);p.quadraticCurveTo(0,-2.5,4,0);p.quadraticCurveTo(0,2,-3,0);p.fill();p.restore();
 }
}
export function paintDisturbance(surface,air,W,H,state,{stillGrass=true,drawGrass=true}={}){
 surface.clearRect(0,0,W,H);air.clearRect(0,0,W,H);
 if(state?.type==='distantWave')distant(surface,W,H,state);
 else if(state?.type==='drift')drift(surface,W,H,state);
 else if(state?.type==='subsurface')subsurface(surface,W,H,state);
 windForeground(air,W,H,state,stillGrass,drawGrass);
}
