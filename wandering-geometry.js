import {WALK_SPEC as S} from './wandering-tokens.js?v=vds0150-landscape2';
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const length3=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const angleDiff=(a,b)=>((a-b+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
export const rad=d=>d*Math.PI/180;
export function hermite(a,b,da,db,t){
 const q=t*t,r=q*t,h00=2*r-3*q+1,h10=r-2*q+t,h01=-2*r+3*q,h11=r-q;
 return{x:h00*a.x+h10*da.x+h01*b.x+h11*db.x,z:h00*a.z+h10*da.z+h01*b.z+h11*db.z};
}
export function makeArc(curve,terrain,step=.2){
 const rough=Array.from({length:33},(_,i)=>curve(i/32));
 let len=0;for(let i=1;i<rough.length;i++)len+=distance(rough[i],rough[i-1]);
 const n=Math.max(16,Math.ceil(len/step*1.25)),samples=[],arc=[0];
 for(let i=0;i<=n;i++){const p=curve(i/n);samples.push({...p,y:heightAt(terrain,p.x,p.z)});if(i)arc.push(arc[i-1]+length3(samples[i],samples[i-1]))}
 return{samples,arc,length:arc.at(-1)};
}
export function along(edge,s){
 const a=edge.arc,p=edge.samples;s=clamp(s,0,edge.length);
 let lo=0,hi=a.length-1;while(hi-lo>1){const m=(hi+lo)>>1;if(a[m]<=s)lo=m;else hi=m}
 const t=(s-a[lo])/(a[hi]-a[lo]||1),u=p[lo],v=p[hi];
 const ahead=p[Math.min(p.length-1,hi+1)],behind=p[Math.max(0,lo-1)];
 return{x:mix(u.x,v.x,t),y:mix(u.y,v.y,t),z:mix(u.z,v.z,t),heading:Math.atan2(ahead.x-behind.x,ahead.z-behind.z)};
}
export function edgePoint(edge,t){return along(edge,edge.length*clamp(t,0,1))}
export function heightAt(terrain,x,z){
 const {cell,min,n,heights}=terrain,fx=clamp((x-min)/cell,0,n-1.000001),fz=clamp((z-min)/cell,0,n-1.000001);
 const i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,k=j*n+i,a=heights[k],b=heights[k+1],c=heights[k+n],d=heights[k+n+1];
 return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
}
export function cameraSpace(camera,p){
 const dx=p.x-camera.x,dz=p.z-camera.z,c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);
 return{x:dx*c-dz*s,z:dx*s+dz*c,y:(p.y??p.h??0)-(camera.y??S.eyeHeight)};
}
export function focal(W,H){return Math.min(W/2/Math.tan(rad(S.fieldOfViewDeg)/2),H*1.2)}
export function projectCamera(W,H,p){
 const f=focal(W,H),y=p.y??((p.h??0)-S.eyeHeight);
 return{x:W/2+f*p.x/p.z,y:H*S.horizonRatio-f*y/p.z,scale:f/p.z,depth:p.z};
}
export function projectPoint(W,H,camera,p){const q=cameraSpace(camera,p);if(q.z<S.nearPlane||q.z>S.visibleDepth)return null;return projectCamera(W,H,q)}
export function unprojectAt(W,H,cam,x,y,z){
 const f=focal(W,H),dx=(x-W/2)*z/f,dy=(H*S.horizonRatio-y)*z/f,c=Math.cos(cam.yaw),s=Math.sin(cam.yaw);
 return{x:cam.x+dx*c+z*s,y:(cam.y??S.eyeHeight)+dy,z:cam.z-dx*s+z*c};
}
export function clipPlane(points,z,near=true){
 const out=[];for(let i=0;i<points.length;i++){
 const a=points[i],b=points[(i+1)%points.length],ia=near?a.z>=z:a.z<=z,ib=near?b.z>=z:b.z<=z;
 if(ia)out.push(a);if(ia!==ib){const t=(z-a.z)/(b.z-a.z),v={x:mix(a.x,b.x,t),z};if(a.y!==undefined)v.y=mix(a.y,b.y,t);if(a.h!==undefined)v.h=mix(a.h,b.h,t);out.push(v)}
 }return out;
}
export function clipNear(points){return clipPlane(points,S.nearPlane)}
