import {SHORE_SPEC as S,LIMINAL_SPEC as L} from './shoreline-tokens.js?v=vds0160-shore1';
import {createShore} from './shoreline-model.js?v=vds0160-shore1';
import {projectShore} from './shoreline-geometry.js?v=vds0160-shore1';
import {createSurfaceFields} from './shoreline-residue.js?v=vds0160-shore1';
import {createShoreRenderer} from './shoreline-renderer.js?v=vds0160-shore1';
import {makeSurface,node,control,updateWord} from './world-surface.js?v=vds090-full1';
import {clamp} from './world-encounter.js';
export function mount(panel,world,signal){
 const ui=makeSurface(panel,'shoreline',world,signal),model=createShore(world),nodes=new Map(),renderer=createShoreRenderer();
 ui.stage.setAttribute('aria-label','波際：水が引くと、言葉に気づく。余韻から再び読めます');
 const limit=()=>ui.width<S.mobileBreakpoint?S.mobileMaxArticles:S.desktopMaxArticles;
 const history=control('余韻','history',()=>ui.list('余韻',[...model.history.values()].reverse(),history,'まだ波際に言葉は現れていません。'));
 ui.controls.append(history);
 const reveal=control('言葉を表示',null,()=>{model.add(ui.clock.seconds,limit(),true);ui.paint()});reveal.hidden=true;ui.bottom.append(reveal);
 let field=null,frame=0,drawing=false;
 function draw({ctx,W,H,t,staticMode}){
  if(drawing)return;drawing=true;
  try{
  const started=performance.now();
  // Initial grid stays fixed for the lifetime of the physical scene, including fullscreen.
  if(!field){const [cols,rows]=W<S.mobileBreakpoint?L.fields.mobileGrid:L.fields.desktopGrid;field=createSurfaceFields(model.waves,model.seed,cols,rows)}
  if(!staticMode)model.tick(t,limit());
  reveal.hidden=!staticMode;
  renderer.render(ctx,W,H,t,model.waves,field);
  const present=new Set(),rects=[];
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
    b.addEventListener('click',()=>ui.article(a,b,'波際に戻る'),{signal});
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
  ui.stage.dataset.shoreFrame=String(++frame);ui.stage.dataset.shoreRenderMs=(performance.now()-started).toFixed(2);
  ui.stage.dataset.shoreTime=t.toFixed(4);ui.stage.dataset.shoreWhite=renderer.whiteAreaRatio.toFixed(5);ui.stage.dataset.shoreGrid=field.cols+'x'+field.rows;
  }finally{drawing=false}
 }
 ui.start({render:draw,onStatic:()=>{if(ui.reduced&&!model.words.length)model.add(ui.clock.seconds,limit(),true)}});
}
