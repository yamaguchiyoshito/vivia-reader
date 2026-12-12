// Effortless Wandering: a persistent main loop and optional rejoining paths.
import {WALK_SPEC as S} from './wandering-tokens.js?v=vds0130-flow1';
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
 const rng=seededRandom(seed),N=S.mainNodeCount,nodes=new Map(),edges=new Map(),mainEdges=[],detours=[],defaultNext=new Map(),entryOptions=new Map();
 const phase=rng()*TAU,phase2=rng()*TAU;
 // A slightly irregular loop, sampled densely enough for continuous, gentle curves.
 // No intersections except the intentional divergence and rejoining of side paths.
 function ring(i,offset=0){
  const a=i/N*TAU,r=.7*Math.sin(2*a+phase)+.45*Math.sin(3*a+phase2);
  return {x:(S.loopRadii[0]+r+offset)*Math.cos(a),z:(S.loopRadii[1]+r+offset)*Math.sin(a)};
 }
 function makeNode(id,p){const n={id,x:p.x,z:p.z,links:[]};nodes.set(id,n);return n}
 function add(a,b,mid,kind){
  const id=key(a.id,b.id),widthRange=kind==='main'?S.pathWidth:S.detourWidth;
  const e={id,a,b,kind,control:{x:2*mid.x-(a.x+b.x)/2,z:2*mid.z-(a.z+b.z)/2},length:0,width:mix(...widthRange,rng()),articles:[]};
  let prev=a;for(let j=1;j<=16;j++){const p=edgePoint(e,j/16);e.length+=distance(prev,p);prev=p}
  edges.set(id,e);a.links.push(id);b.links.push(id);return e;
 }
 for(let i=0;i<N;i++)makeNode('m'+i,ring(i));
 for(let i=0;i<N;i++){
  const a=nodes.get('m'+i),b=nodes.get('m'+((i+1)%N)),e=add(a,b,ring(i+.5),'main');
  mainEdges.push(e.id);defaultNext.set(a.id,e.id);
 }
 for(let i=S.firstJunctionNode;i<N;i+=S.junctionEveryNodes){
  const span=S.detourSpanNodes,entry=nodes.get('m'+i),exit=nodes.get('m'+((i+span)%N)),offset=(rng()<.5?-1:1)*mix(...S.detourOffset,rng());
  const sidePoint=j=>ring(i+j,offset*Math.pow(Math.sin(Math.PI*j/span),2));
  const path=[entry];for(let j=1;j<span;j++)path.push(makeNode('d'+i+':'+j,sidePoint(j)));path.push(exit);
  const ids=[];
  for(let j=0;j<span;j++){const e=add(path[j],path[j+1],sidePoint(j+.5),'detour');ids.push(e.id);if(j>0)defaultNext.set(path[j].id,e.id)}
  entryOptions.set(entry.id,ids[0]);detours.push({entry:entry.id,exit:exit.id,edges:ids,mainIndex:i});
 }
 const topicPages=new Map();for(const a of world.pages)for(const tag of a.tags??[]){if(!topicPages.has(tag))topicPages.set(tag,[]);topicPages.get(tag).push(a)}
 const tags=shuffled([...topicPages.keys()].filter(t=>topicPages.get(t).length>=3),rng);
 const regions=Array.from({length:S.regionCount},(_,i)=>({...ring(i*N/S.regionCount),tag:tags[i%Math.max(1,tags.length)]??null,kind:S.landmarkKinds[i%S.landmarkKinds.length]}));
 function context(p){return regions.map(r=>({r,d:distance(r,p)})).sort((a,b)=>a.d-b.d)}
 const landmarks=[],articles=[],used=new Set(),roadSamples=[];
 for(const e of edges.values())for(let i=0;i<=12;i++)roadSamples.push(edgePoint(e,i/12));
 for(const n of nodes.values()){
  const r=context(n)[0].r;n.terrain=r.kind;const count=r.kind==='tree'?3:r.kind==='meadow'?1:2;
  for(let i=0;i<count;i++){
   const kind=i===0?r.kind:(r.kind==='tree'?'tree':'grass'),scale=.65+rng()*.7,variant=rng();
   // Keep fixed scenery off paths, including the rejoining side paths.
   for(let attempt=0;attempt<9;attempt++){
    const phi=rng()*TAU,off=1.7+rng()*2.0,p={x:n.x+Math.sin(phi)*off,z:n.z+Math.cos(phi)*off};
    if(roadSamples.some(q=>distance(p,q)<(kind==='water'?1.35:kind==='tree'?1.0:.75)))continue;
    landmarks.push({id:n.id+':'+i,kind,...p,scale,variant});break;
   }
  }
 }
 function place(edge,t){
  if(!world.pages.length)return;
  const pos=onEdge(edge,t,(rng()<.5?-1:1)*(.60+rng()*.60)),ranks=context(pos);
  const near=ranks[1]&&ranks[1].d-ranks[0].d<S.nodeSpacing*1.5;
  const region=near&&rng()<.35?ranks[1].r:ranks[0].r;
  let pool=world.pages.filter(a=>!used.has(a.id));if(!pool.length)pool=world.pages;
  const local=region.tag?pool.filter(a=>a.tags?.includes(region.tag)):[],useLocal=rng()>=S.globalSelectionProbability&&local.length>0;
  const a=choose(useLocal?local:pool,rng);if(!a)return;used.add(a.id);
  const item={key:edge.id+':'+edge.articles.length,id:a.id,edgeId:edge.id,x:pos.x,z:pos.z,source:useLocal?'topic':'global',topic:useLocal?region.tag:null};
  edge.articles.push(item);articles.push(item);
 }
 const first=edges.get(mainEdges[0]);place(first,.43);
 for(const edge of edges.values()){
  if(edge===first||rng()<S.quietEdgeFraction)continue;
  const count=rng()<.34?S.articleCountPerEdge[1]:S.articleCountPerEdge[0];
  for(let i=0;i<count;i++)place(edge,count===1?.32+rng()*.36:i===0?.22+rng()*.14:.64+rng()*.14);
 }
 return {seed,nodes,edges,regions,landmarks,articles,start:'m0',front:'m1',mainEdges,detours,defaultNext,entryOptions};
}
export function createWalk(world,seed){
 const space=buildWalkingWorld(world,seed);
 let at=space.start,leg=null,history=[],gaze=0,pending=null;
 const first=space.edges.get(space.defaultNext.get(at)),initial=tangent(first,0);
 let bodyHeading=Math.atan2(initial.x,initial.z);
 let visual={x:first.a.x,z:first.a.z,heading:bodyHeading,yaw:bodyHeading},from={...visual},target={...visual},started=0;
 function getPose(){
  if(!leg){const p=space.nodes.get(at);return{x:p.x,z:p.z,heading:bodyHeading,yaw:bodyHeading+gaze}}
  const e=space.edges.get(leg.edgeId),t=clamp(leg.progress/e.length,0,1),p=edgePoint(e,t),d=tangent(e,t),h=Math.atan2(d.x,d.z);
  return {...p,heading:h,yaw:h+gaze};
 }
 function advance(now){
  const k=clamp((now-started)/S.settleMaxMs,0,1),ease=1-Math.pow(1-k,3);
  visual=k===1?{...target}:{x:mix(from.x,target.x,ease),z:mix(from.z,target.z,ease),heading:from.heading+angleDiff(target.heading,from.heading)*ease,yaw:from.yaw+angleDiff(target.yaw,from.yaw)*ease};
  return visual;
 }
 function animate(now,instant){from={...visual};target=getPose();started=now;if(instant){visual={...target};from={...target}}}
 function offer(){
  let entry=at,remaining=0;
  if(leg){const e=space.edges.get(leg.edgeId);if(e.kind!=='main')return null;entry=leg.to;remaining=e.length-leg.progress}
  const edgeId=space.entryOptions.get(entry);if(!edgeId||remaining>S.detourOfferDistance+1e-8)return null;
  const e=space.edges.get(edgeId);return {edgeId,entryId:entry,distance:remaining,anchor:edgePoint(e,.44),selected:pending===edgeId};
 }
 function choices(){const o=offer();return o?[o]:[]}
 function choosePath(edgeId){const o=offer();if(!o||o.edgeId!==edgeId)return false;pending=pending===edgeId?null:edgeId;return true}
 function begin(){
  const side=space.entryOptions.get(at),id=side&&pending===side?side:space.defaultNext.get(at);
  if(!id)return false;const e=space.edges.get(id);
  leg={edgeId:id,from:at,to:e.b.id,progress:0,headingBefore:bodyHeading};pending=null;return true;
 }
 function move(delta,now,instant=false){
  if(!Number.isFinite(delta)||!delta)return false;advance(now);
  let remaining=Math.abs(delta),moved=0;
  // Every input unit is used, including the remainder crossing a node or a fork.
  if(delta>0){
   while(remaining>1e-9){
    if(!leg&&!begin())break;
    const e=space.edges.get(leg.edgeId),amount=Math.min(remaining,e.length-leg.progress);
    leg.progress+=amount;remaining-=amount;moved+=amount;
    if(e.length-leg.progress<1e-9){leg.progress=e.length;bodyHeading=getPose().heading;at=leg.to;history.push({...leg});leg=null}
   }
  }else{
   pending=null;
   while(remaining>1e-9){
    if(!leg){if(!history.length)break;leg=history.pop()}
    const amount=Math.min(remaining,leg.progress);leg.progress-=amount;remaining-=amount;moved+=amount;
    if(leg.progress<1e-9){at=leg.from;bodyHeading=leg.headingBefore;leg=null}
   }
  }
  if(moved>0)animate(now,instant);return moved>0;
 }
 function look(delta,now,instant=false){advance(now);gaze=clamp(gaze+rad(delta),-rad(S.lookMaxDeg),rad(S.lookMaxDeg));animate(now,instant);return gaze}
 function stop(){visual={...target};from={...target}}
 function nearArticles(radius=S.articleNoticeDistance){const p=getPose();return space.articles.filter(a=>distance(a,p)<=radius).sort((a,b)=>distance(a,p)-distance(b,p))}
 return {space,seed,advance,move,choosePath,offer,look,stop,choices,nearArticles,get camera(){return visual},get location(){const p=getPose();return{x:p.x,z:p.z,at:leg?null:at,edgeId:leg?.edgeId??null,progress:leg?.progress??0,heading:p.heading,gaze}},get atJunction(){return !leg&&space.entryOptions.has(at)},get canBack(){return !!leg||history.length>0},get pending(){return pending}};
}
export function cameraSpace(camera,p){const dx=p.x-camera.x,dz=p.z-camera.z,c=Math.cos(camera.yaw),s=Math.sin(camera.yaw);return{x:dx*c-dz*s,z:dx*s+dz*c,h:p.h??0}}
export function projectCamera(W,H,p){const f=Math.min(W/2/Math.tan(rad(S.fieldOfViewDeg)/2),H*.9);return{x:W/2+f*p.x/p.z,y:H*.30+f*(1.55-p.h)/p.z,scale:f/p.z,depth:p.z}}
export function projectPoint(W,H,camera,p){const q=cameraSpace(camera,p);if(q.z<S.nearPlane||q.z>S.visibleDepth)return null;return projectCamera(W,H,q)}
export function clipNear(points){
 const out=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],ia=a.z>=S.nearPlane,ib=b.z>=S.nearPlane;if(ia)out.push(a);if(ia!==ib){const t=(S.nearPlane-a.z)/(b.z-a.z);out.push({x:mix(a.x,b.x,t),z:S.nearPlane,h:mix(a.h,b.h,t)})}}return out;
}
