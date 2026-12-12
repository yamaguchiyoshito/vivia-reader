import {LANDSCAPE_SPEC as L,WALK_SPEC as S} from './wandering-tokens.js?v=vds0150-landscape2';
import {clamp,mix,smooth,heightAt,distance,projectCamera,clipPlane,cameraSpace,focal} from './wandering-geometry.js?v=vds0150-landscape2';
import {PALETTE as P,colorMix,windAt,grassTriangles,detailTriangles} from './wandering-landscape.js?v=vds0150-landscape2';
import {buildGroundMaterial,sampleGround} from './wandering-ground.js?v=vds0150-landscape2';
const pack=(r,g,b)=>((255<<24)|(clamp(Math.round(b),0,255)<<16)|(clamp(Math.round(g),0,255)<<8)|clamp(Math.round(r),0,255))>>>0;
const fog=d=>smooth((d-L.visibility.pathFogStart)/(L.visibility.pathFogEnd-L.visibility.pathFogStart));
const worldColor=(color,d,light=1)=>{const a=fog(d);return pack(mix(color[0]*light,P.fog[0],a),mix(color[1]*light,P.fog[1],a),mix(color[2]*light,P.fog[2],a))};
// Shared software depth buffer. Inverse camera-depth is affine across a projected triangle.
export function rasterTriangle(buffer,depth,W,H,a,b,c,color){
 const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);if(Math.abs(area)<1e-7)return;
 const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)-.5)),x1=Math.min(W-1,Math.floor(Math.max(a.x,b.x,c.x)-.5));
 const y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)-.5)),y1=Math.min(H-1,Math.floor(Math.max(a.y,b.y,c.y)-.5));
 if(x0>x1||y0>y1)return;
 const inv=1/area,za=1/a.depth,zb=1/b.depth,zc=1/c.depth;
 const ua=-(c.y-b.y)*inv,ub=-(a.y-c.y)*inv,va=(c.x-b.x)*inv,vb=(a.x-c.x)*inv;
 for(let y=y0;y<=y1;y++){
  let u=((c.x-b.x)*(y+.5-b.y)-(c.y-b.y)*(x0+.5-b.x))*inv,v=((a.x-c.x)*(y+.5-c.y)-(a.y-c.y)*(x0+.5-c.x))*inv;
  for(let x=x0;x<=x1;x++,u+=ua,v+=ub){
   const w=1-u-v;if(u<-.00001||v<-.00001||w<-.00001)continue;
   const z=u*za+v*zb+w*zc,k=y*W+x;
   if(z>depth[k]){depth[k]=z;buffer[k]=color}
  }
 }
}
function sky(buffer,W,H,cam,world,light){
 const horizon=H*S.horizonRatio,f=focal(W,H),rows=new Uint32Array(H),far=colorMix(P.farHill,P.fog,.35),mid=colorMix(P.farHill,P.groundShade,.42);
 for(let y=0;y<H;y++){const t=clamp(y/horizon,0,1),v=colorMix(P.sky,P.fog,t*.83);rows[y]=pack(v[0]*light,v[1]*light,v[2]*light)}
 for(let x=0;x<W;x++){
  const a=cam.yaw+Math.atan2(x-W/2,f);
  // Distant hills are an atmospheric backdrop fixed by azimuth, not a stripe at the horizon.
  const r1=.09+.041*Math.sin(a*3+world.phase)+.025*Math.sin(a*7+world.phase2)+.013*Math.sin(a*11+.9);
  const r2=.058+.027*Math.sin(a*4+world.phase2)+.019*Math.sin(a*9+world.phase)+.009*Math.cos(a*13);
  const h1=horizon-H*r1,h2=horizon-H*r2;
  for(let y=0;y<H;y++){
   let c;if(y<h1&&y<h2){buffer[y*W+x]=rows[y];continue}
   if(y>=horizon){c=P.fog}
   else if(y>=h2)c=colorMix(mid,P.fog,smooth((y-h2)/(horizon-h2||1))*.9);
   else c=colorMix(far,P.fog,smooth((y-h1)/(horizon-h1||1))*.62);
   buffer[y*W+x]=pack(c[0]*light,c[1]*light,c[2]*light)
  }
 }
}
function paintGround(buf,depth,W,H,cam,ground,light){
 const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw),f=focal(W,H),scratch=[0,0,0];
 const colX=new Float32Array(W),colZ=new Float32Array(W);
 for(let x=0;x<W;x++){const dx=(x+.5-W/2)/f;colX[x]=dx*c+s;colZ[x]=-dx*s+c}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=y*W+x,d=depth[k];if(!d)continue;
  const z=1/d;if(z>=L.visibility.pathFogEnd){buf[k]=pack(P.fog[0],P.fog[1],P.fog[2]);continue}
  sampleGround(ground,cam.x+colX[x]*z,cam.z+colZ[x]*z,scratch);
  buf[k]=worldColor(scratch,z,light);
 }
}
export function makeLandscapeRenderer(){
 let worldRef=null,ground=null,target=null,ctx2=null,img=null,buf=null,depth=null,W=0,H=0,cache=null,details=[],lastRenderMs=0,revision=0;
 function setup(w,h){
  // A bounded raster target keeps geometry/depth exact in the sampled image.
  const scale=Math.min(.72,960/w,540/h);const nw=Math.max(1,Math.round(w*scale)),nh=Math.max(1,Math.round(h*scale));
  if(nw===W&&nh===H)return;
  W=nw;H=nh;target=document.createElement('canvas');target.width=W;target.height=H;ctx2=target.getContext('2d',{alpha:false});img=ctx2.createImageData(W,H);buf=new Uint32Array(img.data.buffer);depth=new Float32Array(W*H);cache=null;
 }
 function render(ctx,w,h,cam,world,t,staticMode=false){
  const started=performance.now();setup(w,h);if(worldRef!==world){worldRef=world;ground=buildGroundMaterial(world);cache=null}
  const time=staticMode?0:Math.floor(t*4)/4,key=[W,H,cam.x,cam.y,cam.z,cam.yaw,time].join(':');
  if(cache!==key){
   cache=key;depth.fill(0);details=[];const light=.975+.023*Math.sin(time*Math.PI*2/510+world.phase),wind=windAt(time,world.seed);sky(buf,W,H,cam,world,light);
   const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),f=focal(W,H),horizon=H*S.horizonRatio;
   const transform=p=>{const x=p.x-cam.x,z=p.z-cam.z;return{x:x*cos-z*sin,y:p.y-cam.y,z:x*sin+z*cos}};
   const project=p=>({x:W/2+f*p.x/p.z,y:horizon-f*p.y/p.z,depth:p.z});
   const drawCamera=(a,b,c,color)=>{
    if((a.z<S.nearPlane&&b.z<S.nearPlane&&c.z<S.nearPlane)||(a.z>S.visibleDepth&&b.z>S.visibleDepth&&c.z>S.visibleDepth))return;
    const side=p=>p.z*W/(2*f)+1;
    if([a,b,c].every(p=>p.x < -side(p))||[a,b,c].every(p=>p.x>side(p)))return;
    let ps=[a,b,c];if(ps.some(p=>p.z<S.nearPlane))ps=clipPlane(ps,S.nearPlane);if(ps.some(p=>p.z>S.visibleDepth))ps=clipPlane(ps,S.visibleDepth,false);
    if(ps.length<3)return;
    const shade=worldColor(color,(a.z+b.z+c.z)/3,light);
    const q=ps.map(project);for(let i=1;i<q.length-1;i++)rasterTriangle(buf,depth,W,H,q[0],q[i],q[i+1],shade);
   };
   const drawTri=tr=>drawCamera(transform(tr.a),transform(tr.b),transform(tr.c),tr.color);
   // Height-field triangles exactly match heightAt / ray traversal.
   const ter=world.terrain,{min,n,cell,heights}=ter,reach=S.visibleDepth+4;
   const i0=clamp(Math.floor((cam.x-reach-min)/cell),0,n-2),i1=clamp(Math.ceil((cam.x+reach-min)/cell),0,n-2);
   const j0=clamp(Math.floor((cam.z-reach-min)/cell),0,n-2),j1=clamp(Math.ceil((cam.z+reach-min)/cell),0,n-2);
   const width=i1-i0+2,rows=j1-j0+2,verts=new Array(width*rows);
   for(let j=j0;j<=j1+1;j++)for(let i=i0;i<=i1+1;i++){
    const x=min+i*cell,z=min+j*cell,k=(j-j0)*width+i-i0;verts[k]=transform({x,z,y:heights[j*n+i]})
   }
   for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const k=(j-j0)*width+i-i0,a=verts[k],b=verts[k+1],c=verts[k+width],d=verts[k+width+1];
    if(a.z < -cell*2||a.z>S.visibleDepth+cell*2||Math.abs(a.x)>Math.max(0,a.z)*W/(2*f)+cell*3)continue;
    drawCamera(a,b,c,P.groundLight);drawCamera(b,d,c,P.groundLight)
   }
   // Shade the actual terrain surface by inverse projection. The road mask is a
   // union of connected strips on that surface, so junctions have no depth conflicts.
   paintGround(buf,depth,W,H,cam,ground,light);
   for(const m of world.opaqueMeshes){
    const b=m.bounds,center={x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2};
    if(distance(cam,center)>reach+5)continue;
    const c=transform({x:center.x,y:(b.minY+b.maxY)/2,z:center.z}),radius=Math.hypot(b.maxX-b.minX,b.maxZ-b.minZ)/2;
    if(c.z+radius<S.nearPlane||c.z-radius>S.visibleDepth||Math.abs(c.x)>Math.max(0,c.z)*W/(2*f)+radius*2+1)continue;
    for(const tr of m.triangles)drawTri(tr);
    if(m.details&&distance(cam,center)<10)for(const detail of m.details)for(const tr of detailTriangles(detail,wind))details.push(tr);
   }
   for(const p of world.grassPatches){
    const d=distance(p,cam);if(d>13)continue;
    const q=transform(p);if(q.z<-.5||Math.abs(q.x)>Math.max(0,q.z)*W/(2*f)+1)continue;
    for(const tr of grassTriangles(p,wind)){if(d<8)details.push(tr);else drawTri(tr)}
   }
   ctx2.putImageData(img,0,0);revision++;
  }
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(target,0,0,w,h);
  // Near blades, leaf tips and fine branches are drawn at the real CSS resolution.
  // Every triangle is tested against the opaque raster at its vertices and centroid.
  const detailProjected=[];
  for(const tr of details){
   const ps=[tr.a,tr.b,tr.c].map(p=>{const q=cameraSpace(cam,p);return q.z>=S.nearPlane&&q.z<=S.visibleDepth?projectCamera(w,h,q):null});
   if(ps.some(p=>!p))continue;
   const center={x:(ps[0].x+ps[1].x+ps[2].x)/3,y:(ps[0].y+ps[1].y+ps[2].y)/3,depth:3/(1/ps[0].depth+1/ps[1].depth+1/ps[2].depth)};
   if(!visible(w,h,center,.06)||ps.some(p=>p.x>=0&&p.x<w&&p.y>=0&&p.y<h&&!visible(w,h,p,.045)))continue;
   detailProjected.push({ps,depth:center.depth,color:tr.color})
  }
  detailProjected.sort((a,b)=>b.depth-a.depth);
  for(const {ps,depth:d,color} of detailProjected){const a=fog(d),c=colorMix(color,P.fog,a);ctx.fillStyle='rgb('+c.map(Math.round).join(',')+')';ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);ctx.lineTo(ps[1].x,ps[1].y);ctx.lineTo(ps[2].x,ps[2].y);ctx.closePath();ctx.fill()}
  lastRenderMs=performance.now()-started;
 }
 function visible(w,h,p,tolerance=.025){
  if(!p||p.x<0||p.x>=w||p.y<0||p.y>=h)return false;
  const x=clamp(Math.floor(p.x/w*W),0,W-1),y=clamp(Math.floor(p.y/h*H),0,H-1),z=depth[y*W+x];
  return !z||1/z>=p.depth-tolerance
 }
 return{render,visible,get resolution(){return[W,H]},get lastRenderMs(){return lastRenderMs},get revision(){return revision}}
}
