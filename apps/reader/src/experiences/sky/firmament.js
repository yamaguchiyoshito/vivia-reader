// 星空 — the sky behind the article stars, drawn after how a person sees a night sky from the ground.
// It is scenery, not data: no star here is a page, and nothing here is a measure of an article.
// The model is pure and seeded, so the same sky is there for every observer and every visit.
// Sources of the numbers are recorded in DESIGN.md (星空 — the sky as it is seen).
export const FIRMAMENT={
  seed:20261226,
  // Looking round: six fields make the whole horizon, so six turns bring the same sky back.
  cells:6,
  starsPerCell:1700,
  // One background star for this many square pixels of field.
  areaPerStar:560,
  // Fractions of the field's height: where the ground begins, and how far down article stars stand.
  horizon:.93,
  articleSpan:.86,
  // Each magnitude fainter is 2.512 times dimmer and holds about three times as many stars.
  magnitude:{brightest:1.5,range:5.2,countRatio:3,lightRatio:2.512,reference:1.9},
  // The top of the field looks high into the sky; the ground line stands just above the horizon.
  altitude:{top:62,ground:3},
  // Dimming by air, in magnitudes per air mass (0.28 at the zenith at sea level).
  extinction:.28,
  star:{scale:1.7,minRadius:.45,maxRadius:1.5,fluxCap:1.6,minAlpha:.18,alphaScale:1.1},
  // The Milky Way: a band that rises from the ground, passes overhead and comes down again.
  milkyWay:{blobs:700,width:.16,gather:1.2,floor:.35,alpha:.026,radius:[.02,.06],rift:{offset:.12,sway:.1,width:.13,keep:.15}},
  // Scintillation: only the brightest background stars, stronger the lower they stand.
  twinkle:{stars:44,perAirmass:.075,max:.45,changesPerSecond:6,intervalMs:110},
  ground:{relief:.035,samplesPerCell:220,tree:{chance:.16,height:[.006,.03]}}
};
const TAU=2*Math.PI;
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function stream(seed){
  let state=seed>>>0;
  return ()=>{
    state=(state+0x6D2B79F5)|0;
    let t=Math.imul(state^state>>>15,1|state);
    t=(t+Math.imul(t^t>>>7,61|t))^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function hash(i,k){
  let v=Math.imul(i+1,0x9e3779b1)^Math.imul(k+7,0x85ebca6b);
  v=Math.imul(v^(v>>>16),0x7feb352d);
  v=Math.imul(v^(v>>>15),0x846ca68b);
  return ((v^(v>>>16))>>>0)/4294967295;
}
// Smooth noise over a ring of `period` steps, so the horizon closes on itself.
function ring(x,period,k){
  const i=Math.floor(x),f=x-i,u=f*f*(3-2*f),at=n=>hash(((n%period)+period)%period,k);
  return lerp(at(i),at(i+1),u);
}
export const cellOf=heading=>((Math.round(heading)%FIRMAMENT.cells)+FIRMAMENT.cells)%FIRMAMENT.cells;

// Altitude in degrees of a height in the field (0 top, 1 bottom), and the air looked through there.
export function altitudeAt(v){
  const {top,ground}=FIRMAMENT.altitude;
  return lerp(top,ground,clamp(v/FIRMAMENT.horizon));
}
export const airmassAt=v=>1/Math.sin(altitudeAt(v)*Math.PI/180);
// How much of a star's light the air lets through, relative to the zenith.
export const transmissionAt=v=>Math.pow(10,-.4*FIRMAMENT.extinction*(airmassAt(v)-1));

// Height of the middle of the Milky Way at a place along the horizon (w in fields, period `cells`).
export const bandCentre=w=>.5-.95*Math.sin(TAU*(w-.5)/FIRMAMENT.cells);
const bandOffset=(w,v)=>(v-bandCentre(w))/FIRMAMENT.milkyWay.width;

// The ground is seen only as a silhouette against the sky. Returns its height at a place along the horizon.
export function groundAt(w){
  const {relief,samplesPerCell,tree}=FIRMAMENT.ground,{cells,horizon,seed}=FIRMAMENT;
  const land=horizon+relief*(.6*ring(w*3,cells*3,seed)+.4*ring(w*11,cells*11,seed+1)-.5);
  const post=Math.floor(w*samplesPerCell),period=cells*samplesPerCell,at=((post%period)+period)%period;
  const grows=hash(at,seed+2)<tree.chance&&w*samplesPerCell-post<.5;
  return land-(grows?lerp(...tree.height,hash(at,seed+3)):0);
}

// The stars of one field of the horizon, in a fixed chance order: a narrower field uses the first of them.
// u, v: place in the field (0..1); m: magnitude; radius in pixels; alpha: light; rank: 0 brightest .. 1 faintest.
export function cellStars(cell){
  const {seed,starsPerCell,magnitude,star,milkyWay,horizon}=FIRMAMENT,random=stream(seed+cellOf(cell)*7919);
  const span=Math.pow(magnitude.countRatio,magnitude.range)-1,stars=[];
  for(let i=0;i<starsPerCell;i++){
    const m=magnitude.brightest+Math.log(1+random()*span)/Math.log(magnitude.countRatio);
    // Stars gather toward the Milky Way; elsewhere some are kept.
    let u,v,tries=0;
    do{u=random();v=random()*horizon;tries++}
    while(tries<4&&random()>milkyWay.floor+(1-milkyWay.floor)*Math.exp(-milkyWay.gather*bandOffset(cell+u,v)**2));
    const flux=Math.pow(magnitude.lightRatio,magnitude.reference-m)*transmissionAt(v);
    stars.push({u,v,m,flux,
      radius:clamp(star.scale*Math.cbrt(Math.min(flux,star.fluxCap)),star.minRadius,star.maxRadius),
      alpha:Math.min(1,star.minAlpha+star.alphaScale*Math.sqrt(flux)),rank:0});
  }
  // The eye reaches the bright stars first; rank is the star's place by light among its field.
  [...stars].sort((a,b)=>b.flux-a.flux).forEach((s,i)=>{s.rank=(i+.5)/stars.length});
  return stars.filter(s=>s.v<groundAt(cell+s.u)-.012);
}

// The unresolved light of the Milky Way as soft patches, with a dark rift along it.
// u, v: place; radius: a fraction of the field's width; alpha: light.
export function milkyWay(cell){
  const {seed,milkyWay:way,horizon}=FIRMAMENT,random=stream(seed+101+cellOf(cell)*104729),patches=[];
  for(let i=0;i<way.blobs;i++){
    const u=random(),d=(random()+random()+random()-1.5)*1.25,v=bandCentre(cell+u)+d*way.width;
    const radius=lerp(...way.radius,random()),strength=.5+random();
    if(v>horizon||v<-.05)continue;
    const inRift=Math.abs(d-way.rift.offset-way.rift.sway*Math.sin((cell+u)*9))<way.rift.width;
    patches.push({u,v,radius,alpha:way.alpha*(inRift?way.rift.keep:1)*transmissionAt(Math.max(v,0))*strength});
  }
  return patches;
}

// How much a background star's light varies, by its height: more air, more twinkling.
export const twinkleAmplitude=v=>Math.min(FIRMAMENT.twinkle.max,FIRMAMENT.twinkle.perAirmass*airmassAt(v));
// The factor on a star's light at a moment. Bounded by its amplitude; different for every star.
export function scintillation(seconds,index,v){
  const t=Math.max(0,Number.isFinite(seconds)?seconds:0)*FIRMAMENT.twinkle.changesPerSecond+hash(index,5)*64;
  const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);
  return 1+twinkleAmplitude(v)*(2*lerp(hash(i,index+11),hash(i+1,index+11),u)-1);
}
