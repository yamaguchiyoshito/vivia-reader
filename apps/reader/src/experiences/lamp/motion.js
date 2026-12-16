import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {sampleRoom} from './model.js?v=lamp3';
import {sampleLightscape,AMBIENT_INTERVAL} from './lightscape.js?v=lamp3';
// One wake for all lights; the city cadence is capped at 18 Hz, article edges retain shared RAF.
export function mountLampClock(scene,world,lightscape,memory,signal,policy,paint){
  const reduced=matchMedia('(prefers-reduced-motion:reduce)'),frames=frameScheduler.client('lamp',signal);
  let visible=false,started=null,wake=null,frame=0,rendered=0,states=null;
  const allowed=()=>!signal.aborted&&visible&&!document.hidden&&!reduced.matches&&policy.state.enabled&&!policy.state.settingsOpen;
  const time=()=>memory.activeMs+(started===null?0:Math.max(0,performance.now()-started));
  function cancel(){
    if(wake!==null)clearTimeout(wake);wake=null;
    if(frame)frames.cancel(frame);frame=0;
  }
  function render(){
    const t=time();states=new Map(world.rooms.map(r=>[r.id,sampleRoom(r,t)]));
    const ambient=sampleLightscape(lightscape,t,world.buildings);
    paint(states,scene.clientWidth,scene.clientHeight,ambient);
    scene.dataset.lampAmbientSample=ambient.beacons.map(b=>Math.round(b.level*100)).join(',')+'|'+ambient.traffic.map(p=>p.visible?Math.round(p.x*10)+':'+Math.round(p.z*10):'-').join(',');
    scene.dataset.lampTime=String(Math.round(t));scene.dataset.lampFrame=String(++rendered);
    scene.dataset.lampMoving=String(allowed());scene.dataset.lampTransition=String([...states.values()].some(s=>s.transitioning));
    return {t,states,ambient};
  }
  function run(){
    cancel();if(signal.aborted)return;
    const {t,states,ambient}=render();if(!allowed())return;
    if([...states.values()].some(s=>s.transitioning)){frame=frames.request(run);return}
    const next=Math.min(ambient.nextEventMs,...[...states.values()].map(s=>s.nextEventMs),ambient.moving?t+AMBIENT_INTERVAL:Infinity);
    wake=setTimeout(()=>{wake=null;if(allowed())frame=frames.request(run)},Math.max(1,Math.ceil(next-t)));
  }
  function sync(){
    if(signal.aborted)return;
    if(allowed()){if(started===null)started=performance.now();run()}
    else{if(started!==null){memory.activeMs=time();started=null}cancel();render()}
  }
  const ro=new ResizeObserver(()=>{if(!signal.aborted)render()});ro.observe(scene);
  const io=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync()});io.observe(scene);
  document.addEventListener('visibilitychange',sync,{signal});reduced.addEventListener('change',sync,{signal});
  window.addEventListener('pagehide',()=>{visible=false;sync()},{signal});
  window.addEventListener('pageshow',()=>{visible=scene.getBoundingClientRect().bottom>0;sync()},{signal});
  const unsubscribe=policy.subscribe(sync);
  signal.addEventListener('abort',()=>{if(started!==null){memory.activeMs=time();started=null}cancel();ro.disconnect();io.disconnect();unsubscribe();frames.cancelAll()},{once:true});
  sync();
  return {refresh:()=>{if(!signal.aborted)render()}};
}
