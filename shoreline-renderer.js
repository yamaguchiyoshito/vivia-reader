// Selective realism: translucent shallow water, damp sand, coherent foam and a few individual bubbles.
import {LIMINAL_SPEC as L} from './shoreline-tokens.js?v=vds0180-spatial1';
import {coastBase,perspective,projectShore} from './shoreline-geometry.js?v=vds0180-spatial1';
import {foamVisibility} from './shoreline-residue.js?v=vds0180-spatial1';
import {clamp,mix,smooth} from './world-encounter.js';
const TAU=Math.PI*2,P=L.palette,F=L.fields;
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const C=Object.fromEntries(Object.entries(P).map(([k,v])=>[k,rgb(v)]));
const color=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const pack=(r,g,b)=>(0xff000000|(clamp(Math.round(b),0,255)<<16)|(clamp(Math.round(g),0,255)<<8)|clamp(Math.round(r),0,255))>>>0;
const css=(c,a)=>'rgba('+c.map(Math.round).join(',')+','+a+')';
export function surfacePigment(d,w,f,texture=0.5,foamThreshold=.085,out=[0,0,0]){
 const wet=smooth(w),film=smooth(d/.027),water=smooth((d-.006)/.145),deep=smooth((d-.11)/.23);
 // Damp sand remains visible through the thinnest water film.
 const shade=1.6*(texture-.5),alpha=foamVisibility(f,foamThreshold)*(.86+.10*smooth(f));
 const inside=smooth((f-.20)/.60),foamTone=.09+.07*(1-inside)+.055*(texture-.5);
 for(let k=0;k<3;k++){
  let sand=mix(C.drySand[k],C.wetSand[k],wet)+shade;
  let base=mix(sand,C.thinFilm[k],film*.44);
  base=mix(base,C.shallowWater[k],water);
  base=mix(base,C.deepWater[k],deep);
  const white=mix(C.foam[k],C.foamShade[k],clamp(foamTone,.02,.23));
  out[k]=mix(base,white,alpha)
 }
 return out
}
export function createShoreRenderer(){
 let off=null,offCtx=null,image=null,pixels=null,grid=null,rw=0,rh=0,lastField=null,lastRevision=-1,lastSize='',whiteArea=0;
 const result={render,get whiteAreaRatio(){return whiteArea},get resolution(){return[rw,rh]}};
 function setup(W,H,field){
  const w=field.cols,h=Math.min(540,Math.max(160,Math.round(w*H/W)));
  const size=w+'x'+h;
  if(size===lastSize&&grid?.length===field.cols*field.rows)return;
  rw=w;rh=h;lastSize=size;off=document.createElement('canvas');off.width=rw;off.height=rh;offCtx=off.getContext('2d',{alpha:false});
  image=offCtx.createImageData(rw,rh);pixels=new Uint32Array(image.data.buffer);grid=new Uint32Array(field.cols*field.rows);lastRevision=-1
 }
 function raster(field){
  const {cols,rows,nRange,foam,wet,depth,texture}=field,[n0,n1]=nRange;
  let threshold=.085,area=0;
  // Shape-preserving coverage control: when necessary, raise the lower-density
  // threshold rather than painting more bright material. This is a design proxy.
  for(let pass=0;pass<5;pass++){
   area=0;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)if(foamVisibility(foam[j*cols+i],threshold)>.60)area+=perspective(i/(cols-1))*(n1-n0)/(cols*rows);
   if(area<=F.maxBrightFoamAreaRatio||threshold>=.48)break;threshold+=.09
  }
  whiteArea=area;
  const out=[0,0,0];for(let i=0;i<grid.length;i++){surfacePigment(depth[i],wet[i],foam[i],texture[i],threshold,out);grid[i]=pack(...out)}
  // Inverse-map the cross-shore grid into one raster. Interpolate vertically
  // instead of drawing hundreds of misaligned strips.
  for(let x=0;x<rw;x++){
   const s=x/(rw-1),base=coastBase(s),scale=perspective(s);
   for(let y=0;y<rh;y++){
    const n=(y/(rh-1)-base)/scale,fy=(n-n0)/(n1-n0)*(rows-1),k=y*rw+x;
    if(fy<=0){
     const top=grid[x],a=smooth(Math.min(1,-fy/30));
     pixels[k]=pack(mix(top&255,C.deepWater[0],a),mix((top>>>8)&255,C.deepWater[1],a),mix((top>>>16)&255,C.deepWater[2],a));continue
    }
    if(fy>=rows-1){
     const bottom=grid[(rows-1)*cols+x],a=smooth(Math.min(1,(fy-rows+1)/24));
     pixels[k]=pack(mix(bottom&255,C.drySand[0],a),mix((bottom>>>8)&255,C.drySand[1],a),mix((bottom>>>16)&255,C.drySand[2],a));continue
    }
    const j=fy|0,u=fy-j,p=grid[j*cols+x],q=grid[(j+1)*cols+x];
    pixels[k]=pack(mix(p&255,q&255,u),mix((p>>>8)&255,(q>>>8)&255,u),mix((p>>>16)&255,(q>>>16)&255,u))
   }
  }
  offCtx.putImageData(image,0,0)
 }
 function waves(ctx,W,H,t,clock){
  const count=5,fade=Math.min(1,W/540);
  ctx.lineCap='round';ctx.lineJoin='round';
  // Independent incoming crests travel from offshore and dissolve before runup.
  for(let j=0;j<count;j++){
   const period=20.7+j*.83,q=((t/period+j*.211+.09)%1+1)%1,envelope=Math.sin(Math.PI*q)**2;
   const n=-.49+q*.43;
   const path=(offset)=>{
    ctx.beginPath();let began=false;
    for(let i=0;i<=90;i++){
     const s=i/90,v=clock.sample(s,t),d=n+offset+.008*Math.sin(s*TAU*(1.4+j*.17)+t*.10+j)+.004*Math.sin(s*TAU*4.2-t*.065+j*.9);
     if(d>v.front-.019){began=false;continue}
     const p=projectShore(s,d,W,H);if(!began){ctx.moveTo(p.x,p.y);began=true}else ctx.lineTo(p.x,p.y)
    }
   };
   ctx.strokeStyle=css(C.waterLine,.15*envelope);ctx.lineWidth=.55+fade*.19;path(.0013);ctx.stroke();
   ctx.strokeStyle=css(C.foam,.16*envelope);ctx.lineWidth=.68;path(-.0016);ctx.stroke()
  }
 }
 function lip(ctx,W,H,t,clock){
  // Short tapered white ribbons, driven by the local wave, not permanent strokes.
  const count=19;
  for(let j=0;j<count;j++){
   const s0=j/count,s1=(j+1)/count,v=clock.sample((s0+s1)/2,t);
   const pattern=.52+.29*Math.sin((s0+s1)*15+v.wave.phaseSeed)+.16*Math.sin(s0*67+t*.19);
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
  const sizeScale=clamp(W/1000,.55,1.3);
  for(const m of field.visibleMarks(t)){
   const p=projectShore(m.s,m.n,W,H),r=m.size*perspective(m.s)*sizeScale;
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
  const scale=clamp(W/900,.55,1.15),sx=W*.895,sy=H*.875;
  ctx.save();ctx.translate(sx,sy);ctx.scale(scale,scale);
  ctx.fillStyle='rgba(96,108,91,.10)';ctx.beginPath();ctx.ellipse(0,4,15,4,0,0,TAU);ctx.fill();
  ctx.fillStyle=P.stone;ctx.beginPath();ctx.moveTo(-13,1);ctx.quadraticCurveTo(-14,-6,-5,-9);ctx.quadraticCurveTo(6,-11,13,-2);ctx.quadraticCurveTo(11,4,-3,5);ctx.quadraticCurveTo(-10,5,-13,1);ctx.fill();
  ctx.fillStyle='rgba(241,238,226,.35)';ctx.beginPath();ctx.moveTo(-11,-4);ctx.quadraticCurveTo(-3,-11,6,-6);ctx.lineTo(2,-3);ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(164,180,163,.57)';ctx.beginPath();ctx.ellipse(19,11,4.2,2.0,-.16,0,TAU);ctx.fill();ctx.restore();
  ctx.save();ctx.translate(W*.982,H*1.01);ctx.scale(scale,scale);ctx.fillStyle='rgba(113,139,115,.48)';
  for(const [dx,dy,root] of [[-18,-45,-3],[9,-34,2],[-30,-26,-6],[4,-54,-1]]){
   ctx.beginPath();ctx.moveTo(root,0);ctx.quadraticCurveTo(root+dx*.15,dy*.52,dx,dy);ctx.quadraticCurveTo(root+dx*.31,dy*.48,root+1.4,0);ctx.closePath();ctx.fill()
  }ctx.restore()
 }
 function render(ctx,W,H,t,clock,field){
  field.advance(t);setup(W,H,field);
  if(lastField!==field||lastRevision!==field.revision){raster(field);lastField=field;lastRevision=field.revision}
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(off,0,0,W,H);
  waves(ctx,W,H,t,clock);lip(ctx,W,H,t,clock);marks(ctx,W,H,t,field);peripheral(ctx,W,H);ctx.restore()
 }
 return result
}
