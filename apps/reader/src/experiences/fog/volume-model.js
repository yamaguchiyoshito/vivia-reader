// Situated Fog: virtual metres, linear sRGB, fixed eye-level perspective.
export const FOG=Object.freeze({
  eye:1.6,far:60,fov:45,moonAzimuth:-25,moonElevation:30,ambient:.035,direct:.35,g:.75,albedo:.98,
  tint:'#C4CDC9',sky:'#101C16',ground:'#192822',maxLuminance:.075,
  extinction:.06,height:3.2,tile:[192,32,192],resolution:64,weights:[.72,.22,.06],
  windSpeed:.06,windAzimuth:70,warp:[1.5,.2,1.5],timeScales:[30,120],
  levels:[{name:'normal',steps:48,scale:.5,budget:180000,fps:24},{name:'low',steps:32,scale:.36,budget:100000,fps:18},{name:'minimum',steps:24,scale:.25,budget:60000,fps:12}]
});
const rad=v=>v*Math.PI/180, mix=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
const wrap=(x,n)=>(x%n+n)%n;
const normalize=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
export const MOON=[Math.sin(rad(FOG.moonAzimuth))*Math.cos(rad(FOG.moonElevation)),Math.sin(rad(FOG.moonElevation)),Math.cos(rad(FOG.moonAzimuth))*Math.cos(rad(FOG.moonElevation))];
export const WIND=[Math.sin(rad(FOG.windAzimuth))*FOG.windSpeed,0,Math.cos(rad(FOG.windAzimuth))*FOG.windSpeed];
export function linear(hex){return hex.slice(1).match(/../g).map(x=>{const s=parseInt(x,16)/255;return s<=.04045?s/12.92:((s+.055)/1.055)**2.4})}
export const srgb=v=>v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;
export const luminance=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
function hash(x,y,z,seed){
  let h=Math.imul(x+1,0x9e3779b1)^Math.imul(y+1,0x85ebca77)^Math.imul(z+1,0xc2b2ae3d)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);return ((h^(h>>>16))>>>0)/4294967295;
}
// A periodic 12^3 lattice sampled into one 64^3 R8 volume; octaves use this same field.
export function createNoiseVolume(seed){
  const n=FOG.resolution,l=12,data=new Uint8Array(n**3);
  const lattice=Float32Array.from({length:l**3},(_,i)=>hash(i%l,Math.floor(i/l)%l,Math.floor(i/l/l),seed));
  const at=(x,y,z)=>lattice[wrap(x,l)+l*(wrap(y,l)+l*wrap(z,l))];
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=(x+.5)*l/n,b=(y+.5)*l/n,c=(z+.5)*l/n,i=Math.floor(a),j=Math.floor(b),k=Math.floor(c);
    const u=smooth(a-i),v=smooth(b-j),w=smooth(c-k);
    const plane=d=>mix(mix(at(i,j,d),at(i+1,j,d),u),mix(at(i,j+1,d),at(i+1,j+1,d),u),v);
    data[x+n*(y+n*z)]=Math.round(255*mix(plane(k),plane(k+1),w));
  }
  return data;
}
export function sampleVolume(data,x,y,z){
  const n=FOG.resolution,a=x*n-.5,b=y*n-.5,c=z*n-.5,i=Math.floor(a),j=Math.floor(b),k=Math.floor(c);
  const u=a-i,v=b-j,w=c-k,at=(p,q,r)=>data[wrap(p,n)+n*(wrap(q,n)+n*wrap(r,n))]/255;
  const plane=r=>mix(mix(at(i,j,r),at(i+1,j,r),u),mix(at(i,j+1,r),at(i+1,j+1,r),u),v);
  return mix(plane(k),plane(k+1),w);
}
export function cameraRay(u,v,aspect){const s=Math.tan(rad(FOG.fov/2));return normalize([u*aspect*s,v*s,1])}
export const rayDistance=d=>d[1]<0?Math.min(FOG.far,-FOG.eye/d[1]):FOG.far;
export const phaseHG=(mu,g=FOG.g)=>(1-g*g)/(4*Math.PI*(1+g*g-2*g*mu)**1.5);
export function densityAt(data,p,t,{wind=1,warp=1}={}){
  const [x,y,z]=p, a=t/FOG.timeScales[0],b=t/FOG.timeScales[1];
  const wx=warp*FOG.warp[0]*(2*sampleVolume(data,x/192+a*.1,y/32,z/192+b*.13)-1);
  const wy=warp*FOG.warp[1]*(2*sampleVolume(data,x/192+.37,y/32+a*.07,z/192+b*.11)-1);
  const wz=warp*FOG.warp[2]*(2*sampleVolume(data,x/192+b*.09,y/32+.63,z/192+a*.08)-1);
  const q=[(x-WIND[0]*t*wind+wx)/192,(y+wy)/32,(z-WIND[2]*t*wind+wz)/192];
  let noise=0;for(let i=0;i<3;i++){const f=2**i;noise+=FOG.weights[i]*sampleVolume(data,q[0]*f,q[1]*f,q[2]*f)}
  return FOG.extinction*Math.exp((FOG.eye-Math.max(y,0))/FOG.height)*mix(.18,1.82,smooth(smooth(noise)));
}
const tint=linear(FOG.tint),sky=linear(FOG.sky),ground=linear(FOG.ground);
export function integrateRay(data,d,t,steps=24,options={}){
  const {density=1,ambient=FOG.ambient,direct=FOG.direct,g=FOG.g,boundary=1}=options;
  const distance=rayDistance(d),step=distance/steps,phase=phaseHG(d.reduce((s,x,i)=>s+x*MOON[i],0),g);
  let T=1,C=[0,0,0];for(let i=0;i<steps;i++){
    const r=(i+.5)*step,p=[d[0]*r,FOG.eye+d[1]*r,d[2]*r],sigma=density*densityAt(data,p,t,options);
    const a=Math.exp(-sigma*step),S=FOG.albedo*(ambient+direct*Math.exp(-sigma*FOG.height/MOON[1])*phase);
    for(let j=0;j<3;j++)C[j]+=T*S*tint[j]*(1-a);
    T*=a;if(T<.01)break;
  }
  const blend=smooth(Math.min(1,Math.max(0,(d[1]+.035)/.07)));
  C=C.map((v,j)=>v+T*boundary*mix(ground[j],sky[j],blend));
  const Y=luminance(C);return Y>FOG.maxLuminance?C.map(v=>v*FOG.maxLuminance/Y):C;
}
export function renderSize(w,h,level,max=640){
  const scale=Math.min(level.scale,max/Math.max(w,h),Math.sqrt(level.budget/(w*h)));
  return [Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale))];
}
