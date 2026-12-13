// Fixed-step, bounded surface-field approximation. No per-frame random particles.
import {LIMINAL_SPEC as L} from '../design/tokens.js?v=vds0200-memory1';
import {projectShore,projectedAreaScale} from './geometry.js?v=vds0200-memory1';
import {clamp,mix,smooth,between,seededRandom} from '../../../runtime/world/encounter.js';
import {MEMORY_WAVES as D} from '../design/memory-tokens.js?v=vds0200-memory1';
const M=D.fields.film;
const F=L.fields, C=L.comfort, TAU=2*Math.PI, N=D.fields.normalRange;
export const decayFor=(seconds,halfLife)=>Math.pow(.5,Math.max(0,seconds)/halfLife);
export function foamVisibility(density,threshold=.085){
 return smooth((density-threshold)/.61)
}
export function createSurfaceFields(clock,seed,cols=D.fields.desktopGrid[0],rows=D.fields.desktopGrid[1]){
 if(cols<2||rows<2)throw Error('Invalid shoreline grid');
 const count=cols*rows,dt=1/F.updateHz,dn=(N[1]-N[0])/(rows-1),rng=seededRandom(seed^0x7f1c9),phase=Array.from({length:7},()=>rng()*TAU);
 let foam=new Float32Array(count),next=new Float32Array(count),film=new Float32Array(count),nextFilm=new Float32Array(count);
 const everWet=new Uint8Array(count),drainage=new Float32Array(cols),filmDryDecay=decayFor(dt,M.halfLifeSeconds[0]),filmWetDecay=decayFor(dt,M.halfLifeSeconds[1]);
 const wet=new Float32Array(count),depth=new Float32Array(count),pattern=new Float32Array(count),texture=new Float32Array(count);
 // Column-only factors use Float64 to preserve the previous Number arithmetic.
 const xLimit=cols-1.000001,yLimit=rows-1.000001,flowBlend=Math.exp(-dt/D.fields.flowResponseSeconds);
 const wetX=new Uint32Array(cols),wetU=new Float64Array(cols),dryX=new Uint32Array(cols),dryU=new Float64Array(cols);
 const wetDY=new Float64Array(cols),drainDY=new Float64Array(cols),drainCfl=new Float64Array(cols);
 for(let i=0;i<cols;i++){const x=clamp(i,0,xLimit);dryX[i]=x|0;dryU[i]=x-dryX[i]}
 const front=new Float32Array(cols),velocity=new Float32Array(cols),along=new Float32Array(cols),breakage=new Float32Array(cols),height=new Float32Array(cols),foamDecay=new Float32Array(cols),residualDecay=new Float32Array(cols),wetDecay=new Float32Array(cols);
 for(let i=0;i<cols;i++){
  const s=i/(cols-1),half=mix(...D.fields.freshFoamHalfLifeSeconds,.5+.5*Math.sin(s*TAU*1.3+phase[0])),residualHalf=mix(...D.fields.residualFoamHalfLifeSeconds,.5+.5*Math.sin(s*TAU*1.3+phase[0])),wetHalf=mix(...D.fields.wetHalfLifeSeconds,.5+.5*Math.sin(s*TAU*.76+phase[1]));
  foamDecay[i]=decayFor(dt,half);residualDecay[i]=decayFor(dt,residualHalf);wetDecay[i]=decayFor(dt,wetHalf)
 }
 for(let j=0;j<rows;j++){
  const n=N[0]+j*dn;
  for(let i=0;i<cols;i++){
   const s=i/(cols-1),k=j*cols+i;
   // Broad patches and elongated, OPEN variations; no regular cell/ring lattice.
   const macro=.50+.25*Math.sin(s*TAU*4.7+n*48+phase[2])+.13*Math.sin(s*TAU*8.3-n*82+phase[3]);
   const meso=.10*Math.sin(s*TAU*13.3+n*137+phase[4])+.045*Math.cos(s*TAU*23-n*166+phase[5]);
   pattern[k]=clamp(macro+meso,.035,.98);
   texture[k]=.53+.20*Math.sin(s*TAU*7.2+n*36+phase[0])+.14*Math.cos(s*TAU*19.4+n*71+phase[6])
  }
 }
 let step=0,revision=0,lastEvent=0;const marks=[];
 function columnsAt(t){
  for(let i=0;i<cols;i++){
   const s=i/(cols-1),v=clock.sample(s,t);
   front[i]=v.front;velocity[i]=v.flow+(velocity[i]-v.flow)*flowBlend;
   along[i]=F.advectionAlongMax*.27*Math.sin(s*TAU*.76+t*.16+phase[1])*(.35+.65*v.breaking);
   breakage[i]=v.breaking;height[i]=v.height;drainage[i]=clamp(M.drainSpeed[0]+Math.max(0,-velocity[i])*M.flowCoupling,...M.drainSpeed);
   // These expressions depend on the Float32 column state, not the row.
   const x=clamp(i-along[i]*dt*(cols-1),0,xLimit);
   wetX[i]=x|0;wetU[i]=x-wetX[i];wetDY[i]=velocity[i]*dt/dn;
   drainDY[i]=drainage[i]*M.foamMobility*dt/dn;drainCfl[i]=clamp(drainage[i]*dt/dn,0,.95)
  }
 }
 function sourceAt(k,d,b){
  // The narrow advancing lip meets a wider broken-water band offshore.
  if(d<-.003||d>.069||b<.025)return 0;
  const lip=Math.max(0,1-Math.abs(d-.004)/F.sourceBand);
  const body=Math.max(0,1-Math.abs(d-.026)/.041);
  const grouping=smooth((pattern[k]-.12)/.61);
  return b*(.83*lip+.72*body)*(.22+.78*grouping)
 }
 columnsAt(0);
 // Start at a representative wave, with a continuous damp reach. This is a
 // bounded initial condition, not a claim of a simulated prehistory.
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*cols+i,n=N[0]+j*dn,d=front[i]-n;
  depth[k]=Math.max(0,d);
  wet[k]=d>=0?1:clamp(1-(n-front[i])/.045,0,1)*.62;everWet[k]=d>=0?1:0;
  foam[k]=clamp(sourceAt(k,d,breakage[i])*1.48,0,1)
 }
 function spawnThrough(t){
  const events=clock.eventsThrough(t+3);
  while(lastEvent<events.length){
   const e=events[lastEvent++],r=seededRandom(seed^Math.imul(e.id+5,0x9e3779b9)),groups=2+Math.floor(r()*3),n=e.quiet?2:D.fields.markCount[0]+Math.floor(r()*(D.fields.markCount[1]-D.fields.markCount[0]+1)),centers=Array.from({length:groups},()=>.035+r()*.86);
   for(let i=0;i<n;i++){
    const s=clamp(centers[i%groups]+(r()-.5)*.14,.015,.98),born=clock.arrival(e,s)+e.rise+(r()-.30)*1.4;
    const f=clock.sample(s,born),radius=.42+Math.pow(r(),2.5)*2.8,life=between(D.fields.residualFoamHalfLifeSeconds,r)*1.6;
    if(born+life<0||radius<C.subpixelThresholdCssPx/2)continue;
    marks.push({id:e.id+':'+i,born,s,n:f.front-.002-r()*.016,initialS:s,radius,life,aspect:1.3+r()*1.7,angle:(r()-.5)*.7,alpha:.30+r()*.39,anchored:false})
   }
  }
 }
 spawnThrough(0);
 function sampleFoam(i,u,y){
  y=clamp(y,0,yLimit);
  const j=y|0,v=y-j,k=j*cols+i;
  return mix(mix(foam[k],foam[k+1],u),mix(foam[k+cols],foam[k+cols+1],u),v)
 }
 function stepOnce(t){
  columnsAt(t);spawnThrough(t);
  for(let j=0;j<rows;j++){
   const n=N[0]+j*dn;
   for(let i=0;i<cols;i++){
    const k=j*cols+i,d=front[i]-n,submerged=d>0;
    const previousDepth=depth[k],w=wet[k];depth[k]=Math.max(0,d);
    if(submerged)everWet[k]=1;
    // First-order conservative upwind transport toward the sea, with a local sink.
    // No direct film generation on never-inundated ground. Rewetting merges into the main water.
    let residual=0;
    if(!submerged&&everWet[k]){
     const cfl=drainCfl[i],up=j<rows-1?film[k+cols]:0;
     residual=(film[k]*(1-cfl)+up*cfl)*mix(filmDryDecay,filmWetDecay,w);
     if(previousDepth>0)residual=Math.max(residual,mix(...M.initialThickness,.36+.64*pattern[k]));
     residual=clamp(residual,0,M.maxThickness)
    }
    nextFilm[k]=residual;
    wet[k]=submerged?Math.min(1,w+(1-w)*.16):Math.max(w*wetDecay[i],smooth(residual/M.maxThickness)*.7);
    // Follow moving water only while submerged. Exposed foam is anchored.
    const draining=!submerged&&residual>=M.visibleThreshold;
    let adv=submerged?sampleFoam(wetX[i],wetU[i],j-wetDY[i]):
     draining?sampleFoam(dryX[i],dryU[i],j+drainDY[i]):foam[k];
    const src=sourceAt(k,d,breakage[i]);
    if(adv>.00005||src>0){
     const left=foam[k-(i>0?1:0)],right=foam[k+(i<cols-1?1:0)],up=foam[k-(j>0?cols:0)],down=foam[k+(j<rows-1?cols:0)];
     adv=mix(adv,(left+right+up+down)*.25,F.foamDiffusion*(submerged?1:.16));
     const decay=submerged?foamDecay[i]:residualDecay[i];
     adv*=decay;
     // Source is a continuous density increment rather than a particle shower.
     adv+=Math.min(1,src*dt*D.fields.sourceGain)*(1-adv)
    }
    next[k]=clamp(adv,0,1)
   }
  }
  [foam,next]=[next,foam];[film,nextFilm]=[nextFilm,film];
  for(let i=marks.length-1;i>=0;i--){
   const m=marks[i],age=t-m.born;if(age>=m.life){marks.splice(i,1);continue}if(age<0)continue;
   const col=Math.min(cols-1,Math.max(0,Math.round(m.s*(cols-1))));
   if(m.n<=front[col]-.002){m.anchored=false;m.s=clamp(m.s+along[col]*dt*.65,.005,.995);m.n+=velocity[col]*dt*.62}
   else {
    const j=clamp(Math.round((m.n-N[0])/dn),0,rows-1);
    if(film[j*cols+col]>=M.visibleThreshold){m.anchored=false;m.n-=drainage[col]*M.foamMobility*dt}
    else if(age>.3)m.anchored=true
   }
  }
  // Bound visible and queued material marks, retaining the most recent ones.
  while(marks.length>D.fields.maxDetachedMarks)marks.shift();
  revision++
 }
 function advance(t){
  const target=Math.max(step,Math.floor(Math.max(0,t)*F.updateHz+1e-7));
  while(step<target){step++;stepOnce(step*dt)}
 }
 function visibleMarks(t){
  return marks.filter(m=>t>=m.born&&t-m.born<m.life).map(m=>{
   const a=(t-m.born)/m.life,fade=smooth(Math.min(1,(t-m.born)/.6))*(1-smooth((a-.13)/.87));
   return{...m,opacity:m.alpha*fade,size:m.radius*(1-.40*smooth(a))}
  })
 }
 function stats(){
  let white=0,maxFoam=0,maxWet=0,maxFilm=0,filmArea=0;for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const k=j*cols+i,v=foam[k];maxFoam=Math.max(maxFoam,v);maxWet=Math.max(maxWet,wet[k]);maxFilm=Math.max(maxFilm,film[k]);if(film[k]>=M.visibleThreshold)filmArea++;
   if(foamVisibility(v)>=.6){const s=i/(cols-1),n=N[0]+j*dn,p=projectShore(s,n);if(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)white+=projectedAreaScale(s,n)*(N[1]-N[0])/count}
  }return{whiteAreaRatio:white,maxFoam,maxWet,maxFilm,filmCellRatio:filmArea/count,marks:marks.length,steps:step}
 }
 return{cols,rows,nRange:N,front,velocity,along,breakage,height,depth,wet,texture,pattern,get foam(){return foam},get film(){return film},everWet,drainage,get revision(){return revision},get time(){return step*dt},advance,visibleMarks,stats};
}
