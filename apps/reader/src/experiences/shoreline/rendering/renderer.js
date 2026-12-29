// Selective realism: translucent shallow water, damp sand, coherent foam and a few individual bubbles.
import {LIMINAL_SPEC as L} from '../design/tokens.js?v=vds0200-memory1';
import {perspective,projectShore,unprojectShore,projectLength,visibleSpan} from '../model/geometry.js?v=vds0200-memory1';
import {foamVisibility} from '../model/residue.js?v=vds0200-memory1-r05a1';
import {clamp,mix,smooth} from '../../../runtime/world/encounter.js';
import {SPATIAL_SPEC as V} from '../design/spatial-tokens.js?v=vds0200-memory1';
const TAU=Math.PI*2,P=L.palette,F=L.fields,O=V.offshore;
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const DAY_COLORS=Object.fromEntries(Object.entries({...P,swellLight:P.foam,swellShade:P.waterLine}).map(([k,v])=>[k,rgb(v)]));
const NIGHT_PALETTE={deepWater:'#20352C',shallowWater:'#304A3D',thinFilm:'#526454',wetSand:'#495342',drySand:'#5C6250',foam:'#D8E0D0',foamShade:'#9BAD98',waterLine:'#8DA58E',stone:'#667B68',grass:'#536E58',ink:'#F1EEE5',swellLight:'#8DA58E',swellShade:'#101C16'};
const NIGHT_COLORS=Object.fromEntries(Object.entries(NIGHT_PALETTE).map(([k,v])=>[k,rgb(v)]));
const color=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const pack=(r,g,b)=>(0xff000000|(clamp(Math.round(b),0,255)<<16)|(clamp(Math.round(g),0,255)<<8)|clamp(Math.round(r),0,255))>>>0;
const css=(c,a)=>'rgba('+c.map(Math.round).join(',')+','+a+')';
export function surfacePigment(d,w,f,texture=0.5,foamThreshold=.085,out=[0,0,0],residualFilm=0,C=DAY_COLORS){
 const wet=smooth(w),film=smooth(d/.027),residual=smooth((residualFilm-.0004)/.006)*(1-smooth(d/.006)),water=smooth((d-.006)/.145),deep=smooth((d-.11)/.23);
 // Damp sand remains visible through the thinnest water film.
 const shade=1.6*(texture-.5),alpha=foamVisibility(f,foamThreshold)*(.86+.10*smooth(f));
 const inside=smooth((f-.20)/.60),foamTone=.09+.07*(1-inside)+.055*(texture-.5);
 // Identical scalar weights for all three channels; evaluate once per cell.
 const filmBlend=film*.44,sheenBlend=.24+.28*texture,residualBlend=residual*(.46+.23*texture),foamBlend=clamp(foamTone,.02,.23);
 for(let k=0;k<3;k++){
  let sand=mix(C.drySand[k],C.wetSand[k],wet)+shade;
  let base=mix(sand,C.thinFilm[k],filmBlend);
  // Residual liquid is a reflective tint over wet sand, not another white boundary.
  const sheen=mix(C.shallowWater[k],C.thinFilm[k],sheenBlend);
  base=mix(base,sheen,residualBlend);
  base=mix(base,C.shallowWater[k],water);
  base=mix(base,C.deepWater[k],deep);
  const white=mix(C.foam[k],C.foamShade[k],foamBlend);
  out[k]=mix(base,white,alpha)
 }
 return out
}
// These paths operate only on packed RGBA, not on the exported unrounded pigment.
// The surface fields have finite bounded inputs. With zero foam alpha and saturated
// depth, the final RGB is the integer deep-water palette (any floating residue in
// mix(a,b,1) is far below half a channel). At zero depth, wetness and residual
// film weight, all blends are zero and the exact original sand shading remains.
// A conservative depth bound avoids floating-point ambiguity at saturation.
const packedDeep=pack(...DAY_COLORS.deepWater),packedNightDeep=pack(...NIGHT_COLORS.deepWater);
export function packedSurfacePigment(d,w,f,texture,threshold,residualFilm,out,C=DAY_COLORS){
 if(f<=threshold){
  if(d>=.35)return C===NIGHT_COLORS?packedNightDeep:packedDeep;
  if(d===0&&w===0&&residualFilm<=.0004){
   const shade=1.6*(texture-.5);
   return pack(C.drySand[0]+shade,C.drySand[1]+shade,C.drySand[2]+shade)
  }
 }
 surfacePigment(d,w,f,texture,threshold,out,residualFilm,C);
 return pack(out[0],out[1],out[2])
}
export function createShoreRenderer(){
 let C=DAY_COLORS,palette=P;
 let off=null,offCtx=null,image=null,pixels=null,grid=null,rw=0,rh=0,lastField=null,lastRevision=-1,lastSize='',whiteArea=0,map=null,weights=null;
 const result={render,get whiteAreaRatio(){return whiteArea},get resolution(){return[rw,rh]}};
 function setup(W,H,field){
  const w=field.cols,h=Math.min(540,Math.max(160,Math.round(w*H/W)));
  const size=w+'x'+h+(C===NIGHT_COLORS?':night':'');
  if(size===lastSize&&grid?.length===field.cols*field.rows)return;
  rw=w;rh=h;lastSize=size;off=document.createElement('canvas');off.width=rw;off.height=rh;offCtx=off.getContext('2d',{alpha:false});
  image=offCtx.createImageData(rw,rh);pixels=new Uint32Array(image.data.buffer);grid=new Uint32Array(field.cols*field.rows);lastRevision=-1;
  // Inverse projection is cached per raster size, not recomputed every frame.
  const count=rw*rh,{cols,rows,nRange}=field,[n0,n1]=nRange;
  map={index:new Uint32Array(count),u:new Float32Array(count),v:new Float32Array(count),fade:new Float32Array(count),fogR:new Float64Array(rh),fogG:new Float64Array(rh),fogB:new Float64Array(rh)};
  weights=new Float32Array(cols*rows);
  for(let y=0;y<rh;y++){
   // The old per-pixel air weight was stored as Float32. Round once exactly
   // as before, then retain the original Number color interpolation per row.
   const h=Math.fround(smooth((.44-(y/(rh-1)+.16))/.30))*.28;
   map.fogR[y]=mix(C.deepWater[0],C===NIGHT_COLORS?38:190,h);map.fogG[y]=mix(C.deepWater[1],C===NIGHT_COLORS?61:207,h);map.fogB[y]=mix(C.deepWater[2],C===NIGHT_COLORS?48:196,h);
   for(let x=0;x<rw;x++){
   const q=unprojectShore(x,y,rw-1,rh-1),k=y*rw+x;
   const sx=clamp(q.s,0,1)*(cols-1),fy=(q.n-n0)/(n1-n0)*(rows-1),sy=clamp(fy,0,rows-1),i=Math.min(cols-2,Math.floor(sx)),j=Math.min(rows-2,Math.floor(sy));
   map.index[k]=j*cols+i;map.u[k]=sx-i;map.v[k]=sy-j;
   map.fade[k]=fy<0?-smooth((n0-q.n)/.9):fy>rows-1?smooth((q.n-n1)/.16):0;
   if(fy>=0&&fy<=rows-1)weights[Math.round(sy)*cols+Math.round(sx)]+=1/count
   }
  }
 }
 function raster(field){
  const {cols,foam,wet,depth,texture,film}=field;
  let threshold=.085,area=0;
  for(let pass=0;pass<5;pass++){
   area=0;for(let i=0;i<grid.length;i++)if(foamVisibility(foam[i],threshold)>.60)area+=weights[i];
   if(area<=F.maxBrightFoamAreaRatio||threshold>=.48)break;threshold+=.09
  }
  whiteArea=area;
  const out=[0,0,0];
  for(let i=0;i<grid.length;i++)grid[i]=packedSurfacePigment(depth[i],wet[i],foam[i],texture[i],threshold,film[i],out,C);
  const {index,u,v,fade,fogR,fogG,fogB}=map;
  for(let y=0,k=0;y<rh;y++){
   const fr=fogR[y],fg=fogG[y],fb=fogB[y],end=k+rw;
   for(;k<end;k++){
   const i=index[k],p=grid[i],q=grid[i+1],r=grid[i+cols],s=grid[i+cols+1],a=u[k],b=v[k],z=fade[k];
   // With identical corner colors and no fade, all bilinear terms are exact
   // integer constants. Retain the original interpolation everywhere else.
   if(z===0&&p===q&&p===r&&p===s){pixels[k]=p;continue}
   let rr=mix(mix(p&255,q&255,a),mix(r&255,s&255,a),b);
   let gg=mix(mix((p>>>8)&255,(q>>>8)&255,a),mix((r>>>8)&255,(s>>>8)&255,a),b);
   let bb=mix(mix((p>>>16)&255,(q>>>16)&255,a),mix((r>>>16)&255,(s>>>16)&255,a),b);
   if(z<0){
    const f=-z;rr=mix(rr,fr,f);gg=mix(gg,fg,f);bb=mix(bb,fb,f);
   }else if(z>0){rr=mix(rr,C.drySand[0],z);gg=mix(gg,C.drySand[1],z);bb=mix(bb,C.drySand[2],z)}
   pixels[k]=pack(rr,gg,bb)
   }
  }
  offCtx.putImageData(image,0,0)
 }
 // The swells are painted small and enlarged, so each is a soft slope of light and shade lying on
 // the surface instead of a drawn line. This needs no canvas filter.
 const SWELL_SCALE=8;let swell=null;
 function waves(main,W,H,t,clock){
  const sw=Math.ceil(W/SWELL_SCALE),sh=Math.ceil(H/SWELL_SCALE);
  if(!swell||swell.width!==sw||swell.height!==sh){swell=document.createElement('canvas');swell.width=sw;swell.height=sh}
  const ctx=swell.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,sw,sh);ctx.setTransform(1/SWELL_SCALE,0,0,1/SWELL_SCALE,0,0);
  ctx.lineCap='round';ctx.lineJoin='round';
  // Every visible offshore crest belongs to the same arrival event that will drive the swash.
  const samples=64,events=clock.offshoreEvents(t);
  for(const event of events){
   const candidates=[0,.25,.5,.75,1].map(s=>clock.crest(event,s,t)).filter(Boolean),center=candidates.sort((a,b)=>b.alpha-a.alpha)[0];if(!center)continue;
   const [left,right]=visibleSpan(center.n-.20),scale=perspective(.5,center.n);
   if(center.alpha<.005)continue;
   const segments=[];
   for(let i=0;i<=samples;i++){
    const s=mix(left,right,i/samples),crest=clock.crest(event,s,t);
    if(!crest||crest.alpha<.005){segments.push(null);continue}
    const d=crest.n;
    const ripple=(.026*Math.sin(s*TAU*1.25+event.phaseSeed)+.009*Math.sin(s*TAU*3.4-event.phaseSeed))*smooth(crest.d/.22);
    segments.push({s,d:d+ripple})
   }
   const path=offset=>{ctx.beginPath();let began=false;
    for(const v of segments){if(!v){began=false;continue}const p=projectShore(v.s,v.d+offset,W,H);if(!began){ctx.moveTo(p.x,p.y);began=true}else ctx.lineTo(p.x,p.y)}
   };
   const strength=.46+.54*event.strength,alpha=center.alpha*strength;
   const near=smooth(scale/.9);
   ctx.strokeStyle=css(C.swellShade,alpha*(.16+.22*near));ctx.lineWidth=Math.max(10,40*scale);path(.034);ctx.stroke();
   ctx.strokeStyle=css(C.swellLight,alpha*(.10+.20*near));ctx.lineWidth=Math.max(8,30*scale);path(-.004);ctx.stroke();
  }
  main.save();main.imageSmoothingEnabled=true;main.drawImage(swell,0,0,sw*SWELL_SCALE,sh*SWELL_SCALE);main.restore();
 }
 function lip(ctx,W,H,t,clock){
  // Short tapered white ribbons, driven by the local wave, not permanent strokes.
  const count=19;
  for(let j=0;j<count;j++){
   const s0=j/count,s1=(j+1)/count,v=clock.sample((s0+s1)/2,t);
   const pattern=.52+.29*Math.sin((s0+s1)*15+t*.17)+.16*Math.sin(s0*67+t*.19);
   const a=v.breaking*smooth((pattern-.12)/.64);
   if(a<.045)continue;
   const x0=s0+.003,x1=s1-.004,pts=[];
   for(let i=0;i<=8;i++){
    const s=mix(x0,x1,i/8),w=clock.sample(s,t),tip=projectShore(s,w.front-.0018,W,H),width=(.0008+.0039*a)*Math.sin(Math.PI*i/8);
    const back=projectShore(s,w.front-.0018-width,W,H);
    pts.push([tip,back])
   }
   ctx.beginPath();ctx.moveTo(pts[0][0].x,pts[0][0].y);
   for(const p of pts)ctx.lineTo(p[0].x,p[0].y);for(let i=pts.length-1;i>=0;i--)ctx.lineTo(pts[i][1].x,pts[i][1].y);
   ctx.closePath();ctx.fillStyle=css(C.foam,clamp(a*.67,0,.75));ctx.fill()
  }
 }
 function marks(ctx,W,H,t,field){
  for(const m of field.visibleMarks(t)){
   const p=projectShore(m.s,m.n,W,H),r=projectLength(W,H,m.s,m.n,m.size/100);
   if(r*2<L.comfort.subpixelThresholdCssPx||p.y<0||p.y>H)continue;
   // Small, filled irregular flecks. No dark rings, no cellular grid.
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.24+m.angle);
   ctx.fillStyle=css(C.foam,m.opacity);ctx.beginPath();
   ctx.moveTo(-r*m.aspect,0);ctx.quadraticCurveTo(-r*.45,-r*.71,r*m.aspect*.72,-r*.35);
   ctx.quadraticCurveTo(r*m.aspect*1.10,r*.04,r*.32,r*.49);
   ctx.quadraticCurveTo(-r*.94,r*.55,-r*m.aspect,0);ctx.fill();ctx.restore()
  }
 }
 function peripheral(ctx,W,H){
  // Fixed peripheral presence; small, asymmetric stones and grass, not decoration of every edge.
  const a=unprojectShore(.895,.875),p=projectShore(a.s,a.n,W,H),scale=projectLength(W,H,a.s,a.n,.01),sx=p.x,sy=p.y;
  ctx.save();ctx.translate(sx,sy);ctx.scale(scale,scale);
  ctx.fillStyle='rgba(96,108,91,.10)';ctx.beginPath();ctx.ellipse(0,4,15,4,0,0,TAU);ctx.fill();
  ctx.fillStyle=palette.stone;ctx.beginPath();ctx.moveTo(-13,1);ctx.quadraticCurveTo(-14,-6,-5,-9);ctx.quadraticCurveTo(6,-11,13,-2);ctx.quadraticCurveTo(11,4,-3,5);ctx.quadraticCurveTo(-10,5,-13,1);ctx.fill();
  ctx.fillStyle='rgba(241,238,226,.35)';ctx.beginPath();ctx.moveTo(-11,-4);ctx.quadraticCurveTo(-3,-11,6,-6);ctx.lineTo(2,-3);ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(164,180,163,.57)';ctx.beginPath();ctx.ellipse(19,11,4.2,2.0,-.16,0,TAU);ctx.fill();ctx.restore();
  const g=unprojectShore(.982,1.01),gp=projectShore(g.s,g.n,W,H),gs=projectLength(W,H,g.s,g.n,.01);
  ctx.save();ctx.translate(gp.x,gp.y);ctx.scale(gs,gs);ctx.fillStyle='rgba(113,139,115,.48)';
  for(const [dx,dy,root] of [[-18,-45,-3],[9,-34,2],[-30,-26,-6],[4,-54,-1]]){
   ctx.beginPath();ctx.moveTo(root,0);ctx.quadraticCurveTo(root+dx*.15,dy*.52,dx,dy);ctx.quadraticCurveTo(root+dx*.31,dy*.48,root+1.4,0);ctx.closePath();ctx.fill()
  }ctx.restore()
 }
 function render(ctx,W,H,t,clock,field,dark=false){
  C=dark?NIGHT_COLORS:DAY_COLORS;palette=dark?NIGHT_PALETTE:P;
  field.advance(t);setup(W,H,field);
  if(lastField!==field||lastRevision!==field.revision){raster(field);lastField=field;lastRevision=field.revision}
  // Both enlargements use the browser's plain smoothing. Asking for 'high' cost about 70 ms of every
  // frame on a 2x display and changed no pixel by more than 5 of 255; Firefox never honoured it.
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.drawImage(off,0,0,W,H);
  waves(ctx,W,H,t,clock);lip(ctx,W,H,t,clock);marks(ctx,W,H,t,field);peripheral(ctx,W,H);ctx.restore()
 }
 return result
}
