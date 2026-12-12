import {LANDSCAPE_SPEC as L,WALK_SPEC as S} from './wandering-tokens.js?v=vds0150-landscape1';
import {clamp,mix,smooth,heightAt,distance,projectCamera,clipPlane,cameraSpace,focal} from './wandering-geometry.js?v=vds0150-landscape1';
import {PALETTE as P,colorMix,windAt,grassTriangles} from './wandering-landscape.js?v=vds0150-landscape1';
import {scenicField} from './wandering-terrain.js?v=vds0150-landscape1';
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
function groundColor(world,x,z,y){
 const f=scenicField(world,x,z),variation=.045*Math.sin(x*.41+z*.23)+.035*Math.cos(x*.16-z*.31),a=clamp(f.density*.7+.12+variation-.08*y,0,1);
 return colorMix(P.groundLight,P.groundShade,a)
}
function buildRoads(world){
 const out=[];
 for(const e of world.edges.values()){
  const rows=e.samples.map((p,i)=>{
   const a=e.samples[Math.max(0,i-1)],b=e.samples[Math.min(e.samples.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)||1;
   const width=e.width*(1+.055*Math.sin(p.x*.8+p.z*.55));
   return [-.5,-.32,0,.32,.5].map(f=>{const x=p.x+dz/n*width*f,z=p.z-dx/n*width*f;return{x,y:heightAt(world.terrain,x,z)+.024,z}})
  });
  for(let i=1;i<rows.length;i++)for(let j=0;j<4;j++){
   const a=rows[i-1][j],b=rows[i][j],c=rows[i-1][j+1],d=rows[i][j+1],middle=j===1||j===2;
   const shade=.10+.06*Math.sin(a.x*.4+a.z*.28),path=colorMix(P.path,P.pathShade,shade);
   const color=middle?path:colorMix(path,groundColor(world,a.x,a.z,a.y),.61);
   out.push({a,b,c,color,center:a},{a:b,b:d,c,color,center:a});
  }
 }return out
}
function sky(buffer,W,H,cam,world,light){
 const horizon=H*S.horizonRatio;
 for(let x=0;x<W;x++){
  const angle=cam.yaw+Math.atan2(x-W/2,focal(W,H)),v=Math.sin(angle*2.2+world.phase)*.5+Math.sin(angle*4.3+world.phase2)*.22;
  const far=horizon-H*(.055+.042*v),near=horizon-H*(.025+.027*Math.sin(angle*3.6+world.phase2));
  for(let y=0;y<H;y++){
   let c;if(y<far){const t=clamp(y/horizon,0,1);c=colorMix(P.sky,P.fog,t*.52)}else if(y<near)c=colorMix(P.farHill,P.fog,.62);else c=P.fog;
   buffer[y*W+x]=pack(c[0]*light,c[1]*light,c[2]*light)
  }
 }
}
export function makeLandscapeRenderer(){
 let worldRef=null,roads=[],target=null,ctx2=null,img=null,buf=null,depth=null,W=0,H=0,cache=null;
 function setup(w,h){
  // A bounded raster target keeps geometry/depth exact in the sampled image.
  const scale=Math.min(.65,800/w,480/h);const nw=Math.max(1,Math.round(w*scale)),nh=Math.max(1,Math.round(h*scale));
  if(nw===W&&nh===H)return;
  W=nw;H=nh;target=document.createElement('canvas');target.width=W;target.height=H;ctx2=target.getContext('2d',{alpha:false});img=ctx2.createImageData(W,H);buf=new Uint32Array(img.data.buffer);depth=new Float32Array(W*H);cache=null;
 }
 function render(ctx,w,h,cam,world,t,staticMode=false){
  setup(w,h);if(worldRef!==world){worldRef=world;roads=buildRoads(world);cache=null}
  const time=staticMode?0:Math.floor(t*4)/4,key=[W,H,cam.x,cam.y,cam.z,cam.yaw,time].join(':');
  if(cache!==key){
   cache=key;depth.fill(0);const light=.975+.023*Math.sin(time*Math.PI*2/510+world.phase),wind=windAt(time,world.seed);sky(buf,W,H,cam,world,light);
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
    const color=groundColor(world,min+(i+.5)*cell,min+(j+.5)*cell,heights[j*n+i]);
    drawCamera(a,b,c,color);drawCamera(b,d,c,color)
   }
   for(const r of roads){if(distance(cam,r.center)<reach)drawTri(r)}
   for(const m of world.opaqueMeshes){
    const b=m.bounds,center={x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2};
    if(distance(cam,center)>reach+5)continue;
    const c=transform({x:center.x,y:(b.minY+b.maxY)/2,z:center.z}),radius=Math.hypot(b.maxX-b.minX,b.maxZ-b.minZ)/2;
    if(c.z+radius<S.nearPlane||c.z-radius>S.visibleDepth||Math.abs(c.x)>Math.max(0,c.z)*W/(2*f)+radius*2+1)continue;
    for(const tr of m.triangles)drawTri(tr)
   }
   for(const p of world.grassPatches){
    const d=distance(p,cam);if(d>13)continue;
    const q=transform(p);if(q.z<-.5||Math.abs(q.x)>Math.max(0,q.z)*W/(2*f)+1)continue;
    for(const tr of grassTriangles(p,wind))drawTri(tr)
   }
   ctx2.putImageData(img,0,0)
  }
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(target,0,0,w,h);
 }
 function visible(w,h,p,tolerance=.025){
  if(!p||p.x<0||p.x>=w||p.y<0||p.y>=h)return false;
  const x=clamp(Math.floor(p.x/w*W),0,W-1),y=clamp(Math.floor(p.y/h*H),0,H-1),z=depth[y*W+x];
  return !z||1/z>=p.depth-tolerance
 }
 return{render,visible,get resolution(){return[W,H]}}
}
