import {WALK_SPEC as S,LANDSCAPE_SPEC as L} from './design/tokens.js?v=vds0150-landscape5';
import {createWalk,distance} from './model/walk.js?v=vds0150-landscape5';
import {articleProjection} from './model/visibility.js?v=vds0150-landscape5';
import {makeLandscapeRenderer} from './rendering/renderer.js?v=vds0150-landscape5-r04e2b-diurnal1';
import {clamp,projectPoint} from './model/geometry.js?v=vds0150-landscape5';
import {makeSurface,node,control,drawSky,updateWord} from '../../runtime/world/surface.js?v=vds090-full1-r04e2a-diurnal1';
const DEG=180/Math.PI;
export function mount(panel,world,signal,lifecycle){
 const ui=makeSurface(panel,'wandering',world,signal,lifecycle);
 ui.stage.setAttribute('aria-label','散策：上下で歩く、左右で見回す。近くの小径は任意で選択できます');
 let walk=createWalk(world,Math.floor(Math.random()*0xffffffff)),buttons=new Map(),pointer=null;
 const renderer=makeLandscapeRenderer();let lastWorld=null,lastKey='',frameCount=0,lastPose='',lastMotion=-Infinity;
 const travel=node('div','walk-travel');ui.bottom.classList.add('walk-bottom');ui.bottom.append(travel);
 const instant=()=>ui.reduced||!ui.active;
 // The running surface already owns a single rAF. Input mutates the model;
 // do not also rasterize synchronously in every wheel or pointer event.
 const paintWhenIdle=()=>{if(!ui.active)ui.paint()};
 function stageFocus(){if(document.activeElement?.classList.contains('world-word')||document.activeElement?.classList.contains('walk-detour'))ui.stage.focus({preventScroll:true})}
 function move(delta){if(ui.dialog.open)return;stageFocus();walk.move(delta,performance.now(),instant());paintWhenIdle()}
 function look(delta){if(ui.dialog.open)return;stageFocus();walk.look(delta,performance.now(),instant());paintWhenIdle()}
 function take(){const o=walk.offer();if(!o)return;walk.choosePath(o.edgeId);paintWhenIdle()}
 const back=control('後退','down',()=>move(-S.moveStep)),forward=control('前進','up',()=>move(S.moveStep));
 travel.append(back,forward);
 const options=node('details','walk-options'),summary=node('summary','world-control walk-options-trigger');
 summary.setAttribute('aria-label','補助操作');summary.title='補助操作';summary.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="19" cy="12" r="1.1" fill="currentColor"/></svg>';
 const menu=node('div','walk-options-menu');
 function closeOptions(){options.open=false;summary.focus({preventScroll:true})}
 const left=control('左を見る',null,()=>{closeOptions();look(-S.lookStepDeg)}),right=control('右を見る',null,()=>{closeOptions();look(S.lookStepDeg)});
 const reset=control('新しい散策',null,()=>{closeOptions();walk=createWalk(world,Math.floor(Math.random()*0xffffffff));for(const b of buttons.values())b.remove();buttons.clear();ui.stage.focus({preventScroll:true});paintWhenIdle()});
 const alt=control('小径へ',null,()=>{closeOptions();take()});alt.hidden=true;menu.append(left,right,reset,alt);options.append(summary,menu);
 const list=control('近くの言葉','history',()=>{options.open=false;const items=[...new Set(walk.nearArticles().map(x=>x.id))].map(id=>world.byId.get(id)).filter(Boolean);ui.list('近くの言葉',items,list,'この辺りにはまだ言葉がありません。')});
 ui.controls.append(list,options);
 // The optional affordance lives on the path itself, not in a row of choices.
 const detour=control('小径へ',null,take);detour.classList.add('walk-detour');detour.hidden=true;detour.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 19c0-6 3-9 9-12M11 7h6v6"/></svg>';ui.words.append(detour);
 options.addEventListener('toggle',paintWhenIdle,{signal});
 ui.stage.addEventListener('pointerdown',e=>{if(options.open&&!options.contains(e.target))options.open=false},{signal});
 ui.stage.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey||ui.dialog.open||options.contains(e.target))return;e.preventDefault();const mul=e.deltaMode===1?16:e.deltaMode===2?300:1;if(Math.abs(e.deltaX)>Math.abs(e.deltaY))look(clamp(e.deltaX*mul/6,-22,22));else move(clamp(e.deltaY*mul/145,-1.5,1.5))},{passive:false,signal});
 ui.stage.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Escape'&&options.open){e.preventDefault();e.stopPropagation();closeOptions();return}
  if(options.contains(e.target))return;
  if(e.key==='Enter'&&e.target===ui.stage&&walk.offer()){e.preventDefault();take();return}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();if(e.key==='ArrowUp'||e.key==='ArrowDown')move(e.key==='ArrowUp'?S.moveStep:-S.moveStep);else look(e.key==='ArrowLeft'?-S.lookStepDeg:S.lookStepDeg)}
 },{signal});
 ui.stage.addEventListener('pointerdown',e=>{if(e.target.closest('button,summary,.walk-options')||!e.isPrimary||e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,axis:null};ui.stage.setPointerCapture(e.pointerId)},{signal});
 ui.stage.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=pointer.y-e.clientY;if(!pointer.axis&&Math.max(Math.abs(dx),Math.abs(dy))>5)pointer.axis=Math.abs(dx)>Math.abs(dy)?'x':'y';if(pointer.axis==='x')look(-dx*.35);else if(pointer.axis==='y')move(-dy/80);else return;pointer.x=e.clientX;pointer.y=e.clientY},{signal});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])ui.stage.addEventListener(name,()=>{pointer=null},{signal});
 function controls(W,H,cam){
  const o=walk.offer(),anchor=o?{...o.anchor,y:o.anchor.y+.13}:null,p=anchor?projectPoint(W,H,cam,anchor):null;
  const show=!!p&&renderer.visible(W,H,p)&&!!articleProjection(W,H,cam,walk.space,anchor)&&p.x>=28&&p.x<=W-28&&p.y>=H*.32&&p.y<=H-84&&!options.open;
  if(!show&&document.activeElement===detour)ui.stage.focus({preventScroll:true});
  detour.hidden=!show;
  if(show){detour.style.left=p.x+'px';detour.style.top=p.y+'px';detour.firstElementChild.style.transform=p.x<W/2?'scaleX(-1)':'none'}
  const label=o?.selected?'寄り道を取り消す':'小径へ';
  detour.setAttribute('aria-label',label);detour.title=label;detour.setAttribute('aria-pressed',String(!!o?.selected));
  alt.hidden=!o;alt.textContent=label;alt.setAttribute('aria-label',label);alt.title=label;alt.setAttribute('aria-pressed',String(!!o?.selected));
  back.disabled=!walk.canBack;
  const loc=walk.location;ui.stage.dataset.walkPlace=loc.at??loc.edgeId+':'+loc.progress.toFixed(4);ui.stage.dataset.walkGaze=String(Math.round(loc.gaze*DEG));ui.stage.dataset.walkOffer=o?'yes':'no';ui.stage.dataset.walkPending=walk.pending?'yes':'no';ui.stage.dataset.walkKind=loc.edgeId?walk.space.edges.get(loc.edgeId).kind:'node';
 }
 function draw({ctx,W,H,t,now}){
  const cam=walk.advance(now),start=performance.now(),pose=[cam.x,cam.y,cam.z,cam.yaw].join(':');
  if(lastWorld!==walk.space){lastPose=pose;lastMotion=-Infinity;}
  else if(lastPose!==pose){lastMotion=now;lastPose=pose;}
  // Keep motion quality for a short settling window, avoiding resize thrash between wheel events.
  const moving=!ui.reduced&&now-lastMotion<160;
  const dark=document.documentElement.dataset.appearance==='dark';
  const key=[dark,W,H,ui.canvas.width,ui.canvas.height,pose,moving?'moving':'still',ui.reduced?0:Math.floor(t*4)/4,walk.pending,options.open,walk.location.edgeId,walk.location.progress].join(':');
  // The canvas already contains the still scene; avoid raster + LOS/DOM work on idle frames.
  if(lastWorld===walk.space&&lastKey===key)return;
  lastWorld=walk.space;lastKey=key;
  renderer.render(ctx,W,H,cam,walk.space,t,ui.reduced,moving,dark);
  const skyH=H*S.horizonRatio;
  const limit=W<S.mobileBreakpoint?S.mobileMaxArticles:S.desktopMaxArticles,keys=new Set(),bounds=[];
  // A distant presence has no text or accessible article identity until the observer approaches.
  const visible=walk.space.articles.map(a=>({a,d:distance(a,cam),anchor:{...a,y:a.y+1.04}})).filter(o=>o.d<=S.articleNoticeDistance).map(o=>({...o,p:projectPoint(W,H,cam,o.anchor)})).filter(o=>o.p&&o.p.x>20&&o.p.x<W-20&&o.p.y>skyH-H*.08&&o.p.y<H*.80&&renderer.visible(W,H,o.p)).sort((a,b)=>a.d-b.d);
  for(const {a,d,p,anchor} of visible){
   if(d>S.articleRevealDistance){
    if(!articleProjection(W,H,cam,walk.space,anchor))continue;
    const size=clamp(p.scale*.10,2.5,7);ctx.globalAlpha=clamp((S.articleNoticeDistance-d)/7,.12,.44);ctx.fillStyle=dark?'#8DA58E':'#668C7C';ctx.beginPath();ctx.ellipse(p.x,p.y,size*.6,size,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;continue
   }
   if(keys.size>=limit)continue;
   const article=world.byId.get(a.id);if(!article)continue;
   const size=clamp(Math.round(22-6*d/S.articleRevealDistance),16,22),x=p.x,y=p.y;
   const width=Math.min(W*(W<540?.43:.28),280,Math.max(54,Array.from(article.title).length*size+16)),height=Array.from(article.title).length*size>width-16?60:44;
   const rect={l:x-width/2,r:x+width/2,t:y-height/2,b:y+height/2};
   if(rect.l<6||rect.r>W-6||rect.t<4||rect.b>H-4||bounds.some(b=>rect.l<b.r+6&&rect.r>b.l-6&&rect.t<b.b+5&&rect.b>b.t-5))continue;
   // Depth rejects clearly hidden candidates before the exact geometry check.
   let visibleCorners=1;for(const [dx,dy] of [[-1,-1],[1,-1],[-1,1],[1,1]])if(renderer.visible(W,H,{x:x+dx*width/2,y:y+dy*height/2,depth:p.depth}))visibleCorners++;
   if(visibleCorners<L.visibility.articleVisibleMin||!articleProjection(W,H,cam,walk.space,anchor,width,height))continue;
   bounds.push(rect);let b=buttons.get(a.key);
   if(!b){b=node('button','world-word walk-word',article.title);b.type='button';b.addEventListener('click',()=>{walk.stop();ui.article(article,b,'散策に戻る')},{signal});buttons.set(a.key,b);ui.words.append(b)}
   keys.add(a.key);b.style.width=width+'px';updateWord(b,x,y,size,1,true);
  }
  // Never relocate an occluded article to the foreground. Restore focus to the stage.
  for(const [id,b] of buttons)if(!keys.has(id)){
   if(document.activeElement===b)ui.stage.focus({preventScroll:true});b.remove();buttons.delete(id)
  }
  controls(W,H,cam);
  ui.stage.dataset.walkFrame=String(++frameCount);ui.stage.dataset.walkRenderMs=(performance.now()-start).toFixed(2);ui.stage.dataset.walkRaster=renderer.resolution.join('x');ui.stage.dataset.walkQuality=renderer.quality;
 }
 ui.start({render:draw,onStop:()=>{walk.stop();pointer=null}});
}
