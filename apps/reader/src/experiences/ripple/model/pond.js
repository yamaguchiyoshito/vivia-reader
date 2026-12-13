// Pond Gaze / Ephemeral Presence — VDS 0.5.0, pinned 3b1ca9c98b22d1443db92645e8dd9896d3651775
export const POND_SPEC = {
  "scope": "interface.contemplative.pond-gaze",
  "projection": {
    "baseDepth": 1.25,
    "depthSlope": 0.55,
    "horizontalScale": 1.65,
    "verticalOrigin": 0.08,
    "verticalSpan": 0.92,
    "verticalScale": 0.7,
    "minDenominator": 0.25
  },
  "timingSeconds": {
    "initialAuto": 2.5,
    "autoMin": 18,
    "autoMax": 32,
    "fadeIn": 2.3,
    "hold": 4.8,
    "fadeOut": 5.2,
    "originDelay": 0.75,
    "relatedDelay": 2.6,
    "relatedStagger": 1.5,
    "ringDuration": 12,
    "ringDelay": 0.78,
    "hint": 8,
    "manualAutoGap": 7
  },
  "wave": {
    "count": 4,
    "widthMin": 0.5,
    "widthMax": 0.95,
    "widthBase": 0.62,
    "widthDepthSlope": 0.35,
    "alpha": 0.46,
    "initialRadius": 0.012,
    "radiusPerSecond": 0.032
  },
  "display": {
    "desktopMax": 8,
    "mobileMax": 5,
    "mobileBreakpoint": 540,
    "desktopRelated": 2,
    "mobileRelated": 1,
    "historyMax": 42,
    "fontMin": 14,
    "fontMax": 18
  },
  "environment": {
    "topWarm": "#E7EDE1",
    "topCool": "#E1ECE6",
    "midWarm": "#DDE8DB",
    "midCool": "#D8E7E1",
    "bottomWarm": "#C7D8CB",
    "bottomCool": "#C7DAD8",
    "toneSeconds": 420,
    "lightSeconds": 240,
    "updateMs": 250
  },
  "history": "view-session",
  "reducedMotion": "static-words",
  "semantic": "sample-direct-neighbors"
};
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function smooth(v){const t=clamp(v,0,1);return t*t*(3-2*t)}
export function project(W,H,x,z){
 const p=POND_SPEC.projection,D=p.baseDepth-p.depthSlope*z;
 return {x:W/2+H*p.horizontalScale*x/D,y:H*(p.verticalOrigin+p.verticalSpan*p.verticalScale*z/D)};
}
export function unproject(W,H,x,y){
 const p=POND_SPEC.projection,q=(y/H-p.verticalOrigin)/p.verticalSpan;
 const z=p.baseDepth*q/(p.verticalScale+p.depthSlope*q);
 return {x:(x-W/2)*(p.baseDepth-p.depthSlope*z)/(H*p.horizontalScale),z};
}
export function opacityAt(age){
 const {fadeIn,hold,fadeOut}=POND_SPEC.timingSeconds;
 if(age<0)return 0;
 if(age<fadeIn)return smooth(age/fadeIn);
 if(age<fadeIn+hold)return 1;
 return 1-smooth((age-fadeIn-hold)/fadeOut);
}
export function nextAutoDelay(random=Math.random){
 const {autoMin,autoMax}=POND_SPEC.timingSeconds;return autoMin+(autoMax-autoMin)*random();
}
function shuffled(items,random){
 const out=[...items];
 for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
 return out;
}
export function chooseOrigin(graph,excluded=[],random=Math.random){
 const all=[...graph.byId.keys()],skip=new Set(excluded),pool=all.filter(id=>!skip.has(id));
 return shuffled(pool.length?pool:all,random)[0]??null;
}
export function sampleRelated(graph,id,otherOrigins,occupied,limit,random=Math.random){
 const excluded=new Set([...occupied,id]),others=[...new Set(otherOrigins)].filter(x=>x!==id&&graph.byId.has(x));
 const neighbors=shuffled([...(graph.adjacent.get(id)??[])].filter(x=>!excluded.has(x)&&!others.includes(x)),random);
 const candidates=neighbors.map(target=>{
  const other=others.find(x=>graph.adjacent.get(x).has(target));
  return {id:target,paths:[[id,target],...(other?[[other,target]]:[])],shared:!!other};
 });
 // The intersection comes from graph edges, never from rendered ring overlap.
 return candidates.sort((a,b)=>Number(b.shared)-Number(a.shared)).slice(0,limit);
}
