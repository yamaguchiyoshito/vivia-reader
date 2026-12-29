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
// 届くまでの間: Reader tuning for the swell and for what it reaches. Not part of the pinned VDS profile.
// The radii are pond units like POND_SPEC.wave; none of them measures the articles.
// The lake at dawn (night appearance). Values are tuning, not rules; the order of what appears is the rule.
export const DAWN_SPEC=Object.freeze({
 touches:10,easePerSecond:.22,revealSeconds:26,cell:5,horizon:.245,wordTop:.31,reducedMotionFloor:.45,
 // The water plane seen from the height the far shore is drawn from. POND_SPEC.projection looks down from
 // high above: its plane vanishes 1.09 stage heights above the top edge, so a ring kept the same roundness
 // right up to the foot of the mountains. Here the plane vanishes a tenth of the stage height above the top
 // edge, just over the ridge: a ring flattens and shrinks as it nears the far shore (see vanishingLine()).
 // Lower still (inside the ridge) is truer, but the far swell then gets finer than one cell of the grid.
 projection:Object.freeze({baseDepth:1.25,depthSlope:.93,horizontalScale:1.65,verticalOrigin:.394,verticalSpan:.92,verticalScale:.4994}),
 ink:Object.freeze([4,6,6]),moon:Object.freeze([234,244,252]),dull:Object.freeze([112,124,120]),paper:Object.freeze([241,238,229]),
 green:Object.freeze({skyTop:[38,61,48],skyLow:[112,134,114],mtn:[25,40,34],water:[32,51,41],far:[72,96,80]}),
 indigo:Object.freeze({skyTop:[38,58,74],skyLow:[100,120,134],mtn:[26,42,50],water:[30,52,62],far:[66,92,104]}),
 maxLights:9,birdEverySeconds:96,birdCrossSeconds:11
});
export const REACH_SPEC=Object.freeze({
 firstStepRadius:.14,secondStepRadius:.27,minArrival:1.4,maxArrival:11,
 sunkOpacity:.10,sinkSeconds:1.8,secondStepOpacity:.62,
 shadeCell:4,wavelength:.034,packetWidth:.040,spreadRadius:.07,broadenRadius:.22,lee:.08,swellTail:3,lightGain:135,shadeGain:210
});
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function smooth(v){const t=clamp(v,0,1);return t*t*(3-2*t)}
export function project(W,H,x,z,p=POND_SPEC.projection){
 const D=p.baseDepth-p.depthSlope*z;
 return {x:W/2+H*p.horizontalScale*x/D,y:H*(p.verticalOrigin+p.verticalSpan*p.verticalScale*z/D)};
}
// Where the water plane runs out, as a fraction of the stage height: the eye level the plane is seen from.
export const vanishingLine=(p=POND_SPEC.projection)=>p.verticalOrigin-p.verticalSpan*p.verticalScale/p.depthSlope;
export function unproject(W,H,x,y,p=POND_SPEC.projection){
 const q=(y/H-p.verticalOrigin)/p.verticalSpan;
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
// 届くまでの間: the swell reaches only sentences of articles the anchor's article links to or is
// linked from. Returns null when there is none; chance, shared words and dates are not used here.
export function reachIndex(seeds){
 const byArticle=new Map();
 for(const seed of seeds){if(!byArticle.has(seed.articleId))byArticle.set(seed.articleId,[]);byArticle.get(seed.articleId).push(seed)}
 return byArticle;
}
export function linkedCompanion(byArticle,graph,anchor,blocked=[],recentArticles=[],random=Math.random){
 const skip=new Set(blocked),avoid=new Set(recentArticles);
 const articles=[...(graph.adjacent.get(anchor.articleId)??[])].filter(id=>id!==anchor.articleId&&(byArticle.get(id)??[]).some(s=>!skip.has(s.id)));
 if(!articles.length)return null;
 const fresh=articles.filter(id=>!avoid.has(id)),article=shuffled(fresh.length?fresh:articles,random)[0];
 const seed=shuffled(byArticle.get(article).filter(s=>!skip.has(s.id)),random)[0];
 return {seed,reason:{mode:'link',anchorId:anchor.id,anchorArticleId:anchor.articleId,shared:[],gapDays:null},paths:[[anchor.articleId,seed.articleId]]};
}
