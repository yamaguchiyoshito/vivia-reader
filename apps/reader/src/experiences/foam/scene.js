// 泡沫: the picture and what it holds (the clock, the playing, the chosen page, where the eye is).
// ./index.js draws what stands around it and is told through onView.
import {createLayout,createMotion,headline,countAt,clockLabel,dayLabel,neighbourInTime} from './model.js';
import {createPainter,cameraFor,pick,PITCH,FAR} from './render.js';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';

export const BAND=1000,WHOLE=90,EACH=1/3,STEP_MS=700,PACE_KEY='vivia-reader:foam-pace';
const HOME=[0,-4,0],NEAR=.055,SHOWN=5;

export function foamScene({wrap,stage,canvas,band},model,{signal,lifecycle,doc,reviewed,href,onView}){
 const view=doc.defaultView,frames=frameScheduler.client('foam',signal,()=>!!active&&!active.aborted);
 const kept=(key,fallback)=>{try{return view.localStorage.getItem(key)??fallback}catch{return fallback}};
 const keep=(key,value)=>{try{view.localStorage.setItem(key,value)}catch{}};
 const state={u:1,playing:false,pace:kept(PACE_KEY,'all')==='each'?'each':'all',chosen:-1};
 const eye={target:[...HOME],turn:0,distance:FAR},goal={target:[...HOME],turn:0,distance:FAR};
 const work=createLayout(model),dim=new Float32Array(model.n).fill(1);
 let active=null,motion=null,painter=null,place=null,frame=0,timer=0,last=0,clock=0,pace=1/60,cost=0,said='',drag=null,observer=null,narrow=null,painted=false;
 const reduced=()=>view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const shownCount=()=>motion?motion.born:countAt(model,state.u);
 function sheetOf(i){
  if(i<0)return null;
  const page=model.pages[i],count=shownCount(),links=model.nb[i].filter(j=>j<count),inside=reviewed.has(page.id);
  return {index:i,title:page.title,href:href(page,inside),inside,
   line:clockLabel(page.created)+' に作成 · '+page.chars.toLocaleString('ja-JP')+'字'+(links.length?' · 膜 '+links.length:' · 膜なし'),
   links:links.slice(0,SHOWN).map(j=>({index:j,title:model.pages[j].title})),more:Math.max(0,links.length-SHOWN)};
 }
 function publish(force){
  const says=headline(model,state.u),at=Math.round(state.u*100),key=[says,at,state.chosen,state.playing,state.pace,narrow,painted].join('|');
  if(!force&&key===said)return;
  said=key;
  const value=Math.round(state.u*BAND),day=model.n?dayLabel(model.pages[Math.max(0,shownCount()-1)].created):'';
  band.value=String(value);
  band.setAttribute('aria-valuetext',day+'、'+says);
  onView({says,at,sheet:sheetOf(state.chosen),playing:state.playing,pace:state.pace,narrow,ready:painted});
 }
 function measure(){
  const box=stage.getBoundingClientRect(),width=Math.round(box.width),height=Math.round(box.height);
  if(width<40||height<40)return false;
  if(!place||place.width!==width||place.height!==height)place={width,height};
  const slim=wrap.getBoundingClientRect().width<620;
  if(slim!==narrow){narrow=slim;wrap.classList.toggle('narrow',slim)}
  return true;
 }
 function aim(){
  const i=state.chosen;
  if(i<0||!motion){goal.target=[...HOME];goal.distance=FAR;return}
  const lens=cameraFor(eye,place.width,place.height).lens;
  goal.target=[motion.at[i*3],motion.at[i*3+1],motion.at[i*3+2]];
  goal.distance=Math.min(FAR,Math.max(120,model.r[i]*lens/(NEAR*Math.min(place.width,place.height))));
 }
 function light(){
  const i=state.chosen;
  if(i<0){dim.fill(1);return}
  dim.fill(.3);dim[i]=1.7;for(const j of model.nb[i])dim[j]=1;
 }
 // The eye goes where it is sent without a bounce.
 function glide(dt){
  const rate=1-Math.exp(-3.4*dt);let far=0;
  for(let a=0;a<3;a++){const d=goal.target[a]-eye.target[a];eye.target[a]+=d*rate;far=Math.max(far,Math.abs(d))}
  const dd=goal.distance-eye.distance,dt2=goal.turn-eye.turn;eye.distance+=dd*rate;eye.turn+=dt2*rate;
  const moving=far>.05||Math.abs(dd)>.2||Math.abs(dt2)>.0008;
  if(!moving){eye.target=[...goal.target];eye.distance=goal.distance;eye.turn=goal.turn}
  return moving;
 }
 // While anything moves the picture is drawn at one pixel a point; at rest it is drawn sharp.
 function paint(busy){
  const ratio=busy?1:Math.min(2,view.devicePixelRatio||1),w=Math.round(place.width*ratio),h=Math.round(place.height*ratio);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const cam=cameraFor(eye,place.width,place.height),drawn=painter.paint(cam,motion,ratio,state.chosen<0?null:dim);
  canvas.dataset.bubbles=String(drawn.bubbles);canvas.dataset.films=String(drawn.films);canvas.dataset.playing=String(state.playing);canvas.dataset.chosen=String(state.chosen);
  canvas.dataset.moving=String(state.playing||!motion.still());
  // Whole or not at all: the foam appears once, when it stands.
  if(!painted){painted=true;canvas.dataset.ready='true'}
 }
 function tick(){
  frame=0;if(!active||active.aborted||!measure())return;
  const now=view.performance.now(),dt=Math.min(.05,Math.max(.001,(now-last)/1000));last=now;
  if(!motion){
   // The resting places are worked out a little each frame; nothing is shown until they stand.
   const until=now+10;while(!work.done&&view.performance.now()<until)work.step(12);
   if(!work.done){frame=frames.request(tick);return}
   motion=createMotion(model,work.pos);motion.jump(state.u);
   try{painter=createPainter(canvas,model)}catch(error){view.console?.warn?.(error);painter=null}
   if(!painter){canvas.dataset.ready='failed';return}
   canvas.dataset.painter=painter.kind;
  }
  let again=false;
  if(state.playing&&!reduced()){
   clock+=dt;pace+=(dt-pace)*.1;
   state.u=Math.min(1,state.u+dt/(state.pace==='each'?Math.max(WHOLE,model.n*EACH):WHOLE));
   motion.advance(state.u,dt,clock);
   if(state.u>=1&&motion.still()){halt(false)}else again=true;
  }else if(!motion.still()){motion.advance(state.u,dt,clock+=dt);again=!motion.still()}
  if(state.chosen>=0)aim();
  if(glide(dt))again=true;
  paint(again);
  cost+=((view.performance.now()-now)-cost)*.1;canvas.dataset.frameMs=cost.toFixed(1);if(state.playing)canvas.dataset.fps=(1/Math.max(pace,1e-3)).toFixed(0);
  publish(false);
  if(again)frame=frames.request(tick);
 }
 function schedule(){if(!frame&&active&&!active.aborted){last=view.performance.now()-16;frame=frames.request(tick)}}
 function halt(redraw=true){
  state.playing=false;if(timer){view.clearTimeout(timer);timer=0}
  publish(true);if(redraw)schedule();
 }
 // With reduced motion it goes a day at a time, at rest.
 function step(){
  timer=0;if(!state.playing)return;
  const next=model.days.find(day=>day.u>state.u+1e-9);
  if(!next){state.u=1;motion?.jump(1);halt();return}
  state.u=next.u;motion?.jump(state.u);publish(true);schedule();timer=view.setTimeout(step,STEP_MS);
 }
 function play(){
  if(state.playing){halt();return}
  if(model.n<2||!motion)return;
  state.playing=true;
  // From the end it starts again before the first page; from elsewhere it goes on from where it stands.
  if(state.u>=1){state.u=0;motion.jump(-1);if(state.chosen>=0)choose(-1)}
  clock=0;pace=1/60;publish(true);
  if(reduced()){schedule();timer=view.setTimeout(step,STEP_MS)}else schedule();
 }
 function seek(u){
  if(state.playing)halt(false);
  state.u=Math.min(1,Math.max(0,u));motion?.jump(state.u<=0?-1:state.u);
  if(state.chosen>=shownCount())state.chosen=-1;
  light();publish(true);schedule();
 }
 function choose(i){
  if(i>=shownCount())i=-1;
  state.chosen=i;light();if(place)aim();
  publish(true);schedule();
 }
 function setPace(){state.pace=state.pace==='each'?'all':'each';keep(PACE_KEY,state.pace);publish(true)}
 // The stage takes the pointer: a press chooses, a sideways drag walks around the pool.
 stage.addEventListener('pointerdown',e=>{if(e.button)return;drag={x:e.clientX,y:e.clientY,turn:goal.turn,moved:false,id:e.pointerId}},{signal});
 stage.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x;
  if(!drag.moved&&Math.abs(dx)<6)return;
  if(!drag.moved){drag.moved=true;try{stage.setPointerCapture(e.pointerId)}catch{}}
  goal.turn=eye.turn=drag.turn-dx*.0055;schedule();
 },{signal});
 const lift=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const was=drag;drag=null;
  if(was.moved||e.type==='pointercancel'||!motion||!place)return;
  if(e.target.closest?.('.foam-card,.vv-legend'))return;
  const box=stage.getBoundingClientRect(),cam=cameraFor(eye,place.width,place.height),hit=pick(cam,motion,model,e.clientX-box.left,e.clientY-box.top,place.width<620?18:14);
  choose(hit);
 };
 stage.addEventListener('pointerup',lift,{signal});stage.addEventListener('pointercancel',lift,{signal});
 // Keys: left and right walk around, up and down go to the page made before or after, Enter
 // chooses the latest page, Escape lets go.
 function key(name){
  if(name==='Escape'&&state.chosen>=0){choose(-1);return 'closed'}
  if(name==='ArrowLeft'||name==='ArrowRight'){goal.turn+=(name==='ArrowLeft'?1:-1)*.22;schedule();return 'turned'}
  if(name==='ArrowUp'||name==='ArrowDown'||name==='Enter'||name===' '){
   const count=shownCount();if(!count)return null;
   choose(state.chosen<0?count-1:neighbourInTime(model,state.chosen,name==='ArrowUp'?-1:name==='ArrowDown'?1:0,count));return 'chose';
  }
  return null;
 }
 band.addEventListener('input',()=>seek(Number(band.value)/BAND),{signal});
 // The keys of the band go by whole days.
 band.addEventListener('keydown',e=>{
  const days=model.days,at=days.findIndex(day=>day.u>=state.u-1e-9),by={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-7,PageUp:7}[e.key];
  const to=e.key==='Home'?-1:e.key==='End'?days.length-1:by?Math.max(-1,Math.min(days.length-1,(at<0?days.length-1:at)+by)):null;
  if(to===null)return;
  e.preventDefault();e.stopPropagation();seek(to<0?0:to===days.length-1?1:days[to].u);
 },{signal});
 lifecycle.onActivate(activeSignal=>{
  active=activeSignal;observer=new view.ResizeObserver(()=>schedule());observer.observe(stage);
  activeSignal.addEventListener('abort',()=>{if(state.playing)halt(false);observer?.disconnect();observer=null;frames.cancelAll();frame=0;active=null},{once:true});
  schedule();
 });
 signal?.addEventListener('abort',()=>{painter?.lose()},{once:true});
 measure();publish(true);
 return {choose,play,seek,setPace,key,schedule,get motion(){return motion},get eye(){return eye}};
}
