import {WALK_SPEC as S} from './wandering-tokens.js?v=vds0130-flow1';
import {createWalk,edgePoint,cameraSpace,projectCamera,projectPoint,clipNear,distance} from './wandering-model.js?v=vds0130-flow1';
import {makeSurface,node,control,drawSky,updateWord} from './world-surface.js?v=vds090-full1';
import {clamp,mix} from './world-encounter.js';
const DEG=180/Math.PI;
const palette={tree:'#C6D3BD',stone:'#D8D9CA',water:'#C9DAD0',meadow:'#E0E5D0'};
const ink='#849889',paper='#F1EEE5';
function polygon(ctx,W,H,cam,points,fill,stroke=null,alpha=1){
 const ps=clipNear(points.map(p=>cameraSpace(cam,p)));if(ps.length<3)return;
 const screen=ps.map(p=>projectCamera(W,H,p));ctx.beginPath();screen.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.globalAlpha=alpha;
 if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke()}ctx.globalAlpha=1;
}
function disk(ctx,W,H,cam,p,rx,rz,fill,stroke,alpha=1){
 const points=Array.from({length:24},(_,i)=>{const a=i/24*Math.PI*2;return{x:p.x+Math.cos(a)*rx,z:p.z+Math.sin(a)*rz,h:0}});
 polygon(ctx,W,H,cam,points,fill,stroke,alpha);
}
function segmentQuad(edge,i,n){
 const a=edgePoint(edge,i/n),b=edgePoint(edge,(i+1)/n),dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)||1,half=edge.width/2;
 const x=dz/d*half,z=-dx/d*half;
 return [{x:a.x+x,z:a.z+z},{x:b.x+x,z:b.z+z},{x:b.x-x,z:b.z-z},{x:a.x-x,z:a.z-z}];
}
function screenLine(ctx,W,H,cam,a,b,alpha=.35){
 let p=cameraSpace(cam,a),q=cameraSpace(cam,b);if(p.z<S.nearPlane&&q.z<S.nearPlane)return;
 if(p.z<S.nearPlane){const f=(S.nearPlane-p.z)/(q.z-p.z);p={x:mix(p.x,q.x,f),z:S.nearPlane,h:0}}
 if(q.z<S.nearPlane){const f=(S.nearPlane-q.z)/(p.z-q.z);q={x:mix(q.x,p.x,f),z:S.nearPlane,h:0}}
 const P=projectCamera(W,H,p),Q=projectCamera(W,H,q);ctx.globalAlpha=alpha;ctx.strokeStyle=ink;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(P.x,P.y);ctx.lineTo(Q.x,Q.y);ctx.stroke();ctx.globalAlpha=1;
}
function paintTerrain(ctx,W,H,cam,space,t){
 drawSky(ctx,W,H,t,'#E9EEE3','#D3DED0');
 const ground=ctx.createLinearGradient(0,H*.30,0,H);ground.addColorStop(0,'#DCE4D4');ground.addColorStop(1,'#CEDACC');ctx.fillStyle=ground;ctx.fillRect(0,H*.30,W,H*.70);
 // Ground patches and water are actual fixed locations; no scene-cut backgrounds.
 const local=[...space.nodes.values()].filter(n=>distance(n,cam)<S.visibleDepth+5).sort((a,b)=>distance(b,cam)-distance(a,cam));
 for(const n of local)disk(ctx,W,H,cam,n,3.4,3.4,palette[n.terrain],null,.23);
 for(const m of space.landmarks)if(m.kind==='water'&&distance(m,cam)<S.visibleDepth+3){
  disk(ctx,W,H,cam,m,1.05*m.scale,.62*m.scale,'#BFD2C9',ink,.72);
  disk(ctx,W,H,cam,m,.82*m.scale,.43*m.scale,null,'#E9EEE3',.55);
 }
 const edges=[...space.edges.values()].filter(e=>distance(e.control,cam)<S.visibleDepth+5);
 for(const e of edges)for(let j=0;j<10;j++)polygon(ctx,W,H,cam,segmentQuad(e,j,10),paper);
 for(const n of local)disk(ctx,W,H,cam,n,.47,.47,paper,null);
 for(const e of edges)for(let j=0;j<10;j++){const q=segmentQuad(e,j,10);screenLine(ctx,W,H,cam,q[0],q[1],.25);screenLine(ctx,W,H,cam,q[3],q[2],.25)}
 // Distant silhouettes and asymmetric landmarks stay attached to the same places.
 const scenery=space.landmarks.filter(m=>m.kind!=='water').map(m=>({m,p:projectPoint(W,H,cam,m)})).filter(o=>o.p&&o.p.x>-W*.35&&o.p.x<W*1.35&&o.p.y<H*1.4).sort((a,b)=>b.p.depth-a.p.depth);
 for(const {m,p} of scenery){
  const x=p.x,y=p.y,s=clamp(p.scale*m.scale,2,260),a=clamp(1-p.depth/32,.22,.83);
  ctx.save();ctx.translate(x,y);ctx.globalAlpha=a;
  if(m.kind==='tree'){
   const height=s*(1.35+m.variant*.7),width=s*(.43+m.variant*.22);
   ctx.fillStyle='#B9C8AE';ctx.strokeStyle='#849889';ctx.lineWidth=.65;
   ctx.beginPath();ctx.ellipse(0,-height*.68,width,height*.44,-.13,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.globalAlpha=a*.65;ctx.beginPath();ctx.ellipse(-width*.48,-height*.54,width*.65,height*.25,-.2,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle='#718875';ctx.lineWidth=clamp(s*.025,.65,2.6);ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-s*.055,-height*.32,s*.03,-height*.78);ctx.moveTo(0,-height*.4);ctx.lineTo(-width*.53,-height*.61);ctx.moveTo(0,-height*.5);ctx.lineTo(width*.44,-height*.74);ctx.stroke();
  }else if(m.kind==='stone'){
   ctx.fillStyle='#BFC1AE';ctx.strokeStyle='#929C8C';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(-s*.36,0);ctx.lineTo(-s*.28,-s*.21);ctx.lineTo(s*.06,-s*(.27+m.variant*.11));ctx.lineTo(s*.35,-s*.11);ctx.lineTo(s*.26,0);ctx.closePath();ctx.fill();ctx.stroke();
   ctx.globalAlpha=a*.35;ctx.beginPath();ctx.moveTo(-s*.28,-s*.21);ctx.lineTo(s*.09,-s*.12);ctx.lineTo(s*.35,-s*.11);ctx.stroke();
  }else{
   const count=m.kind==='meadow'?5:3;ctx.strokeStyle='#849889';ctx.lineWidth=.65;ctx.globalAlpha=a*.53;
   for(let i=0;i<count;i++){const offset=(i-(count-1)/2)*s*.11,len=s*(.16+.10*Math.sin(m.variant*8+i));ctx.beginPath();ctx.moveTo(offset,0);ctx.quadraticCurveTo(offset+s*.03,-len*.58,offset+Math.sin(t*.12+m.variant*6+i)*s*.05,-len);ctx.stroke()}
  }ctx.restore();
 }
}
export function mount(panel,world,signal){
 const ui=makeSurface(panel,'wandering',world,signal);
 ui.stage.setAttribute('aria-label','散策：上下で歩く、左右で見回す。近くの小径は任意で選択できます');
 let walk=createWalk(world,Math.floor(Math.random()*0xffffffff)),buttons=new Map(),pointer=null;
 const travel=node('div','walk-travel');ui.bottom.classList.add('walk-bottom');ui.bottom.append(travel);
 const instant=()=>ui.reduced||!ui.active;
 function stageFocus(){if(document.activeElement?.classList.contains('world-word')||document.activeElement?.classList.contains('walk-detour'))ui.stage.focus({preventScroll:true})}
 function move(delta){if(ui.dialog.open)return;stageFocus();walk.move(delta,performance.now(),instant());ui.paint()}
 function look(delta){if(ui.dialog.open)return;stageFocus();walk.look(delta,performance.now(),instant());ui.paint()}
 function take(){const o=walk.offer();if(!o)return;walk.choosePath(o.edgeId);ui.paint()}
 const back=control('後退','down',()=>move(-S.moveStep)),forward=control('前進','up',()=>move(S.moveStep));
 travel.append(back,forward);
 const options=node('details','walk-options'),summary=node('summary','world-control walk-options-trigger');
 summary.setAttribute('aria-label','補助操作');summary.title='補助操作';summary.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.1" fill="currentColor"/><circle cx="12" cy="12" r="1.1" fill="currentColor"/><circle cx="19" cy="12" r="1.1" fill="currentColor"/></svg>';
 const menu=node('div','walk-options-menu');
 function closeOptions(){options.open=false;summary.focus({preventScroll:true})}
 const left=control('左を見る',null,()=>{closeOptions();look(-S.lookStepDeg)}),right=control('右を見る',null,()=>{closeOptions();look(S.lookStepDeg)});
 const reset=control('新しい散策',null,()=>{closeOptions();walk=createWalk(world,Math.floor(Math.random()*0xffffffff));for(const b of buttons.values())b.remove();buttons.clear();ui.stage.focus({preventScroll:true});ui.paint()});
 const alt=control('小径へ',null,()=>{closeOptions();take()});alt.hidden=true;menu.append(left,right,reset,alt);options.append(summary,menu);
 const list=control('近くの言葉','history',()=>{options.open=false;const items=[...new Set(walk.nearArticles().map(x=>x.id))].map(id=>world.byId.get(id)).filter(Boolean);ui.list('近くの言葉',items,list,'この辺りにはまだ言葉がありません。')});
 ui.controls.append(list,options);
 // The optional affordance lives on the path itself, not in a row of choices.
 const detour=control('小径へ',null,take);detour.classList.add('walk-detour');detour.hidden=true;detour.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 19c0-6 3-9 9-12M11 7h6v6"/></svg>';ui.words.append(detour);
 options.addEventListener('toggle',()=>ui.paint(),{signal});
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
  const o=walk.offer(),p=o?projectPoint(W,H,cam,o.anchor):null;
  const show=!!p&&p.x>=28&&p.x<=W-28&&p.y>=H*.32&&p.y<=H-84&&!options.open;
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
  const cam=walk.advance(now);paintTerrain(ctx,W,H,cam,walk.space,t);
  const limit=W<S.mobileBreakpoint?S.mobileMaxArticles:S.desktopMaxArticles,keys=new Set(),bounds=[];
  // A distant presence has no text or accessible article identity until the observer approaches.
  const visible=walk.space.articles.map(a=>({a,d:distance(a,cam),p:projectPoint(W,H,cam,{...a,h:1.05})})).filter(o=>o.p&&o.d<=S.articleNoticeDistance&&o.p.x>20&&o.p.x<W-20&&o.p.y>H*.32&&o.p.y<H*.78).sort((a,b)=>a.d-b.d);
  for(const {a,d,p} of visible){
   if(d>S.articleRevealDistance){
    const size=clamp(p.scale*.10,2.5,7);ctx.globalAlpha=clamp((S.articleNoticeDistance-d)/7,.12,.44);ctx.fillStyle='#668C7C';ctx.beginPath();ctx.ellipse(p.x,p.y,size*.6,size,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;continue
   }
   if(keys.size>=limit)continue;
   const article=world.byId.get(a.id);if(!article)continue;
   const size=clamp(Math.round(22-6*d/S.articleRevealDistance),16,22),x=clamp(p.x,Math.min(80,W*.21),W-Math.min(80,W*.21)),y=p.y;
   const width=Math.min(W*.43,Math.max(54,Array.from(article.title).length*size+16)),height=Array.from(article.title).length*size>width?60:44;
   const rect={l:x-width/2,r:x+width/2,t:y-height/2,b:y+height/2};
   if(bounds.some(b=>rect.l<b.r+6&&rect.r>b.l-6&&rect.t<b.b+5&&rect.b>b.t-5))continue;
   bounds.push(rect);let b=buttons.get(a.key);
   if(!b){b=node('button','world-word walk-word',article.title);b.type='button';b.addEventListener('click',()=>{walk.stop();ui.article(article,b,'散策に戻る')},{signal});buttons.set(a.key,b);ui.words.append(b)}
   keys.add(a.key);updateWord(b,x,y,size,1,true);
  }
  // Preserve keyboard focus across resize/fullscreen rather than silently deleting it.
  for(const [id,b] of buttons)if(!keys.has(id)){
   if(document.activeElement===b&&keys.size<limit){keys.add(id);updateWord(b,W/2,H*.68,16,1,true)}
   else{if(document.activeElement===b)ui.stage.focus({preventScroll:true});b.remove();buttons.delete(id)}
  }
  controls(W,H,cam);
 }
 ui.start({render:draw,onStop:()=>{walk.stop();pointer=null}});
}
