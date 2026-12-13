import {LIMINAL_SPEC as L} from './shoreline-tokens.js?v=vds0190-dynamic1';
import {clamp,mix,smooth,between,seededRandom} from './world-encounter.js';
import {SPATIAL_SPEC as V} from './shoreline-spatial-tokens.js?v=vds0190-dynamic1';
const P=L.projection,Q=L.wave,TAU=Math.PI*2;
const HORIZON=V.horizonRatio,K=V.depthPerNormalUnit;
export const coastBase=s=>mix(P.baseNear,P.baseFar,s)+P.curveAmplitude*(.75*Math.sin(s*TAU+.7)+.25*Math.sin(s*TAU*2.1+1.2));
// Common rectified ground-plane projection. s labels a point on the shore;
// n is camera-depth displacement in scene units, NOT a screen displacement.
export const shoreDepth=s=>1/(coastBase(clamp(s,0,1))-HORIZON);
export const cameraDepth=(s,n)=>shoreDepth(s)-K*n;
export const worldX=s=>(s-.5)*shoreDepth(s);
export const perspective=(s,n=0)=>1/Math.max(.08,cameraDepth(s,n));
export function projectShore(s,n,W=1,H=1){
 const scale=perspective(s,n);return{x:W*(.5+worldX(s)*scale),y:H*(HORIZON+scale),scale}
}
export function normalAtY(s,yRatio){return(shoreDepth(s)-1/Math.max(.00001,yRatio-HORIZON))/K}
function xDerivative(s){
 if(s<=0||s>=1)return shoreDepth(s);
 const b=coastBase(s),d=P.baseFar-P.baseNear+P.curveAmplitude*(.75*TAU*Math.cos(s*TAU+.7)+.25*TAU*2.1*Math.cos(s*TAU*2.1+1.2)),z=1/(b-HORIZON);
 return z-(s-.5)*d*z*z
}
const TABLE_SIZE=1024,X_TABLE=Float64Array.from({length:TABLE_SIZE+1},(_,i)=>worldX(i/TABLE_SIZE));
export function shoreSAtX(x){
 if(x<=X_TABLE[0])return .5+x/shoreDepth(0);
 if(x>=X_TABLE[TABLE_SIZE])return .5+x/shoreDepth(1);
 let lo=0,hi=TABLE_SIZE;while(hi-lo>1){const m=(lo+hi)>>1;if(X_TABLE[m]<=x)lo=m;else hi=m}
 let s=(lo+(x-X_TABLE[lo])/(X_TABLE[hi]-X_TABLE[lo]))/TABLE_SIZE;
 s-=(worldX(s)-x)/xDerivative(s);return s
}
export function unprojectShore(x,y,W=1,H=1){
 const z=1/Math.max(.00001,y/H-HORIZON),s=shoreSAtX((x/W-.5)*z);
 return{s,n:(shoreDepth(s)-z)/K}
}
export const projectedAreaScale=(s,n)=>Math.abs(xDerivative(s)*K*perspective(s,n)**3);
export function scenePixelUnit(W,H){return Math.min(W*V.bottleLength.widthRatio,H*V.bottleLength.heightRatio)}
export function projectLength(W,H,s,n,length=1){return scenePixelUnit(W,H)*perspective(s,n)*length}
export function visibleSpan(n){return [Math.min(-.02,K*n/(2*shoreDepth(0))-.04),Math.max(1.02,1-K*n/(2*shoreDepth(1))+.04)]}
export {createWaveClock,localDelay} from './shoreline-waves.js?v=vds0190-dynamic1';
const easeDerivative=u=>u<=0||u>=1?0:6*u*(1-u);
export function runupShape(phase,peak,end){
 if(phase<=0||phase>=end)return{value:0,derivative:0};
 if(phase<=peak){const p=phase/peak;return{value:smooth(p),derivative:easeDerivative(p)/peak}}
 const p=(phase-peak)/(end-peak);return{value:1-smooth(p),derivative:-easeDerivative(p)/(end-peak)}
}
