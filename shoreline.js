import {WORLD_SPEC} from './world-tokens.js';
import {createShore} from './shoreline-model.js';
import {makeSurface,node,control,drawSky,updateWord} from './world-surface.js?v=vds090-full1';
import {clamp} from './world-encounter.js';
const S=WORLD_SPEC.shoreline;
export function mount(panel,world,signal){
 const ui=makeSurface(panel,'shoreline',world,signal),model=createShore(world),nodes=new Map();
 const limit=()=>ui.width<S.mobileBreakpoint?S.mobileMaxArticles:S.desktopMaxArticles;
 const history=control('余韻','history',()=>ui.list('余韻',[...model.history.values()].reverse(),history,'まだ波際に言葉は現れていません。'));
 ui.controls.append(history);
 const reveal=control('言葉を表示',null,()=>{model.add(ui.clock.seconds,limit(),true);ui.paint()});reveal.hidden=true;ui.bottom.append(reveal);
 let wave=0;
 function draw({ctx,W,H,t,staticMode}){
  if(!staticMode)wave=model.tick(t,limit());
  reveal.hidden=!staticMode;
  drawSky(ctx,W,H,t,'#BFD2C9','#DCE4D4');
  const tide=Math.sin(t*2*Math.PI/270)*H*.013;
  const y=(x)=>H*(.66-.19*x+.058*Math.sin(x*2*Math.PI+1.0))+H*wave+tide;
  ctx.beginPath();ctx.moveTo(0,y(0));for(let i=1;i<=100;i++)ctx.lineTo(W*i/100,y(i/100));ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.closePath();ctx.fillStyle='#F1EEE5';ctx.fill();
  ctx.strokeStyle='#668C7C';ctx.lineWidth=.75;
  for(let j=0;j<6;j++){ctx.globalAlpha=.48-j*.052;ctx.beginPath();for(let i=0;i<=100;i++){const x=i/100,yy=y(x)-j*H*.064+Math.sin(x*8+j*.17+t*.06)*H*.006;(i?ctx.lineTo:ctx.moveTo).call(ctx,W*x,yy)}ctx.stroke()}
  ctx.globalAlpha=.22;ctx.strokeStyle='#849889';ctx.beginPath();for(let i=0;i<=100;i++){const x=i/100;(i?ctx.lineTo:ctx.moveTo).call(ctx,W*x,y(x)+H*.027)}ctx.stroke();ctx.globalAlpha=1;
  const present=new Set();
  const slots=[[.25,.49],[.74,.58],[.25,.72],[.74,.35]];
  // On narrow screens, hide only unprotected overflow. Every event is retained in residue.
  const ordered=[...model.words].sort((a,b)=>Number(b.held)-Number(a.held)||a.slot-b.slot).slice(0,limit());
  for(const w of ordered){
   const a=world.byId.get(w.id);if(!a)continue;let b=nodes.get(w.key);
   if(!b){
    b=node('button','world-word',a.title);b.type='button';
    const hold=()=>{model.hold(w,true,ui.clock.seconds);ui.paint()};
    const release=()=>{if(!b.matches(':hover')&&document.activeElement!==b)model.hold(w,false,ui.clock.seconds)};
    b.addEventListener('pointerenter',hold,{signal});b.addEventListener('pointerleave',release,{signal});b.addEventListener('focus',hold,{signal});b.addEventListener('blur',release,{signal});b.addEventListener('click',()=>ui.article(a,b,'波際に戻る'),{signal});
    nodes.set(w.key,b);ui.words.append(b);
   }
   present.add(w.key);const [x,y]=slots[w.slot],o=ui.reduced?1:model.opacity(w,t),interactive=o>=.95||w.held;
   updateWord(b,W*x,H*y,W<540?16:18,o,interactive);
  }
  for(const [key,b] of nodes)if(!present.has(key)){if(document.activeElement===b)ui.stage.focus({preventScroll:true});b.remove();nodes.delete(key)}
 }
 ui.start({render:draw,onStatic:()=>{if(ui.reduced&&!model.words.length)model.add(ui.clock.seconds,limit(),true)}});
}
