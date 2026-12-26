// 水底 — the view of the one who dove into one article. Pure model: no DOM, safe to import from Node.
// Lengths are CSS pixels unless a name says metres; 500 px stand for one metre of water.
export const DIVE_SPEC=Object.freeze({
  step:1/240,
  surfaceLine:.1, // where the surface lies in the letters' plane, as a share of the height
  batch:Object.freeze({wide:9,narrow:6,narrowBelow:600,minSentences:6,titles:5}),
  letter:Object.freeze({dragMin:.07,dragInk:.15,kWord:16,kSent:8,kX:6,N2:6,right:.55,start:.75,ramp:1.4,firm:2.5,
    formed:6.5,formedLater:4.2,readCps:8,readPad:1.2,crumble:4.6,loosen:1.3,riseLight:92,riseHeavy:46,fade:40}),
  vortex:Object.freeze({gamma:255e3,gammaNarrow:175e3,half:54,halfNarrow:38,core:26,tau:1.25,nu:420,eddies:12,max:26}),
  bubble:Object.freeze({entry:480,entryNarrow:300,relax:.06,riseA:55,riseB:15,max:900,perSecond:170,perSpeed:.25,burst:26}),
  // the eye sinks, the head settles: the light above draws away and dims
  water:Object.freeze({depthStart:.16,depthGain:4.6,depthTau:1.7,fovWide:40,fovNarrow:44,zenithStart:.15,zenithEnd:-.24,settle:5.5,
    exposure:2,exposureDepth:.36,dim:.8,dimFrom:1.2,dimOver:5,veilFrom:.3,veilOver:1.5}),
  quality:Object.freeze({scales:Object.freeze([.5,.34,.25]),slowFrameMs:24,verySlowFrameMs:36,window:45})
});
const S=DIVE_SPEC;
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export const lerp=(a,b,t)=>a+(b-a)*t;
export function mulberry(a){
  return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
// Articles deep enough to fall into: their sentences in the order they were written.
export function diveArticles(library,min=S.batch.minSentences){
  const title=new Map(library.pages.map(page=>[page.id,page.title])),by=new Map();
  for(const seed of library.seeds){
    if(!title.has(seed.articleId))continue;
    if(!by.has(seed.articleId))by.set(seed.articleId,[]);
    by.get(seed.articleId).push(seed);
  }
  const out=[];
  for(const [id,seeds] of by){
    const seen=new Set(),sentences=[];
    for(const seed of seeds.sort((a,b)=>(a.line??0)-(b.line??0)||(a.start??0)-(b.start??0))){
      if(seen.has(seed.text))continue;
      seen.add(seed.text);sentences.push(seed.text);
    }
    if(sentences.length>=min)out.push({id,title:title.get(id),sentences});
  }
  return out;
}
export function chooseTitles(articles,random,count=S.batch.titles,avoid=new Set()){
  const fresh=articles.filter(article=>!avoid.has(article.id)),pool=(fresh.length>=count?fresh:articles).slice(),out=[];
  while(out.length<count&&pool.length)out.push(pool.splice(Math.floor(random()*pool.length),1)[0]);
  return out;
}
export function batches(sentences,size){
  const out=[];
  for(let i=0;i<sentences.length;i+=size)out.push(sentences.slice(i,i+size));
  // a last batch of one or two would be a thin ending: give it to the one before
  if(out.length>1&&out.at(-1).length<3)out.splice(-2,2,[...out.at(-2),...out.at(-1)]);
  return out;
}
// How many of the coming sentences fit the room between the light and the bed, given the lines each one takes.
export function fitCount(lineCounts,lineHeight,gap,room,max){
  let used=0,n=0;
  for(const lines of lineCounts){
    const next=used+lines*lineHeight+(n?gap:0);
    if(n>=max||(n&&next>room))break;
    used=next;n++;
  }
  return Math.max(1,n);
}
export function wrapText(text,measure,max){
  const out=[];let line='';
  for(const ch of text){
    if(line&&measure(line+ch)>max){
      if('、。」'.includes(ch)){out.push(line+ch);line='';continue}
      out.push(line);line=ch;
    }else line+=ch;
  }
  if(line)out.push(line);
  return out;
}
// A sentence is left alone for as long as it takes to read, in order from the top.
export function readEnds(lengths,formed,L=S.letter){
  let t=formed;
  return lengths.map(n=>t+=n/L.readCps+L.readPad);
}
// Light strokes let go first; the bones of the kanji stay a while. ink and r are 0..1.
export function releaseAt(readEnd,ink,r,L=S.letter){return readEnd+.2+L.crumble*Math.pow(ink,1.3)*(.75+.5*r)}
export function riseSpeed(ink,L=S.letter){return lerp(L.riseLight,L.riseHeavy,ink)}

// --- the surface: a light wind over a lake, as twelve trains of waves. The shader and the model read the same table.
export const WAVE_COUNT=12;
export function createWaves(seed=7741){
  const r=mulberry(seed),g=9.8,table=new Float32Array(WAVE_COUNT*4),phases=new Float32Array(WAVE_COUNT);
  for(let i=0;i<WAVE_COUNT;i++){
    const lam=.12*Math.pow(20,(i+.9*r()-.2)/(WAVE_COUNT-1)),k=2*Math.PI/lam,th=.7+(r()+r()-1)*(lam>.8?1.2:3.1);
    const a=lam*(.010+.008*r())*(lam>1?.7:lam<.3?1.5:1);
    table.set([k*Math.cos(th),k*Math.sin(th),a,Math.sqrt(g*k)],i*4);phases[i]=r()*2*Math.PI;
  }
  const v=[.16,-1,-.42],n=Math.hypot(...v),sunWater=v.map(x=>x/n); // the way the light travels in the water
  const sx=-sunWater[0]*1.333,sz=-sunWater[2]*1.333,sunAir=[sx,Math.sqrt(Math.max(0,1-sx*sx-sz*sz)),sz];
  return {table,phases,sunWater,sunAir};
}
// How strongly the surface gathers light onto a point under it (1 = flat water). Same sum as the shader's.
export function focusAt(waves,x,z,depth,t){
  const {table,phases,sunWater:s}=waves,run=depth/-s[1],px=x-s[0]*run,pz=z-s[2]*run,lod=.035+.05*depth;
  const qx=px+.2*(Math.sin(pz*1.3+t*.31)+.45*Math.sin(pz*3.7-px*2.1+t*.5)),qz=pz+.2*(Math.sin(px*1.7-t*.23)+.45*Math.sin(px*4.3+pz*2.9-t*.4));
  let lap=0;
  for(let i=0;i<WAVE_COUNT;i++){
    const kx=table[i*4],kz=table[i*4+1],k2=kx*kx+kz*kz;
    lap-=table[i*4+2]*k2*Math.sin(kx*qx+kz*qz-table[i*4+3]*t+phases[i])*Math.exp(-lod*lod*k2*.5);
  }
  return Math.min(6,1/Math.max(Math.abs(1+depth*.5*lap),.16));
}
export function depthAt(t,W=S.water){return W.depthStart+W.depthGain*(1-Math.exp(-Math.max(t,0)/W.depthTau))}
export function exposureAt(t,W=S.water){return W.exposure*Math.exp(depthAt(t,W)*W.exposureDepth)*(1-W.dim*smooth((t-W.dimFrom)/W.dimOver))}
export function zenithAt(t,W=S.water){return lerp(W.zenithStart,W.zenithEnd,smooth(t/W.settle))}
export function veilAt(t,W=S.water){return 1-smooth((t-W.veilFrom)/W.veilOver)}
// Pitch of the eye that puts the point straight overhead at the share `zenith` of the height.
export function pitchFor(zenith,tanV){return Math.PI/2-Math.atan((1-2*zenith)*tanV)}

// --- the water's motion: vortices that decay and spread, mirrored in the flat surface so nothing crosses it
export function velocityAt(vortices,x,y,t,surfaceY,out,V=S.vortex){
  let ux=0,uy=0,om=0;
  for(const v of vortices){
    if(t<v.born||v.skip)continue;
    const age=t-v.born,g=v.g*Math.exp(-age/V.tau),rc2=v.rc0*v.rc0+4*V.nu*age,dx=x-v.x;
    let dy=y-v.y,r2=dx*dx+dy*dy+1e-3,e=Math.exp(-r2/rc2),k=g/(6.2832*r2)*(1-e);
    ux+=-dy*k;uy+=dx*k;om+=g/(3.1416*rc2)*e;
    dy=y-(2*surfaceY-v.y);r2=dx*dx+dy*dy+1e-3;k=-g/(6.2832*r2)*(1-Math.exp(-r2/rc2));
    ux+=-dy*k;uy+=dx*k;
  }
  out[0]=ux;out[1]=uy;out[2]=om;
  return out;
}
// What rises is farther from the eye: smaller, and nearer the light. k is how far it has risen (0..1).
export function recede(x,y,k,width,height,surfaceY,zenithY){
  const t=clamp((y-surfaceY)/(height-surfaceY),0,1.3),s=.5+.5*Math.pow(t,.65);
  const fx=width/2+(x-width/2)*s,fy=zenithY+(height-zenithY)*Math.pow(t,1.15);
  return [lerp(x,fx,k),lerp(y,fy,k),lerp(1,s,k)];
}
export function relativeLuminance(r,g,b){
  const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};
  return .2126*f(r)+.7152*f(g)+.0722*f(b);
}
export function contrastRatio(a,b){const hi=Math.max(a,b),lo=Math.min(a,b);return(hi+.05)/(lo+.05)}

// --- waterweed: tape grass (セキショウモ). Ribbon leaves rise in a tuft from one root; air in the leaf holds them up,
// the water pushes them over, and they come back. Angles are from the vertical, positive to the right; y grows downward.
export const WEED=Object.freeze({joints:20,buoyancy:13,stiffness:1.5e7,lagSegments:1.5,gain:10,substep:1/120,twistFlow:.006,
  swell:Object.freeze({speed:10,mean:.5,period:6.4,lengths:1.5,second:.45,shear:1.5,lag:1.6})});
// One tuft: ribbon leaves from a single root. Each leaf has the arc it grew with (curl), which the water bends further.
export function createTuft(random,{x,y,leaves,length,width,spread,lean=0,layer=0,curl=1.7}){
  const out=[];
  for(let i=0;i<leaves;i++){
    const n=WEED.joints,len=length*(.5+.5*random()),rest=lean+(random()+random()-1)*spread,bow=curl*(.3+.7*random())*(rest<lean?-1:1);
    out.push({x:x+(random()-.5)*width*4,y,seg:len/n,rest,bow,th:new Float32Array(n).fill(rest),xs:new Float32Array(n+1),ys:new Float32Array(n+1),
      w:width*(.7+.6*random()),twist:random()*6.283,turns:.2+.9*random(),drift:.08+.16*random(),lift:.2+1.0*random(),layer,flow:0});
  }
  return out;
}
export function tracePoints(blade){
  let x=blade.x,y=blade.y;blade.xs[0]=x;blade.ys[0]=y;
  for(let i=0;i<blade.th.length;i++){x+=Math.sin(blade.th[i])*blade.seg;y-=Math.cos(blade.th[i])*blade.seg;blade.xs[i+1]=x;blade.ys[i+1]=y}
  return blade;
}
const grown=(blade,i,n)=>blade.rest+blade.bow*Math.pow((i+1)/n,1.3);
// One blade in the water for dt seconds. flow(x,y,out) gives the water's velocity in px/s.
// Only the push across the blade counts: a ribbon lying along the flow lets it pass.
export function stepBlade(blade,flow,dt,W=WEED){
  const n=blade.th.length,fx=new Float32Array(n),fy=new Float32Array(n),u=[0,0,0];
  for(let left=dt;left>1e-9;left-=W.substep){
    const h=Math.min(W.substep,left);tracePoints(blade);let speed=0;
    for(let j=0;j<n;j++){
      const mx=(blade.xs[j]+blade.xs[j+1])/2,my=(blade.ys[j]+blade.ys[j+1])/2,nx=Math.cos(blade.th[j]),ny=Math.sin(blade.th[j]);
      flow(mx,my,u);const push=u[0]*nx+u[1]*ny;speed+=Math.abs(push);
      fx[j]=push*nx;fy[j]=push*ny-W.buoyancy*blade.lift;
    }
    blade.flow+=(speed/n-blade.flow)*Math.min(1,h*2);
    let tx=0,ty=0,moment=0; // forces and their moment about the origin, summed from the tip inward
    for(let i=n-1;i>=0;i--){
      const mx=(blade.xs[i]+blade.xs[i+1])/2,my=(blade.ys[i]+blade.ys[i+1])/2;
      tx+=fx[i];ty+=fy[i];moment+=mx*fy[i]-my*fx[i];
      const torque=moment-(blade.xs[i]*ty-blade.ys[i]*tx),here=blade.th[i]-grown(blade,i,n),before=i?blade.th[i-1]-grown(blade,i-1,n):0,after=i<n-1?blade.th[i+1]-grown(blade,i+1,n):here;
      const reach=(n-i+W.lagSegments)*blade.seg,turn=W.gain/(reach*reach*reach/3);
      // the leaf's own spring is taken in a bounded step, so a stiff tip settles instead of ringing
      blade.th[i]=clamp(blade.th[i]+clamp(torque*blade.seg*turn*h,-.2,.2)+(after-2*here+before)*Math.min(.3,W.stiffness*turn*h),-2.6,2.6);
    }
  }
  return tracePoints(blade);
}
// The slow push of the lake itself: a drift with a bending that travels through the patch, so neighbours lean one after another.
// Near the bed the water is slowed, so the push grows with height and reaches the tips a little later than the roots.
export function swellAt(x,t,width,height=0,W=WEED.swell){
  const k=2*Math.PI/(width*W.lengths),om=2*Math.PI/W.period,h=clamp(height);
  return W.speed*(.1+W.shear*Math.sqrt(h))*(W.mean+Math.sin(k*x-om*t-W.lag*h)+W.second*Math.sin(2.3*k*x-.61*om*t+1.7-W.lag*h));
}
// A leaf of tape grass keeps nearly one width and ends in a blunt round tip. s runs 0..1 from root to tip.
export function leafWidth(s){const t=clamp(s);return Math.min(1,.4+t*5)*(1-.3*t)*Math.sqrt(1-Math.pow(t,6))}
// How much of the ribbon's face is turned to the eye (−1..1; the sign is which face).
export function faceAt(blade,s,t,W=WEED){return Math.cos(blade.twist+blade.turns*2*Math.PI*s+blade.flow*W.twistFlow*s*6+blade.drift*t)}
