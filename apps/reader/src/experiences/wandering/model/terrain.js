import {LANDSCAPE_SPEC as L,WALK_SPEC as S} from '../design/tokens.js?v=vds0150-landscape5';
import {clamp,mix,smooth,distance,heightAt,makeArc} from './geometry.js?v=vds0150-landscape5';
import {seededRandom} from '../../../../../../world-encounter.js';
const TAU=Math.PI*2;
const key=(a,b)=>[a,b].sort().join('|');
// The broad ridges are real height-field geometry, not invisible visibility masks.
// Opposite ends of each detour lie on opposite sides of its ridge. Max slope .1165.
export function createTerrain(ridges,phase,phase2,ponds=[]){
 const cell=L.visibility.terrainSampleStep,min=-69,n=Math.ceil(138/cell)+1,heights=new Float32Array(n*n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=min+i*cell,z=min+j*cell;let y=.025*Math.sin(x*.07+phase)*Math.cos(z*.07+phase2);
  for(const r of ridges){const d=x*r.nx+z*r.nz,v=x*r.rx+z*r.rz;
   y+=Math.max(0,1.74-.1165*(Math.sqrt(d*d+.04)-.20))*smooth((v-13)/10)*smooth((65-v)/10)}
  // Depressions are well outside path/ridge sight-line corridors.
  for(const p of ponds){const d=Math.hypot(x-p.x,z-p.z)/p.radius;if(d<1.55)y-=.42*(1-smooth(d/1.55))}
  heights[j*n+i]=y;
 }
 return{cell,min,n,heights};
}
export function buildLandscapeGeometry(seed){
 const rng=seededRandom(seed),N=S.mainNodeCount,phase=rng()*TAU,phase2=rng()*TAU,nodes=new Map(),edges=new Map(),mainEdges=[],detours=[],defaultNext=new Map(),entryOptions=new Map();
 const ring=(i,offset=0)=>{const a=i/N*TAU,r=(.7*Math.sin(2*a+phase)+.45*Math.sin(3*a+phase2)+offset)/38;
 return{x:S.loopRadii[0]*(1+r)*Math.cos(a),z:S.loopRadii[1]*(1+r)*Math.sin(a)}};
 const layouts=[];
 for(let i=S.firstJunctionNode;i<N;i+=S.junctionEveryNodes){
  const span=S.detourSpanNodes,offset=(rng()<.5?-1:1)*mix(...S.detourOffset,rng()),c=ring(i+span/2),r=Math.hypot(c.x,c.z);
  layouts.push({i,span,offset,nx:-c.z/r,nz:c.x/r,rx:c.x/r,rz:c.z/r});
 }
 // A water view outside the main ring, away from the four ridge corridors.
 const ponds=[{...ring(1,9),radius:3.5},{...ring(33,9),radius:4.1}];
 const terrain=createTerrain(layouts,phase,phase2,ponds);
 for(const p of ponds)p.y=heightAt(terrain,p.x,p.z)+.20;
 function makeNode(id,p){const n={id,...p,y:heightAt(terrain,p.x,p.z),links:[]};nodes.set(id,n);return n}
 // Analytic smooth ring and sin² detours are tangent-continuous at their joins.
 // Sampling at <=0.2 units yields one shared arc table for roads and walking.
 function add(a,b,curve,kind){
  const id=key(a.id,b.id),width=kind==='main'?.91:.52,e={id,a,b,kind,width,articles:[],...makeArc(curve,terrain,L.topology.arcTableStep)};
  edges.set(id,e);a.links.push(id);b.links.push(id);return e;
 }
 for(let i=0;i<N;i++)makeNode('m'+i,ring(i));
 for(let i=0;i<N;i++){
  const a=nodes.get('m'+i),b=nodes.get('m'+((i+1)%N)),e=add(a,b,t=>ring(i+t),'main');mainEdges.push(e.id);defaultNext.set(a.id,e.id);
 }
 for(const l of layouts){
  const {i,span,offset}=l,entry=nodes.get('m'+i),exit=nodes.get('m'+((i+span)%N)),side=j=>ring(i+j,offset*Math.sin(Math.PI*j/span)**2);
  const path=[entry];for(let j=1;j<span;j++)path.push(makeNode('d'+i+':'+j,side(j)));path.push(exit);
  const ids=[];for(let j=0;j<span;j++){const e=add(path[j],path[j+1],t=>side(j+t),'detour');ids.push(e.id);if(j>0)defaultNext.set(path[j].id,e.id)}
  entryOptions.set(entry.id,ids[0]);detours.push({id:'j'+i,entry:entry.id,exit:exit.id,edges:ids,mainIndex:i,ridge:{nx:l.nx,nz:l.nz,rx:l.rx,rz:l.rz}});
 }
 const roadSamples=[];for(const e of edges.values())for(const p of e.samples)roadSamples.push({...p,width:e.width});
 // Spatial buckets for clearance/placement. Exact road strip width is respected.
 const buckets=new Map(),bucketKey=(x,z)=>Math.floor(x/4)+':'+Math.floor(z/4);
 for(const p of roadSamples){const k=bucketKey(p.x,p.z);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(p)}
 const geometry={seed,nodes,edges,mainEdges,detours,defaultNext,entryOptions,terrain,ponds,roadSamples,buckets,start:'m0',front:'m1',phase,phase2};
 return geometry;
}
export function roadDistance(world,x,z){
 let d=Infinity;const i=Math.floor(x/4),j=Math.floor(z/4);
 for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)for(const p of world.buckets.get((i+dx)+':'+(j+dz))??[])d=Math.min(d,Math.hypot(x-p.x,z-p.z)-p.width/2);
 return d;
}
export function scenicField(world,x,z){
 const a=Math.atan2(z/36,x/40),q=a<0?a+TAU:a;
 // A continuous spatial field: alternating wood, glade, stone and waterside.
 const density=clamp(.43+.28*Math.sin(q*3+.7)+.13*Math.sin(q*5+world.phase),.08,.85);
 const light=clamp(.93-density*.62+.06*Math.sin(x*.08+z*.06),.32,.95);
 return{density,light};
}
