// Situated Wandering: topology, scenery and article positions are fixed BEFORE movement.
import {WALK_SPEC as S} from './wandering-tokens.js?v=vds0110-walk-recovery1';
import {clamp,mix,seededRandom,choose} from './world-encounter.js';
const TAU=2*Math.PI,rad=d=>d*Math.PI/180;
export const angleDiff=(a,b)=>((a-b+Math.PI)%TAU+TAU)%TAU-Math.PI;
const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const key=(a,b)=>[a,b].sort().join('|');
function shuffled(items,rng){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function edgePoint(edge,t){
 const u=1-t;
 return {x:u*u*edge.a.x+2*u*t*edge.control.x+t*t*edge.b.x,z:u*u*edge.a.z+2*u*t*edge.control.z+t*t*edge.b.z};
}
function tangent(edge,t){return {x:2*((1-t)*(edge.control.x-edge.a.x)+t*(edge.b.x-edge.control.x)),z:2*((1-t)*(edge.control.z-edge.a.z)+t*(edge.b.z-edge.control.z))}}
function onEdge(edge,t,side=0){
 const p=edgePoint(edge,t),d=tangent(edge,t),len=Math.hypot(d.x,d.z)||1;
 return {x:p.x+d.z/len*side,z:p.z-d.x/len*side};
}
export function buildWalkingWorld(world,seed){
 const rng=seededRandom(seed),N=S.gridSize,h=(N-1)/2,spacing=S.nodeSpacing,nodes=new Map(),potential=[];
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){
  const id=x+':'+z;nodes.set(id,{id,x:(x-h)*spacing+(rng()-.5)*1.35,z:(z-h)*spacing+(rng()-.5)*1.35,links:[]});
  if(x>0)potential.push([id,(x-1)+':'+z]);if(z>0)potential.push([id,x+':'+(z-1)]);
 }
 const start=h+':'+h,front=h+':'+(h+1);
 // Spanning tree plus extra paths makes branching/loops without isolating any place.
 const parent=new Map([...nodes.keys()].map(id=>[id,id]));
 const find=id=>{while(parent.get(id)!==id){parent.set(id,parent.get(parent.get(id)));id=parent.get(id)}return id};
 const edges=new Map();
 function add(aId,bId){
  const id=key(aId,bId);if(edges.has(id))return;
  const a=nodes.get(aId),b=nodes.get(bId),dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),curve=(rng()-.5)*1.4;
  const e={id,a,b,control:{x:(a.x+b.x)/2+dz/d*curve,z:(a.z+b.z)/2-dx/d*curve},length:d,width:mix(...S.pathWidth,rng()),articles:[]};
  e.length=0;let prev=a;for(let j=1;j<=12;j++){const p=edgePoint(e,j/12);e.length+=distance(prev,p);prev=p}
  edges.set(id,e);a.links.push(id);b.links.push(id);parent.set(find(aId),find(bId));
 }
 // The entrance has a real choice of three directions and a readable nearby article.
 for(const id of [front,(h-1)+':'+h,(h+1)+':'+h])add(start,id);
 for(const [a,b] of shuffled(potential,rng))if(find(a)!==find(b))add(a,b);
 for(const [a,b] of potential)if(rng()<S.extraEdgeProbability)add(a,b);
 if(edges.size===nodes.size-1){const spare=potential.find(([a,b])=>!edges.has(key(a,b)));if(spare)add(...spare)}
 const topicPages=new Map();
 for(const a of world.pages)for(const tag of a.tags??[]){if(!topicPages.has(tag))topicPages.set(tag,[]);topicPages.get(tag).push(a)}
 const tags=shuffled([...topicPages.keys()].filter(t=>topicPages.get(t).length>=3),rng);
 const ext=h*spacing,locations=[[-.65,-.65],[.62,-.68],[-.65,.58],[.66,.62],[0,0],[.03,.9]];
 const regions=locations.slice(0,S.regionCount).map(([x,z],i)=>({x:x*ext,z:z*ext,tag:tags[i%Math.max(1,tags.length)]??null,kind:S.landmarkKinds[i%S.landmarkKinds.length]}));
 function context(p){const ranked=regions.map(r=>({r,d:distance(r,p)})).sort((a,b)=>a.d-b.d);return ranked}
 const landmarks=[],articles=[],used=new Set();
 // Spatially coherent terrain: nearby nodes share a kind, individual silhouettes remain distinct.
 for(const n of nodes.values()){
  const rank=context(n),r=rank[0].r;n.terrain=r.kind;
  const count=r.kind==='tree'?3:r.kind==='meadow'?1:2;
  for(let i=0;i<count;i++){
   const phi=rng()*TAU,off=1.4+rng()*1.0;
   landmarks.push({id:n.id+':'+i,kind:i===0?r.kind:(r.kind==='tree'?'tree':'grass'),x:n.x+Math.sin(phi)*off,z:n.z+Math.cos(phi)*off,scale:.65+rng()*.7,variant:rng()});
  }
 }
 function place(edge,t,force=false){
  if(!world.pages.length)return;
  const pos=onEdge(edge,t,(rng()<.5?-1:1)*(.60+rng()*.60)),ranks=context(pos);
  // Near a regional boundary either neighboring topic may contribute; globally sampled notes remain possible.
  const near=ranks[1]&&ranks[1].d-ranks[0].d<spacing*1.5;
  const region=near&&rng()<.35?ranks[1].r:ranks[0].r;
  let pool=world.pages.filter(a=>!used.has(a.id));if(!pool.length)pool=world.pages;
  const local=region.tag?pool.filter(a=>a.tags?.includes(region.tag)):[],useLocal=rng()>=S.globalSelectionProbability&&local.length>0;
  const a=choose(useLocal?local:pool,rng);if(!a)return;used.add(a.id);
  const item={key:edge.id+':'+edge.articles.length,id:a.id,edgeId:edge.id,x:pos.x,z:pos.z,source:useLocal?'topic':'global',topic:useLocal?region.tag:null};
  edge.articles.push(item);articles.push(item);
 }
 const first=edges.get(key(start,front));
 place(first,first.a.id===start?.43:.57,true);
 for(const edge of edges.values()){
  if(edge===first||rng()<S.quietEdgeFraction)continue;
  const count=rng()<.34?S.articleCountPerEdge[1]:S.articleCountPerEdge[0];
  for(let i=0;i<count;i++)place(edge,count===1?.32+rng()*.36:i===0?.22+rng()*.14:.64+rng()*.14);
 }
 return {seed,nodes,edges,regions,landmarks,articles,start,front};
}
export function createWalk(world,seed){
 const space=buildWalkingWorld(world,seed);
 let at=space.start,leg=null,history=[],gaze=0;
 let bodyHeading=heading(space.nodes.get(at),space.nodes.get(space.front));
 const initialHeading=bodyHeading;
 let visual={x:space.nodes.get(at).x,z:space.nodes.get(at).z,heading:bodyHeading,yaw:bodyHeading},from={...visual},target={...visual},started=0;
 function getPose(){
  if(!leg){const p=space.nodes.get(at);return{x:p.x,z:p.z,heading:bodyHeading,yaw:bodyHeading+gaze}}
  const e=space.edges.get(leg.edgeId),forward=e.a.id===leg.from,t=forward?leg.progress/e.length:1-leg.progress/e.length,p=edgePoint(e,clamp(t,0,1)),d=tangent(e,t);
  const h=Math.atan2(d.x*(forward?1:-1),d.z*(forward?1:-1));
  return {...p,heading:h,yaw:h+gaze};
 }
 function advance(now){
  const k=clamp((now-started)/S.settleMaxMs,0,1),ease=1-Math.pow(1-k,3);
  visual={x:mix(from.x,target.x,ease),z:mix(from.z,target.z,ease),heading:from.heading+angleDiff(target.heading,from.heading)*ease,yaw:from.yaw+angleDiff(target.yaw,from.yaw)*ease};
  return visual;
 }
 function animate(now,instant){from={...visual};target=getPose();started=now;if(instant){visual={...target};from={...target}}}
 function choices(){
  if(leg)return [];
  const a=space.nodes.get(at);
  return a.links.map(edgeId=>{const e=space.edges.get(edgeId),to=e.a.id===at?e.b.id:e.a.id,dir=angleDiff(heading(a,space.nodes.get(to)),bodyHeading);return {edgeId,to,dir,back:history.at(-1)?.from===to}}).sort((a,b)=>a.dir-b.dir);
 }
 function begin(edgeId){const e=space.edges.get(edgeId);if(!e||!e.a.links.includes(edgeId)||!(e.a.id===at||e.b.id===at))return false;
  leg={edgeId,from:at,to:e.a.id===at?e.b.id:e.a.id,progress:0,headingBefore:bodyHeading};return true;
 }
 function step(delta){
  if(!leg)return false;const e=space.edges.get(leg.edgeId);
  leg.progress=clamp(leg.progress+delta,0,e.length);
  if(leg.progress>=e.length){bodyHeading=getPose().heading;at=leg.to;history.push({...leg});leg=null}
  else if(leg.progress<=0&&delta<0){at=leg.from;bodyHeading=leg.headingBefore;leg=null}
  return true;
 }
 function move(delta,now,instant=false,explicit=false){
  if(!delta)return false;advance(now);
  if(delta>0&&!leg){
   const options=choices(),forward=options.filter(c=>!c.back),pool=forward.length?forward:options;
   if(!pool.length||(!explicit&&history.length>0&&pool.length>1))return false;
   const best=[...pool].sort((a,b)=>Math.abs(a.dir)-Math.abs(b.dir))[0];if(!begin(best.edgeId))return false;
  }else if(delta<0&&!leg){
   if(!history.length)return false;leg=history.pop();
  }
  if(!step(clamp(delta,-S.nodeSpacing,S.nodeSpacing)))return false;
  animate(now,instant);return true;
 }
 function choosePath(edgeId,now,instant=false){
  if(leg)return false;advance(now);if(!begin(edgeId))return false;step(S.moveStep);animate(now,instant);return true;
 }
 function look(delta,now,instant=false){advance(now);gaze=clamp(gaze+rad(delta),-rad(S.lookMaxDeg),rad(S.lookMaxDeg));animate(now,instant);return gaze}
 function stop(){visual={...target};from={...target}}
 function nearArticles(radius=S.articleNoticeDistance){const p=getPose();return space.articles.filter(a=>distance(a,p)<=radius).sort((a,b)=>distance(a,p)-distance(b,p))}
 return {space,seed,advance,move,choosePath,look,stop,choices,nearArticles,get camera(){return visual},get location(){const p=getPose();return{x:p.x,z:p.z,at:leg?null:at,edgeId:leg?.edgeId??null,progress:leg?.progress??0,heading:p.heading,gaze}},get atJunction(){return !leg},get canBack(){return !!leg||history.length>0}};
}
export function cameraSpace(camera,p){const dx=p.x-camera.x,dz=p.z-camera.z,c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);return{x:dx*c-dz*s,z:dx*s+dz*c,h:p.h??0}}
export function projectCamera(W,H,p){const f=Math.min(W/2/Math.tan(rad(S.fieldOfViewDeg)/2),H*.9);return{x:W/2+f*p.x/p.z,y:H*.30+f*(1.55-p.h)/p.z,scale:f/p.z,depth:p.z}}
export function projectPoint(W,H,camera,p){const q=cameraSpace(camera,p);if(q.z<S.nearPlane||q.z>S.visibleDepth)return null;return projectCamera(W,H,q)}
export function clipNear(points){
 const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],ia=a.z>=S.nearPlane,ib=b.z>=S.nearPlane;if(ia)out.push(a);if(ia!==ib){const t=(S.nearPlane-a.z)/(b.z-a.z);out.push({x:mix(a.x,b.x,t),z:S.nearPlane,h:mix(a.h,b.h,t)})}}return out;
}
