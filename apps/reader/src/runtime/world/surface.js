import {frameScheduler} from '../animation/frames.js?v=r04e2a';
import {createAmbientClock,atmosphericState} from '../animation/ambient.js?v=diurnal1';
import {readPage,routeExcerpt,sourceURL} from '../../data/articles.js?v=r04c1';
import {clamp} from './encounter.js';
import {bindFullscreen} from '../fullscreen/index.js?v=r04d2b2';
const icons={pause:'<path d="M9 5v14M15 5v14"/>',play:'<path d="m9 5 11 7-11 7z"/>',history:'<path d="M3 12a9 9 0 1 1 3 7M3 5v7h7M12 7v5l4 2"/>',reset:'<path d="M3 12a9 9 0 1 1 3 7M3 5v7h7"/>',up:'<path d="m5 15 7-7 7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
export function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
export function control(label,icon,action){
 const b=node('button','world-control'+(icon?'':' text'));b.type='button';b.setAttribute('aria-label',label);b.title=label;
 if(icon)b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[icon]+'</svg>';else b.textContent=label;
 b.addEventListener('click',action);return b;
}
export function setIcon(b,label,icon){b.setAttribute('aria-label',label);b.title=label;b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[icon]+'</svg>'}
export function makeSurface(panel,mode,world,signal,lifecycle){
 const frames=frameScheduler.client(mode,signal,()=>lifecycle?.active!==false);
 const stage=node('div','world-stage'),canvas=node('canvas'),words=node('div','world-words'),controls=node('div','world-controls'),bottom=node('div','world-bottom'),help=node('p','world-sr');
 stage.dataset.mode=mode;stage.tabIndex=0;stage.setAttribute('role','region');
 stage.setAttribute('aria-label',({wandering:'散策：上下矢印または前後ボタンで進む',shoreline:'波際：言葉が現れる水辺',bottle:'投瓶：漂流する瓶を受け取る'})[mode]);
 help.textContent='記事を選ぶと抜粋と元記事へのリンクを開きます。';stage.append(canvas,words,controls,bottom,help);
 const dialog=node('dialog','world-dialog');dialog.dataset.mode=mode;dialog.setAttribute('aria-label','記事または余韻');
 const scene=node('div','world-scene'),expanded=node('dialog','world-expanded'),announce=node('span','world-sr');
 expanded.setAttribute('aria-label',({wandering:'散策',shoreline:'波際',bottle:'投瓶'})[mode]+'の全画面表示');
 announce.setAttribute('role','status');scene.append(stage,dialog,announce);panel.replaceChildren(scene,expanded);
 canvas.setAttribute('aria-hidden','true');const ctx=canvas.getContext('2d');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),clock=createAmbientClock();
 let W=1,H=1,raf=0,visible=false,paused=false,render=()=>{},onStop=()=>{},onResume=()=>{},onStatic=()=>{},prior=null,onClose=null,abortRead=null,readingSerial=0,started=false,fullscreen=null;
 function dimensions(){const r=stage.getBoundingClientRect();if(r.width<1||r.height<1)return false;W=r.width;H=r.height;const d=Math.min(devicePixelRatio||1,2);const pw=Math.round(W*d),ph=Math.round(H*d);if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph}ctx.setTransform(d,0,0,d,0,0);return true}
 function drawable(){return !signal.aborted&&lifecycle?.active!==false&&!panel.hidden&&!document.hidden&&visible}
 function running(){return drawable()&&!paused&&!reduce.matches&&!dialog.open}
 function paint(now=performance.now()){if(signal.aborted||lifecycle?.active===false||panel.hidden||document.hidden||!dimensions())return;render({ctx,W,H,t:clock.seconds,now,staticMode:paused||reduce.matches})}
 function frame(now){raf=0;if(!running()){clock.pause();onStop();return}clock.tick(now);paint(now);raf=frames.request(frame)}
 function sync(){if(!started||signal.aborted||lifecycle?.active===false)return;if(panel.hidden&&dialog.open){dialog.close();return}if(panel.hidden&&fullscreen?.isExpanded())fullscreen.close();if(raf)frames.cancel(raf);raf=0;clock.pause();if(running()){onResume();paint();raf=frames.request(frame)}else{onStop();if(drawable()&&!dialog.open){if(reduce.matches||paused)onStatic();paint()}}}
 // For standalone legacy mounts retain the old hidden-panel observation contract.
 const onActivate=lifecycle?.onActivate??(start=>start(signal));
 function observeSurface(activeSignal){
  const io=new IntersectionObserver(es=>{if(activeSignal.aborted)return;visible=es.at(-1).isIntersecting;sync()});
  const ro=new ResizeObserver(()=>{if(activeSignal.aborted||!started||panel.hidden||!visible)return;paint()});
  const mo=lifecycle?null:new MutationObserver(sync);
  io.observe(stage);ro.observe(stage);mo?.observe(panel,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',sync,{signal:activeSignal});
  window.addEventListener('vivia-appearance-change',()=>paint(),{signal:activeSignal});
  reduce.addEventListener('change',sync,{signal:activeSignal});
  activeSignal.addEventListener('abort',()=>{
   visible=false;io.disconnect();ro.disconnect();mo?.disconnect();
   if(raf)frames.cancel(raf);raf=0;clock.pause();onStop();clearReading();
   if(dialog.open)dialog.close();
   if(fullscreen?.isExpanded()&&!signal.aborted)fullscreen.close();
  },{once:true});
  sync();
 }
 const pause=control('一時停止','pause',()=>{paused=!paused;setIcon(pause,paused?'再開':'一時停止',paused?'play':'pause');pause.setAttribute('aria-pressed',String(paused));sync()});pause.setAttribute('aria-pressed','false');
 if(mode!=='wandering')controls.append(pause);
 function showDialog(trigger){if(dialog.open)return;prior=trigger??document.activeElement;dialog.showModal();sync()}
 function clearReading(){readingSerial++;abortRead?.abort();abortRead=null}
 function article(a,trigger,closeLabel='戻る',done=null){
  if(!a)return;clearReading();world.mark(a.id);onClose=done;
  const h=node('h2','',a.title),p=node('p','',a.excerpt||'抜粋は収録されていません。元記事で確認できます。'),actions=node('div','world-actions'),link=node('a','','元記事を読む ↗'),close=control(closeLabel,null,()=>dialog.close());
  link.href=sourceURL(a.title);link.target='_blank';link.rel='noopener noreferrer';actions.append(link,close);dialog.replaceChildren(h,p,actions);showDialog(trigger);close.focus();
  if(!a.excerpt&&a.hasLocalBody){const rev=readingSerial;abortRead=new AbortController();readPage(a.id,abortRead.signal).then(page=>{if(rev!==readingSerial||!dialog.open)return;const excerpt=routeExcerpt(page.lines,360,6,'\n');if(excerpt)p.textContent=excerpt}).catch(()=>{})}
 }
 function list(title,items,trigger,empty='まだ記事はありません。'){
  clearReading();onClose=null;const h=node('h2','',title),box=node('div','world-list'),close=control('閉じる',null,()=>dialog.close());
  if(!items.length)box.append(node('p','world-note',empty));
  for(const a of items){const b=node('button','',a.title);b.type='button';b.onclick=()=>article(a,trigger);box.append(b)}
  dialog.replaceChildren(h,box,close);showDialog(trigger);close.focus();
 }
 dialog.addEventListener('close',()=>{clearReading();const done=onClose;onClose=null;done?.();const focus=prior;prior=null;if(!panel.hidden){if(focus?.isConnected&&!focus.hidden&&!focus.disabled)focus.focus({preventScroll:true});else stage.focus({preventScroll:true})}sync()},{signal});
 signal.addEventListener('abort',()=>{if(raf)frames.cancel(raf);clock.pause();clearReading();if(dialog.open)dialog.close()},{once:true});
 function start(opts){
  render=opts.render;onStop=opts.onStop??onStop;onResume=opts.onResume??onResume;onStatic=opts.onStatic??onStatic;
  const full=node('button','world-control world-fullscreen');full.type='button';controls.append(full);
  fullscreen=bindFullscreen({scene,root:panel,expanded,button:full,signal,lifecycle,blocked:()=>dialog.open,
   onChange:()=>{if(!panel.hidden){paint();sync()}},onError:()=>{announce.textContent='全画面表示を切り替えられませんでした。'}});
  // A nested article dialog owns Escape; do not let the outer viewport dialog close with it.
  expanded.addEventListener('cancel',e=>{if(dialog.open)e.preventDefault()},{signal});
  started=true;if(reduce.matches)onStatic();paint();onActivate(observeSurface)
 }
 return {stage,canvas,words,controls,bottom,dialog,article,list,start,paint,sync,clock,get staticMode(){return paused||reduce.matches},get reduced(){return reduce.matches},get active(){return running()},get width(){return W},get height(){return H}};
}
export function drawSky(ctx,W,H,t,top='#E9EEE3',bottom='#CEDACC'){
 const a=atmosphericState(Math.floor(t*4)/4),g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,top);g.addColorStop(1,bottom);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 const glow=ctx.createRadialGradient(W*a.x,H*.25,0,W*a.x,H*.25,Math.max(W,H)*.75);glow.addColorStop(0,'rgba(255,253,235,'+(a.light*.35)+')');glow.addColorStop(1,'rgba(255,253,235,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
}
export function updateWord(b,x,y,size,opacity=1,interactive=true){
 b.style.left=x+'px';b.style.top=y+'px';b.style.fontSize=size+'px';b.style.opacity=String(clamp(opacity,0,1));b.tabIndex=interactive?0:-1;b.style.pointerEvents=interactive?'auto':'none';b.setAttribute('aria-hidden',String(!interactive));
}
