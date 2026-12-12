// Landscape Continuity: the world, not the route diagram, is rendered.
import {WALK_SPEC as S,LANDSCAPE_SPEC as L} from './wandering-tokens.js?v=vds0150-landscape1';
import {angleDiff,clamp,mix,rad,distance,along,edgePoint,heightAt,projectPoint,projectCamera,cameraSpace,clipNear} from './wandering-geometry.js?v=vds0150-landscape1';
import {buildLandscapeGeometry} from './wandering-terrain.js?v=vds0150-landscape1';
import {validateLandscape} from './wandering-visibility.js?v=vds0150-landscape1';
import {generateScenery} from './wandering-landscape.js?v=vds0150-landscape1';
import {seededRandom,choose} from './world-encounter.js';
export {angleDiff,distance,edgePoint,projectPoint,projectCamera,cameraSpace,clipNear};
const TAU=2*Math.PI;
function shuffled(items,rng){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function buildWalkingWorld(world,seed){
 let geometry,validation,attempt=0;
 for(;attempt<L.topology.maxWorldAttempts;attempt++){
  const candidate=(seed+Math.imul(attempt,0x9E3779B9))>>>0;
  geometry=buildLandscapeGeometry(candidate);validation=validateLandscape(geometry);if(validation.ok)break;
 }
 if(!validation?.ok){geometry=buildLandscapeGeometry(42);validation=validateLandscape(geometry);if(!validation.ok)throw Error('散策の地形を生成できませんでした。遮蔽制約を確認してください。')}
 const rng=seededRandom(geometry.seed^0x515f3),topicPages=new Map(),used=new Set(),articles=[];
 for(const a of world.pages)for(const tag of a.tags??[]){if(!topicPages.has(tag))topicPages.set(tag,[]);topicPages.get(tag).push(a)}
 const tags=shuffled([...topicPages.keys()].filter(t=>topicPages.get(t).length>=3),rng);
 const regions=Array.from({length:S.regionCount},(_,i)=>{const n=geometry.nodes.get('m'+Math.floor(i*S.mainNodeCount/S.regionCount));return{x:n.x,z:n.z,tag:tags[i%Math.max(1,tags.length)]??null}});
 function place(edge,t){
  if(!world.pages.length)return;
  const p=edgePoint(edge,t),off=(rng()<.5?-1:1)*(.65+rng()*.55),x=p.x+Math.cos(p.heading)*off,z=p.z-Math.sin(p.heading)*off,pos={x,z,y:heightAt(geometry.terrain,x,z)};
  const ranks=regions.map(r=>({r,d:distance(r,pos)})).sort((a,b)=>a.d-b.d),near=ranks[1]&&ranks[1].d-ranks[0].d<L.scenery.regionBlendDistance,region=near&&rng()<.35?ranks[1].r:ranks[0].r;
  let pool=world.pages.filter(a=>!used.has(a.id));if(!pool.length)pool=world.pages;
  const local=region.tag?pool.filter(a=>a.tags?.includes(region.tag)):[],useLocal=rng()>=S.globalSelectionProbability&&local.length>0;
  const a=choose(useLocal?local:pool,rng);if(!a)return;used.add(a.id);
  const item={key:edge.id+':'+edge.articles.length,id:a.id,articleId:a.id,edgeId:edge.id,...pos,source:useLocal?'topic':'global',topic:useLocal?region.tag:null};
  edge.articles.push(item);articles.push(item);
 }
 const first=geometry.edges.get(geometry.mainEdges[0]);place(first,.43);
 for(const edge of geometry.edges.values()){
  if(edge===first||rng()<S.quietEdgeFraction)continue;const count=rng()<.34?S.articleCountPerEdge[1]:S.articleCountPerEdge[0];
  for(let i=0;i<count;i++)place(edge,count===1?.32+rng()*.36:i===0?.22+rng()*.14:.64+rng()*.14)
 }
 return{...geometry,...generateScenery(geometry),requestedSeed:seed,validation,attempt,regions,articles};
}
export function createWalk(world,seed){
 const space=buildWalkingWorld(world,seed);
 let at=space.start,leg=null,history=[],gaze=0,pending=null;
 const first=space.edges.get(space.defaultNext.get(at)),initial=along(first,0);
 let bodyHeading=initial.heading;
 const eye=p=>({x:p.x,y:heightAt(space.terrain,p.x,p.z)+S.eyeHeight,z:p.z,heading:p.heading,yaw:p.heading+gaze});
 let visual=eye(initial),target={...visual},started=0,motion=[],motionDistance=0,fromGaze=0,toGaze=0;
 function getPose(){if(!leg){const p=space.nodes.get(at);return eye({...p,heading:bodyHeading})}return eye(along(space.edges.get(leg.edgeId),leg.progress))}
 function currentGaze(now){const k=clamp((now-started)/S.settleMaxMs,0,1);return mix(fromGaze,toGaze,1-(1-k)**3)}
 function pathAt(s){
  for(const part of motion){const len=Math.abs(part.to-part.from);if(s<=len+1e-9)return along(space.edges.get(part.edgeId),mix(part.from,part.to,clamp(s/(len||1),0,1)));s-=len}
  return null
 }
 function advance(now){
  const k=clamp((now-started)/S.settleMaxMs,0,1),ease=1-(1-k)**3;
  if(k>=1){visual={...target};return visual}
  const p=motionDistance?pathAt(motionDistance*ease):target;
  if(p){const h=p.heading;visual={x:p.x,y:heightAt(space.terrain,p.x,p.z)+S.eyeHeight,z:p.z,heading:h,yaw:h+currentGaze(now)}}
  return visual
 }
 function remainder(now){
  const k=clamp((now-started)/S.settleMaxMs,0,1),ease=1-(1-k)**3;let skip=motionDistance*ease;const left=[];
  for(const part of motion){const len=Math.abs(part.to-part.from);if(skip>=len-1e-9){skip-=len;continue}left.push({...part,from:mix(part.from,part.to,clamp(skip/(len||1),0,1))});skip=0}
  return left
 }
 function animate(now,instant,parts,oldGaze){
  target=getPose();started=now;motion=parts;motionDistance=motion.reduce((s,p)=>s+Math.abs(p.to-p.from),0);fromGaze=oldGaze;toGaze=gaze;
  if(instant){visual={...target};motion=[];motionDistance=0;fromGaze=gaze;started=now-S.settleMaxMs}
 }
 function offer(){
  let entry=at,remaining=0;if(leg){const e=space.edges.get(leg.edgeId);if(e.kind!=='main')return null;entry=leg.to;remaining=e.length-leg.progress;
   // Offer the upcoming fork across a short edge too.
   let i=0;while(!space.entryOptions.has(entry)&&remaining<S.detourOfferDistance&&i++<3){const next=space.edges.get(space.defaultNext.get(entry));if(!next)break;remaining+=next.length;entry=next.b.id}}
  const edgeId=space.entryOptions.get(entry);if(!edgeId||remaining>S.detourOfferDistance+1e-8)return null;
  const e=space.edges.get(edgeId),p=along(e,Math.min(e.length,2.2));return{edgeId,entryId:entry,distance:remaining,anchor:{...p,y:p.y+.025},selected:pending===edgeId}
 }
 function choices(){const o=offer();return o?[o]:[]}
 function choosePath(edgeId){const o=offer();if(!o||o.edgeId!==edgeId)return false;pending=pending===edgeId?null:edgeId;return true}
 function begin(){
  const side=space.entryOptions.get(at),id=side&&pending===side?side:space.defaultNext.get(at);if(!id)return false;
  const e=space.edges.get(id);leg={edgeId:id,from:at,to:e.b.id,progress:0,headingBefore:bodyHeading};if(side)pending=null;return true
 }
 function move(delta,now,instant=false){
  if(!Number.isFinite(delta)||!delta)return false;advance(now);const oldGaze=currentGaze(now),parts=remainder(now);
  let remaining=Math.abs(delta),moved=0;
  if(delta>0){
   while(remaining>1e-9){if(!leg&&!begin())break;const e=space.edges.get(leg.edgeId),amount=Math.min(remaining,e.length-leg.progress),from=leg.progress;
    leg.progress+=amount;remaining-=amount;moved+=amount;if(amount)parts.push({edgeId:e.id,from,to:leg.progress});
    if(e.length-leg.progress<1e-9){leg.progress=e.length;bodyHeading=along(e,e.length).heading;at=leg.to;history.push({...leg});leg=null}}
  }else{
   pending=null;while(remaining>1e-9){if(!leg){if(!history.length)break;leg=history.pop()}const from=leg.progress,amount=Math.min(remaining,leg.progress);
    leg.progress-=amount;remaining-=amount;moved+=amount;if(amount)parts.push({edgeId:leg.edgeId,from,to:leg.progress});
    if(leg.progress<1e-9){at=leg.from;bodyHeading=leg.headingBefore;leg=null}}
  }
  if(moved>0)animate(now,instant,parts,oldGaze);return moved>0
 }
 function look(delta,now,instant=false){advance(now);const oldGaze=currentGaze(now),parts=remainder(now);gaze=clamp(gaze+rad(delta),-rad(S.lookMaxDeg),rad(S.lookMaxDeg));animate(now,instant,parts,oldGaze);return gaze}
 function stop(){visual={...target};motion=[];motionDistance=0;fromGaze=gaze;toGaze=gaze;started=-1e12}
 function nearArticles(radius=S.articleNoticeDistance){const p=getPose();return space.articles.filter(a=>distance(a,p)<=radius).sort((a,b)=>distance(a,p)-distance(b,p))}
 return{space,seed,advance,move,choosePath,offer,look,stop,choices,nearArticles,get camera(){return visual},get location(){const p=getPose();return{x:p.x,z:p.z,at:leg?null:at,edgeId:leg?.edgeId??null,progress:leg?.progress??0,heading:p.heading,gaze}},get atJunction(){return !leg&&space.entryOptions.has(at)},get canBack(){return !!leg||history.length>0},get pending(){return pending}};
}
