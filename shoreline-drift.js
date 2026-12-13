import {seededRandom,between,clamp,sampleBottle,smooth} from './world-encounter.js';
import {projectShore,projectLength,normalAtY,unprojectShore} from './shoreline-geometry.js?v=vds0190-dynamic1';
import {SPATIAL_SPEC as V} from './shoreline-spatial-tokens.js?v=vds0190-dynamic1';
import {DYNAMIC_SPEC as D} from './shoreline-dynamic-tokens.js?v=vds0190-dynamic1';
// VDS 0.19.0. The shared ground plane and physical size are unchanged.
export const DRIFT={initial:[30,60],quiet:[90,210],travel:[35,80],dwell:[40,90],release:[2,4]};
// One fixed scene dimension, projected with the same inverse depth as the sea.
export function bottleLength(W,H,s,n){return projectLength(W,H,s,n)}
export function createShoreDrift(world,waves,seed){
 const rng=seededRandom(seed^0x726af1),content=seededRandom(seed^0x197fd),recent=[];
 let phase='quiet',due=between(DRIFT.initial,rng),last=0,id=null,s=.65,n=-.28,angle=62,travel=60,approachRate=.05,born=0,stranded=0,dwell=60,held=false,releaseStart=0,releaseDuration=3,serial=0,waterVelocity=0,grounded=false;
 function spawn(t,instant=false){
  const a=sampleBottle(world,recent,content);if(!a){due=t+between(DRIFT.quiet,rng);return}
  id=a.id;recent.push(id);if(recent.length>Math.min(12,Math.max(1,world.pages.length-1)))recent.shift();
  serial++;s=.24+rng()*.47;travel=between(DRIFT.travel,rng);dwell=between(DRIFT.dwell,rng);born=t;
  const f=waves.sample(s,t);n=instant?f.front+.009:normalAtY(s,V.entryCenterRatio);approachRate=Math.log((Math.max(0,-n)+V.drift.approachFloor)/V.drift.approachFloor)/travel;phase=instant?'stranded':'drifting';stranded=t;held=false;waterVelocity=0;grounded=instant
 }
 function finish(t){id=null;phase='quiet';held=false;due=t+between(DRIFT.quiet,rng)}
 function advance(t){
  if(t<last)return;
  while(last+1/30<=t+1e-8){last+=1/30;const dt=1/30;
   if(phase==='quiet'){if(last>=due)spawn(last);continue}
   if(held||phase==='open'){if(phase==='stranded')stranded+=dt;waterVelocity=0;continue;}
   const f=waves.sample(s,last);
   const depth=f.front-n,B=D.bottle;
   const targetFlow=f.flow*B.flowCoupling*Math.exp(-Math.max(0,depth)/V.drift.waveCouplingDepth);
   if(phase==='drifting'){
    const approach=approachRate*(Math.max(0,-n)+V.drift.approachFloor);
    // Long-range drift is unchanged; short local flow is filtered by inertia.
    waterVelocity=targetFlow+(waterVelocity-targetFlow)*Math.exp(-dt/B.inertiaSeconds);
    s=clamp(s+Math.sin(last*.19+s*5)*.0015*dt,.16,.82);
    n+=dt*(approach+waterVelocity);
    if(n>=f.front-.001){n=Math.max(n,f.front+.003);phase='stranded';stranded=last;grounded=true;waterVelocity=0}
   }else if(phase==='stranded'){
    // Refloat the same object only after enough water covers it. A thin film is not enough.
    if(depth>=B.refloatDepth)grounded=false;
    else if(depth<=.002)grounded=true;
    const tau=grounded?B.groundDragSeconds:B.inertiaSeconds;
    const desired=grounded?0:targetFlow;
    waterVelocity=desired+(waterVelocity-desired)*Math.exp(-dt/tau);
    n+=waterVelocity*dt;
    if(last-stranded>=dwell&&!grounded&&f.flow<-.004){phase='releasing';releaseStart=last;releaseDuration=between(DRIFT.release,rng)}
   }else if(phase==='releasing'){
    waterVelocity=targetFlow+(waterVelocity-targetFlow)*Math.exp(-dt/B.inertiaSeconds);
    n-=dt*(.12/releaseDuration+Math.max(0,-waterVelocity));if(last-releaseStart>=releaseDuration)finish(last)
   }
  }
 }
 function receive(t,instant=false){if(phase==='quiet'&&instant)spawn(t,true);if(!id||!['drifting','stranded'].includes(phase))return null;phase='open';return world.byId.get(id)}
 function release(t,instant=false){if(!id)return;if(instant){finish(t);return}held=false;phase='releasing';releaseStart=t;releaseDuration=between(DRIFT.release,rng)}
 function pose(W,H,t){const p=projectShore(s,n,W,H),f=waves.sample(s,t),length=bottleLength(W,H,s,n),depth=f.front-n,wet=smooth((depth+.004)/.025),bob=(phase==='stranded'&&grounded?0:wet)*Math.sin(t*1.7+s*9)*1.3*p.scale;return{x:p.x,y:p.y+bob,length,wet,depth,grounded:phase==='stranded'&&grounded,scale:p.scale,angle:angle+(phase==='stranded'&&grounded?0:wet)*8*Math.sin(t*.7+s*5),opacity:phase==='releasing'?1-.7*clamp((t-releaseStart)/releaseDuration,0,1):1}}
 return{advance,receive,release,pose,hold(v){held=v},get phase(){return phase},get serial(){return serial},get id(){return id},get s(){return s},get n(){return n}};
}
export const BOTTLE_SVG='<svg viewBox="-30 -60 60 120" aria-hidden="true"><defs><linearGradient id="shore-drift-glass"><stop stop-color="#709683" stop-opacity=".8"/><stop offset=".22" stop-color="#d4e3d0" stop-opacity=".85"/><stop offset=".55" stop-color="#e3e8d6" stop-opacity=".38"/><stop offset="1" stop-color="#83a590" stop-opacity=".8"/></linearGradient></defs><path d="M-8 -43H8V-26Q8 -19 18 -14Q23 -10 23 -2V39Q23 46 15 46H-15Q-23 46 -23 39V-2Q-23 -10 -18 -14Q-8 -19 -8 -26Z" fill="url(#shore-drift-glass)" stroke="#749783" stroke-width="1.1"/><rect x="-7" y="-51" width="14" height="12" rx="2" fill="#A89B7D"/><path d="M-12 -3Q0 -5 11 -3L11 34Q0 37 -12 34Z" fill="#EAE3C9" opacity=".88"/><path d="M-18 2V36M17 3V34M-16 40Q0 45 16 40" stroke="#F7F8EF" stroke-width="1.4" fill="none" opacity=".8"/><path class="bottle-water-film" d="M-23 19Q-5 15 23 19V39Q23 46 15 46H-15Q-23 46-23 39Z" fill="#AFC8B7" fill-opacity=".42"/><path class="bottle-water-film" d="M-23 19Q-5 15 23 19" fill="none" stroke="#F5F5ED" stroke-width="1.1" stroke-opacity=".65"/></svg>';

// Reproject the shared surface at each point across the visible bottle.
// A soft film and the existing foam density are composited in front of glass.
export function paintBottleForeground(canvas,W,H,p,field){
 const size=Math.max(44,p.length),res=Math.ceil(size*2);
 if(canvas.width!==res||canvas.height!==res){canvas.width=res;canvas.height=res}
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(res,res),a=p.angle*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
 const {cols,rows,nRange,foam,front}=field;
 for(let y=0;y<res;y++)for(let x=0;x<res;x++){
  const dx=(x+.5)/res*size-size/2,dy=(y+.5)/res*size-size/2;
  const lx=(dx*cos+dy*sin)*120/p.length,ly=(-dx*sin+dy*cos)*120/p.length;
  const half=ly< -26?8:ly< -14?8+(ly+26)/12*10:23;
  if(ly< -43||ly>46||Math.abs(lx)>half)continue;
  const q=unprojectShore(p.x+dx,p.y+dy,W,H),i=Math.max(0,Math.min(cols-1,Math.round(q.s*(cols-1)))),j=Math.max(0,Math.min(rows-1,Math.round((q.n-nRange[0])/(nRange[1]-nRange[0])*(rows-1))));
  const depth=front[i]-q.n,water=smooth((depth+.0015)/.018),lower=smooth((ly+9)/43),white=(q.n>=nRange[0]&&q.n<=nRange[1]?smooth((foam[j*cols+i]-.18)/.55):0)*water*lower;
  const alpha=water*lower*.25+white*.42;if(alpha<.005)continue;
  const k=(y*res+x)*4;image.data[k]=Math.round(177+72*white);image.data[k+1]=Math.round(202+46*white);image.data[k+2]=Math.round(186+52*white);image.data[k+3]=Math.round(alpha*255);
 }
 ctx.putImageData(image,0,0);
}
