import {WORLD_SPEC} from './world-tokens.js';
import {createWalk,projectWalk} from './wandering-model.js';
import {makeSurface,node,control,drawSky,updateWord} from './world-surface.js?v=vds090-full1';
import {clamp} from './world-encounter.js';
const S=WORLD_SPEC.wandering;
export function mount(panel,world,signal){
 const ui=makeSurface(panel,'wandering',world,signal);
 let walk=createWalk(world,Math.floor(Math.random()*0xffffffff)),buttons=new Map(),pointer=null;
 function move(delta){
  if(ui.dialog.open||!world.pages.length)return;
  if(document.activeElement?.classList.contains('world-word'))ui.stage.focus({preventScroll:true});
  walk.move(delta,performance.now(),ui.reduced||!ui.active);ui.paint();
 }
 const reset=control('新しい散策','reset',()=>{walk=createWalk(world,Math.floor(Math.random()*0xffffffff));for(const b of buttons.values())b.remove();buttons.clear();ui.stage.focus({preventScroll:true});ui.paint()});
 const list=control('近くの言葉','history',()=>{const i=Math.floor(walk.position);const ids=[...new Set(walk.route.slice(i,i+7).map(x=>x.id))];ui.list('近くの言葉',ids.map(id=>world.byId.get(id)).filter(Boolean),list)});
 ui.controls.append(list,reset);
 ui.bottom.append(control('後退','down',()=>move(-.8)),control('前進','up',()=>move(.8)));
 ui.stage.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey||ui.dialog.open||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;e.preventDefault();const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);move(clamp(dy/150,-1.5,1.5))},{passive:false,signal});
 ui.stage.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(e.key==='ArrowUp'?.8:-.8)}},{signal});
 ui.stage.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||e.target.closest('button')||!e.isPrimary)return;pointer={id:e.pointerId,y:e.clientY};ui.stage.setPointerCapture(e.pointerId)},{signal});
 ui.stage.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;const dy=pointer.y-e.clientY;if(Math.abs(dy)>2){move(dy/80);pointer.y=e.clientY}},{signal});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])ui.stage.addEventListener(name,()=>{pointer=null},{signal});
 function draw({ctx,W,H,t,now}){
  walk.advance(now);drawSky(ctx,W,H,t);
  ctx.lineWidth=.7;ctx.strokeStyle='#849889';
  for(let i=0;i<3;i++){ctx.globalAlpha=.14+i*.045;ctx.beginPath();ctx.moveTo(0,H*(.32+i*.065));ctx.bezierCurveTo(W*.23,H*(.18+i*.11),W*.57,H*(.47+i*.045),W,H*(.28+i*.065));ctx.stroke()}
  const pts=[];for(let d=14;d>=0;d-=.16)pts.push(projectWalk(W,H,walk,d));ctx.globalAlpha=1;ctx.fillStyle='#F1EEE5';ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x-p.half,p.y):ctx.moveTo(p.x-p.half,p.y));for(const p of [...pts].reverse())ctx.lineTo(p.x+p.half,p.y);ctx.closePath();ctx.fill();ctx.globalAlpha=.5;ctx.stroke();ctx.globalAlpha=1;
  // Stable ground details are keyed to the traversed world, not to an article.
  const first=Math.floor(walk.position*2);for(let j=first;j<first+20;j++){const d=j/2-walk.position;if(d<0)continue;const p=projectWalk(W,H,walk,d),sg=j%2===0?-1:1,x=p.x+sg*(p.half+W*(.035+.05*p.scale)),s=5+13*p.scale;if(x<0||x>W)continue;ctx.globalAlpha=.28;ctx.beginPath();ctx.moveTo(x,p.y);ctx.quadraticCurveTo(x-3,p.y-s*.7,x-6,p.y-s);ctx.moveTo(x,p.y);ctx.quadraticCurveTo(x+3,p.y-s*.8,x+7,p.y-s*1.2);ctx.stroke()}ctx.globalAlpha=1;
  const limit=W<S.mobileBreakpoint?S.mobileMaxArticles:S.desktopMaxArticles;
  const i0=Math.ceil(walk.position+.1);walk.ensure(i0+limit+2);const keys=new Set(),laneY=new Map();
  for(let i=i0;i<Math.min(walk.route.length,i0+limit);i++){
   const a=walk.route[i],p=projectWalk(W,H,walk,i-walk.position),article=world.byId.get(a.id);if(!article)continue;
   const focused=buttons.get(i)===document.activeElement;const far=!focused&&i===i0+limit-1&&p.scale<.3;const x=clamp(p.x+a.side*(p.half+W*(.105+a.offset)),W*.19,W*.81);let y=clamp(p.y-20,H*.34,H*.83);if(laneY.has(a.side))y=Math.min(y,laneY.get(a.side)-48);if(y<H*.31&&!focused)continue;laneY.set(a.side,y);
   let b=buttons.get(i);if(!b){b=node('button','world-word',article.title);b.type='button';b.addEventListener('click',()=>{walk.stop();ui.article(article,b,'散策に戻る')},{signal});buttons.set(i,b);ui.words.append(b)}
   keys.add(i);updateWord(b,x,y,far?12:Math.round(16+6*p.scale),far?.35:1,!far);
  }
  for(const [i,b] of buttons)if(!keys.has(i)){if(document.activeElement===b)ui.stage.focus({preventScroll:true});b.remove();buttons.delete(i)}
 }
 ui.start({render:draw,onStop:()=>{walk.stop();pointer=null}});
}
