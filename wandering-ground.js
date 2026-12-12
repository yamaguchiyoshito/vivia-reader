// VDS-WLD-129/130/132: the road is a ground material, not an overlapping mesh.
import {clamp,mix,smooth,heightAt} from './wandering-geometry.js?v=vds0150-landscape5';
import {PALETTE as P,colorMix} from './wandering-landscape.js?v=vds0150-landscape5';
import {scenicField} from './wandering-terrain.js?v=vds0150-landscape5';
function gridSample(data,n,min,cell,x,z,stride=1,k=0){
 const u=clamp((x-min)/cell,0,n-1.00001),v=clamp((z-min)/cell,0,n-1.00001),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 const l=(j*n+i)*stride+k,r=l+n*stride;
 return mix(mix(data[l],data[l+stride],a),mix(data[r],data[r+stride],a),b);
}
export function buildGroundMaterial(world){
 const ter=world.terrain,{min,cell,n,heights}=ter,maskCell=.105,maskN=Math.ceil((n-1)*cell/maskCell)+1;
 const roadMask=new Uint8Array(maskN*maskN),shade=new Float32Array(n*n),color=new Uint8Array(n*n*3);
 // Continuous union of all path segments. No overlapping road triangles or z-fighting.
 for(const e of world.edges.values())for(let i=1;i<e.samples.length;i++){
  const a=e.samples[i-1],b=e.samples[i],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
  const reach=e.width*.65+.12;
  const i0=Math.max(0,Math.floor((Math.min(a.x,b.x)-reach-min)/maskCell)),i1=Math.min(maskN-1,Math.ceil((Math.max(a.x,b.x)+reach-min)/maskCell));
  const j0=Math.max(0,Math.floor((Math.min(a.z,b.z)-reach-min)/maskCell)),j1=Math.min(maskN-1,Math.ceil((Math.max(a.z,b.z)+reach-min)/maskCell));
  for(let j=j0;j<=j1;j++)for(let k=i0;k<=i1;k++){
   const x=min+k*maskCell,z=min+j*maskCell,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(len2||1),0,1);
   const d=Math.hypot(x-mix(a.x,b.x,t),z-mix(a.z,b.z,t));
   const width=e.width*(1+.09*Math.sin(x*.8+z*.55)+.035*Math.cos(x*3.1-z*1.8));
   // Soft, irregular grass/soil boundary; exactly one material at each surface point.
   const coverage=1-smooth((d-width*.38)/(width*.14+.035)),idx=j*maskN+k;
   roadMask[idx]=Math.max(roadMask[idx],Math.round(255*coverage));
  }
 }
 // Soft contact shadows and directional canopy shade, baked in world coordinates.
 for(const p of world.places??[]){
  if(p.kind!=='tree'&&p.kind!=='stone'&&p.kind!=='grass')continue;
  const scale=p.scale??1,tree=p.kind==='tree',stone=p.kind==='stone',rx=scale*(tree?2.65:stone?.9:.38),rz=scale*(tree?1.75:stone?.65:.30);
  const x0=p.x+(tree?.65*scale:.12*scale),z0=p.z+(tree?.7*scale:.1*scale),gain=tree?.24:stone?.20:.085;
  const i0=Math.max(0,Math.floor((x0-rx*2-min)/cell)),i1=Math.min(n-1,Math.ceil((x0+rx*2-min)/cell)),j0=Math.max(0,Math.floor((z0-rz*2-min)/cell)),j1=Math.min(n-1,Math.ceil((z0+rz*2-min)/cell));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   const qx=(min+i*cell-x0)/rx,qz=(min+j*cell-z0)/rz,d=qx*qx+qz*qz,k=j*n+i;
   if(d<4)shade[k]=Math.min(.36,shade[k]+gain*Math.exp(-2*d));
  }
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=min+i*cell,z=min+j*cell,k=j*n+i,y=heights[k],f=scenicField(world,x,z);
  const variation=.16*Math.sin(x*.19+z*.23)+.095*Math.cos(x*.43-z*.21)+.045*Math.sin(x*1.4+z*.8);
  const sx=(heights[j*n+Math.min(n-1,i+1)]-heights[j*n+Math.max(0,i-1)])/(2*cell),sz=(heights[Math.min(n-1,j+1)*n+i]-heights[Math.max(0,j-1)*n+i])/(2*cell);
  const a=clamp(f.density*.76+.11+variation-.06*y,0,1),c=colorMix(P.groundLight,P.groundShade,a),s=clamp(1-shade[k]*.72+.36*(sx-sz),.70,1.08);
  for(let m=0;m<3;m++)color[k*3+m]=clamp(Math.round(c[m]*s),0,255);
 }
 const ground={min,cell,n,maskCell,maskN,roadMask,shade,color};
 // Bake the expensive continuous material functions ONCE, in world space.
 // This replaces repeated trigonometry, shadow/road and terrain-color lookups
 // at every rendered ground pixel. The texture is derived, not external.
 const baked=new Uint32Array(maskN*maskN),out=[0,0,0];
 for(let j=0;j<maskN;j++)for(let i=0;i<maskN;i++){
  const x=min+i*maskCell,z=min+j*maskCell,idx=j*maskN+i;
  sampleGround(ground,x,z,out);
  const soil=roadMask[idx]/255;
  // Sparse, restrained pigment granulation; static across camera movement.
  const noise=(((Math.imul(i^world.seed,374761393)^Math.imul(j,668265263))>>>12)&255)/255-.5;
  const grain=noise*(2.4-soil*.8);
  const k0=clamp(Math.round(out[0]+grain),0,255),k1=clamp(Math.round(out[1]+grain),0,255),k2=clamp(Math.round(out[2]+grain),0,255);
  baked[idx]=(k0|(k1<<8)|(k2<<16)|0xff000000)>>>0;
 }
 return{...ground,baked};
}
export function roadCoverage(ground,x,z){return gridSample(ground.roadMask,ground.maskN,ground.min,ground.maskCell,x,z)/255}
export function sampleGround(ground,x,z,out){
 const {n,min,cell,color,shade}=ground,u=clamp((x-min)/cell,0,n-1.00001),v=clamp((z-min)/cell,0,n-1.00001),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 const l=(j*n+i)*3,r=l+n*3,mask=roadCoverage(ground,x,z),shadow=gridSample(shade,n,min,cell,x,z);
 const dirt=clamp(.46+.14*Math.sin(x*.7+z*.31)+.09*Math.cos(x*2.1-z*1.2),.15,.78);
 const t=mask*.84;
 for(let k=0;k<3;k++){
  const g=mix(mix(color[l+k],color[l+3+k],a),mix(color[r+k],color[r+3+k],a),b);
  const soil=mix(P.path[k],P.pathShade[k],dirt)*(1-shadow*.82);
  out[k]=mix(g,soil,t);
 }
 return out;
}

export function bakedGroundPixel(ground,x,z,interpolate=false){
 const {maskN:n,maskCell:cell,min,baked}=ground;
 const u=clamp((x-min)/cell,0,n-1.00001),v=clamp((z-min)/cell,0,n-1.00001);
 if(!interpolate)return baked[Math.round(v)*n+Math.round(u)];
 const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*n+i,cs=[baked[k],baked[k+1],baked[k+n],baked[k+n+1]];
 const ch=shift=>Math.round(mix(mix((cs[0]>>>shift)&255,(cs[1]>>>shift)&255,a),mix((cs[2]>>>shift)&255,(cs[3]>>>shift)&255,a),b));
 return (ch(0)|(ch(8)<<8)|(ch(16)<<16)|0xff000000)>>>0;
}
