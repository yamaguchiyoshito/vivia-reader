import {LANDSCAPE_SPEC as L,WALK_SPEC as S} from '../design/tokens.js?v=vds0150-landscape5';
import {clamp,mix,smooth,heightAt,distance,projectCamera,clipPlane,cameraSpace,focal} from '../model/geometry.js?v=vds0150-landscape5';
import {PALETTE as P,colorMix,windAt,grassTriangles,detailTriangles} from './landscape.js?v=vds0150-landscape5';
import {buildGroundMaterial} from './ground.js?v=vds0150-landscape5';
const pack=(r,g,b)=>((255<<24)|(clamp(Math.round(b),0,255)<<16)|(clamp(Math.round(g),0,255)<<8)|clamp(Math.round(r),0,255))>>>0;
const fog=d=>smooth((d-L.visibility.pathFogStart)/(L.visibility.pathFogEnd-L.visibility.pathFogStart));
const NIGHT_SKY={...P,sky:[25,40,34],fog:[38,61,48],farHill:[48,70,56],groundShade:[29,46,37]};
const worldColor=(color,d,light=1,palette=P)=>{const a=fog(d);return pack(mix(color[0]*light,palette.fog[0],a),mix(color[1]*light,palette.fog[1],a),mix(color[2]*light,palette.fog[2],a))};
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
   if(z>depth[k]){depth[k]=z;if(color!==null)buffer[k]=color}
  }
 }
}
// Use fixed world-space pigment and precomputed atmospheric coefficients.
function sky(buffer,W,H,cam,world,light,P){
 const horizon=H*S.horizonRatio,f=focal(W,H),far=colorMix(P.farHill,P.fog,.28),mid=colorMix(P.farHill,P.groundShade,.28);
 const rows=new Uint32Array(H),farRow=new Uint32Array(H),midRow=new Uint32Array(H);
 for(let y=0;y<H;y++){
  const t=clamp(y/horizon,0,1),v=colorMix(P.sky,P.fog,smooth(t)*.88);
  const a=colorMix(far,P.fog,smooth((t-.69)/.31)*.97),b=colorMix(mid,P.fog,smooth((t-.77)/.23)*.97);
  rows[y]=pack(v[0]*light,v[1]*light,v[2]*light);
  farRow[y]=pack(a[0]*light,a[1]*light,a[2]*light);midRow[y]=pack(b[0]*light,b[1]*light,b[2]*light);
  buffer.fill(rows[y],y*W,(y+1)*W);
 }
 const blend=(a,b,t)=>pack(mix(a&255,b&255,t),mix((a>>>8)&255,(b>>>8)&255,t),mix((a>>>16)&255,(b>>>16)&255,t));
 for(let x=0;x<W;x++){
  const a=cam.yaw+Math.atan2(x-W/2,f);
  // Azimuth is periodic across a full turn (integer harmonics below).
  const h1=horizon-H*(.11+.052*Math.sin(a*2+world.phase)+.030*Math.sin(a*6+world.phase2)+.014*Math.sin(a*11+.9));
  const h2=horizon-H*(.068+.036*Math.sin(a*3+world.phase2)+.018*Math.sin(a*8+world.phase)+.009*Math.cos(a*13));
  const begin=Math.max(0,Math.floor(Math.min(h1,h2))),end=Math.min(H,Math.ceil(horizon));
  for(let y=begin;y<end;y++){
   const a1=smooth((y+.5-h1)/2.1),a2=smooth((y+.5-h2)/2.1),k=y*W+x;
   let p=buffer[k];if(a1>0)p=a1===1?farRow[y]:blend(p,farRow[y],a1);if(a2>0)p=a2===1?midRow[y]:blend(p,midRow[y],a2);buffer[k]=p;
  }
 }
}
function paintGround(buf,depth,W,H,cam,ground,light,quality,P){
 const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw),f=focal(W,H),{maskN:n,maskCell:cell,min,baked}=ground;
 const colX=new Float32Array(W),colZ=new Float32Array(W),mul=new Float32Array(256),fr=new Float32Array(256),fg=new Float32Array(256),fb=new Float32Array(256);
 const limit=L.visibility.pathFogEnd;
 for(let k=0;k<256;k++){const a=fog(k*limit/255);mul[k]=(1-a)*light;fr[k]=a*P.fog[0];fg[k]=a*P.fog[1];fb[k]=a*P.fog[2]}
 const x0=(cam.x-min)/cell,z0=(cam.z-min)/cell;
 for(let x=0;x<W;x++){const dx=(x+.5-W/2)/f;colX[x]=(dx*c+s)/cell;colZ[x]=(-dx*s+c)/cell}
 const fogColor=pack(...P.fog);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=y*W+x,d=depth[k];if(!d)continue;
  const z=1/d;if(z>=limit){buf[k]=fogColor;continue}
  const u=clamp(x0+colX[x]*z,0,n-1.00001),v=clamp(z0+colZ[x]*z,0,n-1.00001),fidx=Math.min(255,Math.round(z*255/limit)),m=mul[fidx];
  let r,g,b;
  if(quality==='still'){
   const i=u|0,j=v|0,a=u-i,t=v-j,idx=j*n+i,p0=baked[idx],p1=baked[idx+1],p2=baked[idx+n],p3=baked[idx+n+1];
   r=mix(mix(p0&255,p1&255,a),mix(p2&255,p3&255,a),t);
   g=mix(mix((p0>>>8)&255,(p1>>>8)&255,a),mix((p2>>>8)&255,(p3>>>8)&255,a),t);
   b=mix(mix((p0>>>16)&255,(p1>>>16)&255,a),mix((p2>>>16)&255,(p3>>>16)&255,a),t);
  }else{const p=baked[Math.round(v)*n+Math.round(u)];r=p&255;g=(p>>>8)&255;b=(p>>>16)&255;}
  buf[k]=(Math.round(r*m+fr[fidx])|(Math.round(g*m+fg[fidx])<<8)|(Math.round(b*m+fb[fidx])<<16)|0xff000000)>>>0;
 }
}
// Exact heightfield triangles, with conservative tile culling. No height LOD.
export function terrainTiles(ter,step=12){
 const {n,min,cell}=ter,tiles=[];
 for(let j=0;j<n-1;j+=step)for(let i=0;i<n-1;i+=step){
  const i1=Math.min(n-1,i+step),j1=Math.min(n-1,j+step),x=min+(i+i1)*cell/2,z=min+(j+j1)*cell/2,radius=Math.hypot(i1-i,j1-j)*cell/2;
  tiles.push({i,j,i1,j1,x,z,radius});
 }
 return tiles;
}
export function makeLandscapeRenderer(){
 let worldRef=null,ground=null,tiles=[],target=null,ctx2=null,img=null,buf=null,depth=null,W=0,H=0,cache=null,details=[],lastRenderMs=0,revision=0,quality='still',motionScale=.38;const targets=new Map();
 // Only the terrain depth is invariant under wind/light changes at an exact camera pose.
 let terrainKey=null,terrainDepth=null,terrainBuilds=0,terrainHits=0;
 function setup(w,h,moving){
  // A bounded raster target keeps geometry/depth exact in the sampled image.
  quality=moving?'motion':'still';
  const scale=moving?Math.min(motionScale,w>=1100?420/w:480/w,w>=1100?280/h:300/h):Math.min(.82,1080/w,620/h);
  const nw=Math.max(1,Math.round(w*scale)),nh=Math.max(1,Math.round(h*scale));
  if(nw===W&&nh===H)return;
  W=nw;H=nh;const id=W+'x'+H;let frame=targets.get(id);
  if(!frame){const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const context=canvas.getContext('2d',{alpha:false}),image=context.createImageData(W,H);
   frame={canvas,context,image,buf:new Uint32Array(image.data.buffer),depth:new Float32Array(W*H)};targets.set(id,frame);if(targets.size>5)targets.delete(targets.keys().next().value)}
  target=frame.canvas;ctx2=frame.context;img=frame.image;buf=frame.buf;depth=frame.depth;cache=null;
 }
 function render(ctx,w,h,cam,world,t,staticMode=false,moving=false,dark=false){
  const palette=dark?NIGHT_SKY:P;
  const started=performance.now();setup(w,h,moving&&!staticMode);if(worldRef!==world){worldRef=world;ground=buildGroundMaterial(world);tiles=terrainTiles(world.terrain);cache=null;terrainKey=null;terrainDepth=null}
  const time=staticMode?0:Math.floor(t*4)/4,poseKey=[W,H,cam.x,cam.y,cam.z,cam.yaw].join(':'),key=poseKey+':'+time+':'+dark;
  if(cache!==key){
   cache=key;details=[];const light=(.975+.023*Math.sin(time*Math.PI*2/510+world.phase))*(dark?.31:1),wind=windAt(time,world.seed);sky(buf,W,H,cam,world,dark?1:light,palette);
   const cos=Math.cos(cam.yaw),sin=Math.sin(cam.yaw),f=focal(W,H),horizon=H*S.horizonRatio;
   const transform=p=>{const x=p.x-cam.x,z=p.z-cam.z;return{x:x*cos-z*sin,y:p.y-cam.y,z:x*sin+z*cos}};
   const project=p=>p.screen??(p.screen={x:W/2+f*p.x/p.z,y:horizon-f*p.y/p.z,depth:p.z});
   const drawCamera=(a,b,c,color)=>{
    if((a.z<S.nearPlane&&b.z<S.nearPlane&&c.z<S.nearPlane)||(a.z>S.visibleDepth&&b.z>S.visibleDepth&&c.z>S.visibleDepth))return;
    const t=W/(2*f);
    if((a.x < -a.z*t-1&&b.x < -b.z*t-1&&c.x < -c.z*t-1)||(a.x>a.z*t+1&&b.x>b.z*t+1&&c.x>c.z*t+1))return;
    const shade=color===null?null:worldColor(color,(a.z+b.z+c.z)/3,light,palette);
    if(a.z>=S.nearPlane&&b.z>=S.nearPlane&&c.z>=S.nearPlane&&a.z<=S.visibleDepth&&b.z<=S.visibleDepth&&c.z<=S.visibleDepth){
     rasterTriangle(buf,depth,W,H,project(a),project(b),project(c),shade);return;
    }
    let ps=[a,b,c];if(ps.some(p=>p.z<S.nearPlane))ps=clipPlane(ps,S.nearPlane);if(ps.some(p=>p.z>S.visibleDepth))ps=clipPlane(ps,S.visibleDepth,false);
    if(ps.length<3)return;
    const q=ps.map(project);for(let i=1;i<q.length-1;i++)rasterTriangle(buf,depth,W,H,q[0],q[i],q[i+1],shade);
   };
   const drawTri=tr=>drawCamera(transform(tr.a),transform(tr.b),transform(tr.c),tr.color);
   // Height-field triangles exactly match heightAt / ray traversal.
   const ter=world.terrain,{min,n,cell,heights}=ter,reach=S.visibleDepth+4;
   const tan=W/(2*f),near=S.nearPlane,far=S.visibleDepth;
   // The same exact triangles are used for both modes. Cache projection of each
   // shared vertex; only triangles crossing clipping planes use the slow path.
   const terrainTriangle=(a,b,c)=>{
    if(a.z>=near&&b.z>=near&&c.z>=near&&a.z<=far&&b.z<=far&&c.z<=far){
     if((a.x < -a.z*tan-1&&b.x < -b.z*tan-1&&c.x < -c.z*tan-1)||(a.x>a.z*tan+1&&b.x>b.z*tan+1&&c.x>c.z*tan+1))return;
     rasterTriangle(buf,depth,W,H,project(a),project(b),project(c),null)
    }else drawCamera(a,b,c,null)
   };
   if(quality==='still'&&terrainKey===poseKey&&terrainDepth?.length===depth.length){
    depth.set(terrainDepth);terrainHits++;
   }else{
    depth.fill(0);terrainBuilds++;
   for(const tile of tiles){
    const dx=tile.x-cam.x,dz=tile.z-cam.z,qx=dx*cos-dz*sin,qz=dx*sin+dz*cos,r=tile.radius;
    if(qz+r<S.nearPlane||qz-r>S.visibleDepth||Math.abs(qx)>Math.max(0,qz)*tan+r*(1+tan)+1)continue;
    const {i:i0,j:j0,i1,j1}=tile,width=i1-i0+1,rows=j1-j0+1,verts=new Array(width*rows);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
     const x=min+i*cell-cam.x,z=min+j*cell-cam.z,k=(j-j0)*width+i-i0;verts[k]={x:x*cos-z*sin,y:heights[j*n+i]-cam.y,z:x*sin+z*cos}
    }
    for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
     const k=(j-j0)*width+i-i0,a=verts[k],b=verts[k+1],c=verts[k+width],d=verts[k+width+1];
     if(a.z < -cell*2||a.z>S.visibleDepth+cell*2||Math.abs(a.x)>Math.max(0,a.z)*tan+cell*3)continue;
     terrainTriangle(a,b,c);terrainTriangle(b,d,c)
    }
   }
    // Never cache the depth after opaque scenery or moving grass has been drawn.
    if(quality==='still'){
     if(terrainDepth?.length!==depth.length)terrainDepth=new Float32Array(depth.length);
     terrainDepth.set(depth);terrainKey=poseKey;
    }
   }
   // Shade the actual terrain surface by inverse projection. The road mask is a
   // union of connected strips on that surface, so junctions have no depth conflicts.
   paintGround(buf,depth,W,H,cam,ground,light,quality,palette);
   for(const m of world.opaqueMeshes){
    const b=m.bounds,center={x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2};
    if(distance(cam,center)>reach+5)continue;
    const c=transform({x:center.x,y:(b.minY+b.maxY)/2,z:center.z}),radius=Math.hypot(b.maxX-b.minX,b.maxZ-b.minZ)/2;
    if(c.z+radius<S.nearPlane||c.z-radius>S.visibleDepth||Math.abs(c.x)>Math.max(0,c.z)*W/(2*f)+radius*2+1)continue;
    const transformed=new Map(),vertex=p=>{let v=transformed.get(p);if(!v){v=transform(p);transformed.set(p,v)}return v};
    for(const tr of m.triangles)drawCamera(vertex(tr.a),vertex(tr.b),vertex(tr.c),tr.color);
    if(m.details&&distance(cam,center)<(quality==='motion'?6.8:10))for(const detail of m.details){
     // Only fine, non-occluding marks change with detail budget.
     if(quality==='motion'&&detail.kind==='leaf'&&detail.length<.145)continue;
     for(const tr of detailTriangles(detail,wind))details.push(tr);
    }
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
  for(const {ps,depth:d,color} of detailProjected){const a=fog(d),c=colorMix(dark?color.map(v=>v*.31):color,palette.fog,a);ctx.fillStyle='rgb('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+')';ctx.beginPath();ctx.moveTo(ps[0].x,ps[0].y);ctx.lineTo(ps[1].x,ps[1].y);ctx.lineTo(ps[2].x,ps[2].y);ctx.closePath();ctx.fill()}
  lastRenderMs=performance.now()-started;
 }
 function visible(w,h,p,tolerance=.025){
  if(!p||p.x<0||p.x>=w||p.y<0||p.y>=h)return false;
  const x=clamp(Math.floor(p.x/w*W),0,W-1),y=clamp(Math.floor(p.y/h*H),0,H-1),z=depth[y*W+x];
  return !z||1/z>=p.depth-tolerance
 }
 return{render,visible,get resolution(){return[W,H]},get lastRenderMs(){return lastRenderMs},get revision(){return revision},get quality(){return quality},get terrainDepthStats(){return {builds:terrainBuilds,hits:terrainHits,bytes:terrainDepth?.byteLength??0}}}
}
