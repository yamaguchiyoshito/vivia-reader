import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {FOG} from './volume-model.js?v=situated2';
import {createVolumeRenderer} from './volume-renderer.js?v=situated2';

export function createFogRenderer(canvas,field,signal,memory,policy,onFrame=()=>{}){
  const reduced=matchMedia('(prefers-reduced-motion:reduce)'),frames=frameScheduler.client('fog',signal);
  let visible=false,level=field.clientWidth<=540?1:0,pending=0,last=null,painted=null,intervals=[],windowStart=null,count=0;
  let renderer;
  function staticChanged(){queueMicrotask(()=>{if(!signal.aborted&&renderer){sync();resize()}})}
  renderer=createVolumeRenderer(canvas,memory.seed,staticChanged);
  const allowed=()=>!signal.aborted&&visible&&!document.hidden&&!reduced.matches&&policy.state.enabled&&!policy.state.settingsOpen&&renderer.mode==='webgl2';
  function notify(){onFrame({timeMs:memory.activeTimeMs,width:field.clientWidth,height:field.clientHeight,volume:renderer.volume,moving:allowed()})}
  function paint(){
    renderer.draw(memory.activeTimeMs/1000,field.clientWidth,field.clientHeight,FOG.levels[level]);
    renderer.canvas.dataset.fogTime=String(Math.round(memory.activeTimeMs));
    renderer.canvas.dataset.fogFrame=String(++count);notify();
  }
  function assess(now){
    if(windowStart===null)windowStart=now;
    if(now-windowStart<5000)return;
    const sorted=intervals.toSorted((a,b)=>a-b),p90=sorted[Math.floor((sorted.length-1)*.9)];
    if(p90>1.6*1000/FOG.levels[level].fps){if(level<2)level++;else renderer.fallback()}
    intervals=[];windowStart=now;
  }
  function loop(now){
    pending=0;if(!allowed()){last=null;return}
    if(last!==null)memory.activeTimeMs+=Math.max(0,now-last);last=now;
    if(painted===null||now-painted>=1000/FOG.levels[level].fps-2){
      if(painted!==null)intervals.push(now-painted);
      paint();painted=now;assess(now);
    }
    if(allowed())pending=frames.request(loop);
  }
  function sync(){
    if(!allowed()){
      if(pending)frames.cancel(pending);
      pending=0;last=null;painted=null;intervals=[];windowStart=null;if(!signal.aborted)notify();return;
    }
    if(!pending){notify();pending=frames.request(loop)}
  }
  function resize(){if(!signal.aborted&&field.clientWidth&&field.clientHeight)paint()}
  const ro=new ResizeObserver(resize);ro.observe(field);
  const io=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync()});io.observe(field);
  document.addEventListener('visibilitychange',sync,{signal});reduced.addEventListener('change',sync,{signal});
  window.addEventListener('pagehide',()=>{visible=false;sync()},{signal});
  window.addEventListener('pageshow',()=>{visible=field.getBoundingClientRect().bottom>0;sync()},{signal});
  const unsubscribe=policy.subscribe(sync);
  signal.addEventListener('abort',()=>{ro.disconnect();io.disconnect();unsubscribe();frames.cancelAll();renderer.dispose()},{once:true});
  resize();
}
