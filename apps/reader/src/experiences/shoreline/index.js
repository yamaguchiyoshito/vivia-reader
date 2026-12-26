import {SHORE_SPEC as S,LIMINAL_SPEC as L} from './design/tokens.js?v=vds0200-memory1';
import {MEMORY_WAVES as M} from './design/memory-tokens.js?v=vds0200-memory1';
import {createShore,WRACK} from './model/shore.js?v=vds0200-memory1-wrack1';
import {projectShore} from './model/geometry.js?v=vds0200-memory1';
import {createSurfaceFields} from './model/residue.js?v=vds0200-memory1-r05a1';
import {createShoreRenderer} from './rendering/renderer.js?v=vds0200-memory1-r05a2-diurnal1-wrack1';
import {makeSurface,node,control,updateWord} from '../../runtime/world/surface.js?v=vds090-full1-r04e2a-diurnal1';
import {clamp} from '../../runtime/world/encounter.js';
import {createShoreDrift,BOTTLE_SVG,paintBottleForeground} from './model/drift.js?v=vds0200-memory1';
export function mount(panel,world,signal,lifecycle){
 const ui=makeSurface(panel,'shoreline',world,signal,lifecycle),model=createShore(world),nodes=new Map(),renderer=createShoreRenderer();
 ui.stage.setAttribute('aria-label','波際：波が置いた題名は、次の波がそこへ届くまで残ります。並びは偶然で、記事どうしの関係を表しません。開いた記事は余韻から再び読めます');
 const limit=()=>ui.width<S.mobileBreakpoint?WRACK.mobileMax:WRACK.desktopMax;
 const history=control('余韻','history',()=>ui.list('余韻',[...model.history.values()].reverse(),history,'まだ何も拾っていません。'));
 ui.controls.append(history);
 const reveal=control('言葉を表示',null,()=>{model.add(ui.clock.seconds,limit(),true);ui.paint()});reveal.hidden=true;ui.bottom.append(reveal);
 const drift=createShoreDrift(world,model.waves,model.seed);
 const bottle=node('button','world-bottle shore-drift-bottle');bottle.type='button';bottle.setAttribute('aria-label','瓶を開封する');bottle.innerHTML=BOTTLE_SVG;bottle.hidden=true;const film=node('canvas','shore-bottle-film');film.setAttribute('aria-hidden','true');bottle.append(film);ui.words.append(bottle);
 let hover=false,focus=false;const hold=()=>drift.hold(hover||focus);
 bottle.addEventListener('pointerenter',()=>{hover=true;hold()},{signal});bottle.addEventListener('pointerleave',()=>{hover=false;hold()},{signal});bottle.addEventListener('focus',()=>{focus=true;hold()},{signal});bottle.addEventListener('blur',()=>{focus=false;hold()},{signal});
 const receive=()=>{const a=drift.receive(ui.clock.seconds,ui.staticMode);model.keep(a);if(a)ui.article(a,bottle.hidden?staticReceive:bottle,'海へ戻す',()=>{drift.release(ui.clock.seconds,ui.staticMode);hover=false;focus=false;ui.paint()})};
 const staticReceive=control('瓶を受け取る',null,receive);staticReceive.hidden=true;ui.bottom.append(staticReceive);bottle.addEventListener('click',receive,{signal});
 let field=null,frame=0,drawing=false;
 function draw({ctx,W,H,t,staticMode}){
  if(drawing)return;drawing=true;
  try{
  const started=performance.now();
  // Initial grid stays fixed for the lifetime of the physical scene, including fullscreen.
  if(!field){const [cols,rows]=W<S.mobileBreakpoint?M.fields.mobileGrid:M.fields.desktopGrid;field=createSurfaceFields(model.waves,model.seed,cols,rows)}
  if(!staticMode)model.tick(t,limit());
  reveal.hidden=!staticMode;
  renderer.render(ctx,W,H,t,model.waves,field,document.documentElement.dataset.appearance==='dark');
  if(!staticMode)drift.advance(t);staticReceive.hidden=!staticMode;
  const p=drift.pose(W,H,t),radius=p.length*.52,intersects=p.y+radius>0&&p.y-radius<H&&p.x+radius>0&&p.x-radius<W;
  const shown=['drifting','stranded','releasing'].includes(drift.phase)&&intersects,available=['drifting','stranded'].includes(drift.phase)&&shown;
  ui.stage.dataset.driftVisible=String(shown);ui.stage.dataset.driftY=(p.y/H).toFixed(5);ui.stage.dataset.driftLength=p.length.toFixed(2);
  if(!shown&&document.activeElement===bottle)ui.stage.focus({preventScroll:true});
  bottle.hidden=!shown;bottle.disabled=!available;bottle.tabIndex=available&&p.y>=0?0:-1;bottle.style.left=p.x+'px';bottle.style.top=p.y+'px';bottle.style.width=bottle.style.height=Math.max(44,p.length)+'px';bottle.style.opacity=String(p.opacity);bottle.firstElementChild.style.width=bottle.firstElementChild.style.height=p.length+'px';bottle.firstElementChild.style.transform='rotate('+p.angle+'deg)';bottle.style.setProperty('--bottle-wet',String(p.wet));
  if(shown){paintBottleForeground(film,W,H,p,field);ctx.save();ctx.fillStyle='rgba(65,89,70,'+(.05+.12*(1-p.wet))+')';ctx.beginPath();ctx.ellipse(p.x+2,p.y+p.length*.12,p.length*.32,p.length*.09,-.2,0,Math.PI*2);ctx.fill();ctx.restore()}
  const present=new Set(),rects=shown?[{l:p.x-Math.max(44,p.length)/2,r:p.x+Math.max(44,p.length)/2,t:p.y-Math.max(44,p.length)/2,b:p.y+Math.max(44,p.length)/2}]:[];
  ui.stage.dataset.driftPhase=drift.phase;ui.stage.dataset.driftSerial=String(drift.serial);
  const ordered=[...model.words].sort((a,b)=>{
   const af=nodes.get(a.key)?.button===document.activeElement,bf=nodes.get(b.key)?.button===document.activeElement;
   return Number(bf)-Number(af)||Number(b.held)-Number(a.held)||a.key-b.key
  }).slice(0,limit());
  for(const w of ordered){
   const a=world.byId.get(w.id);if(!a)continue;
   const p=projectShore(w.s,w.n,W,H),o=ui.reduced?1:model.opacity(w,t);
   const size=W<540?16:18,width=Math.min(W*(W<540?.41:.29),300,Math.max(54,Array.from(a.title).length*size+18),Math.max(44,2*Math.min(p.x,W-p.x)-12));
   const height=Array.from(a.title).length*size>width-18?64:44,r={l:p.x-width/2,r:p.x+width/2,t:p.y-height/2,b:p.y+height/2};
   if(o<=0||r.l<3||r.r>W-3||r.t<3||r.b>H-3||rects.some(q=>r.l<q.r+8&&r.r>q.l-8&&r.t<q.b+8&&r.b>q.t-8))continue;
   rects.push(r);let rec=nodes.get(w.key);
   if(!rec){
    const b=node('button','world-word shore-word',a.title);b.type='button';b.title=a.title;
    rec={button:b,hover:false,focus:false};
    const syncHold=()=>{model.hold(w,rec.hover||rec.focus,ui.clock.seconds);if(!ui.active&&!drawing)ui.paint()};
    b.addEventListener('pointerenter',()=>{rec.hover=true;syncHold()},{signal});
    b.addEventListener('pointerleave',()=>{rec.hover=false;syncHold()},{signal});
    b.addEventListener('focus',()=>{rec.focus=true;syncHold()},{signal});
    b.addEventListener('blur',()=>{rec.focus=false;syncHold()},{signal});
    b.addEventListener('click',()=>{model.keep(a);ui.article(a,b,'波際に戻る')},{signal});
    nodes.set(w.key,rec);ui.words.append(b)
   }
   present.add(w.key);rec.button.style.width=width+'px';updateWord(rec.button,p.x,p.y,size,o,o>=.95||w.held);
   rec.button.dataset.shoreAnchor=w.s.toFixed(6)+':'+w.n.toFixed(6)
  }
  for(const [key,rec] of nodes)if(!present.has(key)){
   if(document.activeElement===rec.button)ui.stage.focus({preventScroll:true});
   const w=model.words.find(x=>x.key===key);if(w&&w.held)model.hold(w,false,t);
   rec.button.remove();nodes.delete(key)
  }
  const swash=model.waves.sample(.5,t);ui.stage.dataset.swashFront=swash.front.toFixed(5);ui.stage.dataset.swashRetreat=swash.retreat.toFixed(5);ui.stage.dataset.swashFlow=swash.flow.toFixed(5);ui.stage.dataset.swashActive=String(swash.activeCount);
  ui.stage.dataset.shoreFrame=String(++frame);ui.stage.dataset.shoreRenderMs=(performance.now()-started).toFixed(2);
  ui.stage.dataset.shoreTime=t.toFixed(4);ui.stage.dataset.shoreWhite=renderer.whiteAreaRatio.toFixed(5);ui.stage.dataset.shoreGrid=field.cols+'x'+field.rows;
  }finally{drawing=false}
 }
 ui.start({render:draw,onStatic:()=>{if(ui.reduced&&!model.words.length)model.add(ui.clock.seconds,limit(),true)}});
}
