import {LANDSCAPE_SPEC as L,WALK_SPEC as S} from './wandering-tokens.js?v=vds0150-landscape4';
import {clamp,mix,heightAt,along,distance,projectPoint,unprojectAt} from './wandering-geometry.js?v=vds0150-landscape4';
// Exact grid-plane traversal: include cell borders and internal triangle diagonals.
// Height minus ray height is linear within each terrain triangle.
export function terrainClearance(eye,p,terrain,stopAt=Infinity){
 const dx=p.x-eye.x,dz=p.z-eye.z,dy=p.y-eye.y,{cell,min}=terrain;
 const horizontal=Math.hypot(dx,dz);if(horizontal<1e-6)return -Infinity;
 let t=Math.min(.02/horizontal,.1),end=1-Math.min(.025/horizontal,.1),best=-Infinity;
 const check=s=>{const x=eye.x+dx*s,z=eye.z+dz*s;best=Math.max(best,heightAt(terrain,x,z)-(eye.y+dy*s));return best>=stopAt};
 if(check(t))return best;
 for(let iter=0;t<end-1e-9&&iter<2048;iter++){
  const x=eye.x+dx*(t+1e-8),z=eye.z+dz*(t+1e-8),i=Math.floor((x-min)/cell),j=Math.floor((z-min)/cell);
  const tx=dx?(min+(i+(dx>0?1:0))*cell-eye.x)/dx:Infinity;
  const tz=dz?(min+(j+(dz>0?1:0))*cell-eye.z)/dz:Infinity;
  let next=Math.min(tx,tz,end);if(next<=t+1e-9)next=Math.min(end,t+1e-6);
  const diag=(min*2+(i+j+1)*cell-eye.x-eye.z)/(dx+dz);
  if(diag>t&&diag<next&&check(diag))return best;
  if(check(next))return best;t=next;
 }return best;
}
// Scalar Möller-Trumbore, with segment-box rejection before triangle tests.
// The exact same opaque triangle geometry is retained at both raster resolutions.
function rayTriangle(eye,d,a,b,c){
 const ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;
 const hx=d.y*vz-d.z*vy,hy=d.z*vx-d.x*vz,hz=d.x*vy-d.y*vx;
 const det=ux*hx+uy*hy+uz*hz;if(Math.abs(det)<1e-9)return false;
 const sx=eye.x-a.x,sy=eye.y-a.y,sz=eye.z-a.z,inv=1/det,u=(sx*hx+sy*hy+sz*hz)*inv;
 if(u<0||u>1)return false;
 const qx=sy*uz-sz*uy,qy=sz*ux-sx*uz,qz=sx*uy-sy*ux;
 const v=(d.x*qx+d.y*qy+d.z*qz)*inv;if(v<0||u+v>1)return false;
 const t=(vx*qx+vy*qy+vz*qz)*inv;return t>1e-5&&t<.997;
}
function segmentBox(eye,d,b){
 let lo=0,hi=1;
 for(const [k,min,max] of [['x',b.minX,b.maxX],['y',b.minY,b.maxY],['z',b.minZ,b.maxZ]]){
  if(!Number.isFinite(min)||!Number.isFinite(max))continue;
  if(Math.abs(d[k])<1e-9){if(eye[k]<min||eye[k]>max)return false;continue}
  let a=(min-eye[k])/d[k],z=(max-eye[k])/d[k];if(a>z){const t=a;a=z;z=t}
  lo=Math.max(lo,a);hi=Math.min(hi,z);if(lo>hi)return false
 }
 return true
}
export function isOccluded(eye,p,world,clearance=.006){
 if(terrainClearance(eye,p,world.terrain,clearance)>=clearance)return true;
 const d={x:p.x-eye.x,y:p.y-eye.y,z:p.z-eye.z};
 for(const mesh of world.opaqueMeshes??[]){
  if(mesh.bounds&&!segmentBox(eye,d,mesh.bounds))continue;
  for(const tr of mesh.triangles){if(rayTriangle(eye,d,tr.a,tr.b,tr.c))return true}
 }return false;
}
// Check actual attached road arms, in arc-length units, including previous/next main edges.
function arm(world,edgeId,fromEnd,len,spacing,lateral,out){
 const e=world.edges.get(edgeId);let d=0;
 while(d<=Math.min(len,e.length)+1e-8){
  const p=along(e,fromEnd?e.length-d:d);
  for(const side of lateral){const off=clamp(side,-e.width*.44,e.width*.44),x=p.x+Math.cos(p.heading)*off,z=p.z-Math.sin(p.heading)*off;out.push({x,z,y:heightAt(world.terrain,x,z)})}
  d+=spacing;
 }
 // The approach envelope may be longer than one path edge.
 const remain=len-e.length;
 if(remain>1e-8){
  const node=fromEnd?e.a:e.b,other=node.links.find(id=>id!==edgeId&&world.edges.get(id).kind===e.kind&&(fromEnd?world.edges.get(id).b.id===node.id:world.edges.get(id).a.id===node.id));
  if(other)arm(world,other,fromEnd,remain,spacing,lateral,out);
 }
}
export function junctionSamples(world,j,exit=false,eyes=false){
 const out=[],node=world.nodes.get(exit?j.exit:j.entry),v=L.visibility,t=L.topology,spacing=eyes?v.poseSampleStep:v.junctionProbeSpacing,lateral=eyes?[0]:v.junctionProbeOffsets;
 for(const id of node.links){const e=world.edges.get(id),fromEnd=e.b.id===node.id,len=eyes?(fromEnd?(exit?t.exitApproach:t.entryApproach):(exit?t.exitAfter:t.entryAfter)):v.junctionProbeLength;
 arm(world,id,fromEnd,len,spacing,lateral,out)}
 return out.map(p=>({...p,y:p.y+(eyes?S.eyeHeight:.03)}));
}
export function validateLandscape(world){
 let minClearance=Infinity,maxGrade=0,maxSample=0,pairs=0;
 for(const e of world.edges.values())for(let i=1;i<e.samples.length;i++){
  const a=e.samples[i-1],b=e.samples[i],d=distance(a,b);maxGrade=Math.max(maxGrade,Math.abs(a.y-b.y)/(d||1));maxSample=Math.max(maxSample,e.arc[i]-e.arc[i-1]);
 }
 // The ridge-plane crossing is an exact point on the real terrain, an efficient
 // positive certificate. If the crossing is insufficient, use the exact DDA.
 for(const j of world.detours)for(const reverse of [false,true]){
  const eyes=junctionSamples(world,j,reverse,true),probes=junctionSamples(world,j,!reverse,false);
  for(const eye of eyes)for(const p of probes){
   pairs++;const r=j.ridge,a=eye.x*r.nx+eye.z*r.nz,b=p.x*r.nx+p.z*r.nz,k=a/(a-b);
   let gap=-Infinity;if(k>0&&k<1)gap=heightAt(world.terrain,mix(eye.x,p.x,k),mix(eye.z,p.z,k))-mix(eye.y,p.y,k);
   if(gap<L.visibility.minOcclusionClearance)gap=terrainClearance(eye,p,world.terrain,L.visibility.minOcclusionClearance);
   minClearance=Math.min(minClearance,gap);
  }
 }
 // A local forward section at each fork must remain visible; never pass by hiding all roads.
 let localVisible=true;
 for(const j of world.detours){
  const entry=world.nodes.get(j.entry),e=world.edges.get(world.entryOptions.get(j.entry)),eye={x:entry.x,y:entry.y+S.eyeHeight,z:entry.z},p=along(e,Math.min(2,e.length));
  if(terrainClearance(eye,{...p,y:p.y+.03},world.terrain,.008)>=.008)localVisible=false;
 }
 return{ok:minClearance>=L.visibility.minOcclusionClearance&&maxGrade<=L.scenery.pathMaxGrade&&maxSample<=L.topology.arcTableStep+.001&&localVisible,minClearance,maxGrade,maxSample,pairs,localVisible};
}
export function articleProjection(W,H,cam,world,p,width=0,height=0){
 const q=projectPoint(W,H,cam,p);if(!q||q.x<0||q.x>W||q.y<0||q.y>H||isOccluded(cam,p,world))return null;
 if(!width||!height)return q;
 let count=1;for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
 const target=unprojectAt(W,H,cam,q.x+x*width/2,q.y+y*height/2,q.depth);if(!isOccluded(cam,target,world))count++;
 }return count>=L.visibility.articleVisibleMin?q:null;
}
