// 覆字: the surface, the band of days, playing, and what is chosen. index.js draws the parts around
// them. What changes with every frame (the line of numbers, the band, the play button) is written
// straight into its element; the sheet, the list of words and the settings are told to React.
import {layout,moduleFor,front,pick,trends,weekly,dayLabel,countAt,posOf,TREND_LABEL} from './model.js';
import {drawWriting,drawBand,createStrips,PALETTE,TONES,tonesFor,SERIES,PASS_ORDER} from './render.js';
import {sourceURL} from '../../data/articles.js';
import {frameScheduler} from '../../runtime/animation/frames.js';

// What the reader may set, as in 雨景: three sizes of the writing and three speeds of playing.
export const SIZES=[['小さめ',.75],['ふつう',1],['大きめ',1.4]],SPEEDS=[['ゆっくり',48,1100],['ふつう',24,700],['速め',12,450]];
const SIZE_KEY='vivia-reader:traces-size',SPEED_KEY='vivia-reader:traces-speed',REPEAT_KEY='vivia-reader:traces-repeat',REPEAT_REST_MS=1600;
export const NAME='覆字';
const MAX_ZOOM=8,TONE_KEY='vivia-reader:traces-tone',SUB=200,SETTLE_MS=220,STRIPS_UNTIL=1.3;
export function tracesScene({scene,stage,canvas,band,time,sum,first,last,toneButton,playButton,repeatButton,gear,setup},model,{signal,lifecycle,doc,tell,fullscreen}){
 const view=doc.defaultView;
 // What React shows, as the scene last told it.
 let listOpen=false,setupOpen=false,sheetShown=false,told=0;
 const kept=key=>{try{const v=view.localStorage.getItem(key);return v==='0'||v==='2'?Number(v):1}catch{return 1}};
 const stored=()=>{try{return view.localStorage.getItem(TONE_KEY)}catch{return null}};
 // `at` is a count of writes between two days, set while the writing is played and kept when it is halted.
 const state={day:Math.max(0,model.days-1),zoom:1,x:0,y:0,only:-1,chosen:-1,tone:TONES.some(([id])=>id===stored())?stored():'layers',at:null,playing:false,moving:false,size:kept(SIZE_KEY),speed:kept(SPEED_KEY),repeat:false};
 try{state.repeat=view.localStorage.getItem(REPEAT_KEY)==='1'}catch{}
 const frames=frameScheduler.client('traces',signal,()=>!!active&&!active.aborted);
 let active=null,place=null,trend=trends(model),frame=0,observer=null,settle=0;
 const strips=createStrips(doc);
 // The band counts SUB steps to a day, so that the writing can stand between two days.
 const pos=()=>state.at==null?state.day+1:posOf(model,state.at),showTime=()=>{time.value=String(Math.round(pos()*SUB))};
 time.max=String(model.days*SUB);time.dataset.days=String(model.days);showTime();time.disabled=model.days<2;
 first.textContent=dayLabel(model.first).slice(5).replace('-','/');
 last.textContent=dayLabel(model.first+model.days-1).slice(5).replace('-','/');
 // The tone kept from another time of day may not be offered now; 重ね stands in for it.
 const tone=()=>tonesFor(appearance()).some(([id])=>id===state.tone)?state.tone:'layers';
 const exact=()=>state.at==null?model.ends[state.day]??0:state.at,count=()=>Math.round(exact());
 const dayOf=n=>{let d=0;while(d<model.days-1&&model.ends[d]<n)d++;return d};
 const appearance=()=>doc.documentElement.dataset.appearance==='dark'?'dark':'light';
 const font=()=>view.getComputedStyle(scene).getPropertyValue('--vv-serif').trim()||'"Yu Mincho","Hiragino Mincho ProN","Noto Serif CJK JP",serif';
 function clampView(){
  state.zoom=Math.max(1,Math.min(MAX_ZOOM,state.zoom));
  if(!place)return;
  state.x=Math.max(place.width*(1-state.zoom),Math.min(0,state.x));state.y=Math.max(place.height*(1-state.zoom),Math.min(0,state.y));
 }
 function measure(){
  const box=stage.getBoundingClientRect(),width=Math.round(box.width),height=Math.round(box.height);
  if(width<40||height<40)return false;
  if(!place||place.width!==width||place.height!==height||place.size!==state.size){place=layout(model,width,height,moduleFor(width)*SIZES[state.size][1]);place.size=state.size;state.zoom=1;state.x=state.y=0;state.chosen=-1;if(sheetShown){sheetShown=false;tell({sheet:{shown:false}})}}
  return true;
 }
 function summary(){
  const n=count(),passes=place?front(place,n).passes:0,date=dayLabel(model.first+state.day);
  // A narrow head has four icons beside it, so it says the same in fewer words.
  sum.textContent=place&&place.width<520?n.toLocaleString('ja-JP')+'回 · 面を '+passes.toFixed(1)+'回 · '+date.slice(5).replace('-','/'):model.words.length+'の言葉を '+n.toLocaleString('ja-JP')+'回 · 面を '+passes.toFixed(1)+'回 覆いました · '+date;
  time.setAttribute('aria-valuetext',date+'、'+n+'回');
  canvas.setAttribute('aria-label',NAME+'。'+model.words.length+'の言葉を'+n+'回、書いた順に重ねた面。言葉の一覧から同じ内容を読めます。');
 }
 function draw(){
  if(!active||active.aborted||!measure())return;
  // While it is played the surface is drawn at one pixel per CSS pixel: the frames matter more than the edges.
  const moving=state.playing||state.moving,ratio=moving?1:Math.min(2,view.devicePixelRatio||1),look=appearance();
  if(canvas.width!==Math.round(place.width*ratio)||canvas.height!==Math.round(place.height*ratio)){canvas.width=Math.round(place.width*ratio);canvas.height=Math.round(place.height*ratio)}
  stage.style.setProperty('--traces-ground',PALETTE[look].ground);
  clampView();
  const started=view.performance.now();
  // Moving, seen whole, it is laid from rows drawn once; near, or with one word picked out, mark by mark.
  const laid=moving&&state.only<0&&state.zoom<=STRIPS_UNTIL;
  if(laid)strips.draw(canvas.getContext('2d'),model,place,exact(),trend,{view:state,appearance:look,font:font(),tone:tone()});
  else drawWriting(canvas.getContext('2d'),model,place,count(),trend,{view:state,ratio,appearance:look,font:font(),only:state.only,chosen:state.chosen,tone:tone(),quick:moving,document:doc});
  canvas.dataset.laid=String(laid);
  const width=band.clientWidth,height=band.clientHeight;
  if(width>0){band.width=Math.round(width*ratio);band.height=Math.round(height*ratio);drawBand(band.getContext('2d'),model,pos(),width,height,ratio,look)}
  summary();
  // Whole or not at all: the surface appears once, when the first drawing is done.
  canvas.dataset.ready='true';canvas.dataset.writes=String(count());canvas.dataset.tone=tone();canvas.dataset.drawMs=(view.performance.now()-started).toFixed(1);
 }
 function schedule(){if(!frame)frame=frames.request(()=>{frame=0;draw();if(!state.playing&&!state.moving)warm()})}
 // Standing still, the rows a moving frame here would need are made ready a little at a time, so
 // that playing and dragging start without a held frame.
 let warming=0;
 function warm(){
  if(warming||!place||!active||state.only>=0||state.zoom>STRIPS_UNTIL||model.days<2)return;
  warming=frames.request(()=>{
   warming=0;if(!active||active.aborted||state.playing||state.moving||!place)return;
   if(!strips.warm(model,place,exact(),trend,{view:state,appearance:appearance(),font:font(),tone:tone()}))warm();
  });
 }
 // A page as a link: into 試読 when it has been reviewed, out to its source otherwise.
 function link(page){
  return model.reviewed.has(page.id)?{href:'#shidoku/'+page.id,text:page.title}:{href:sourceURL(page.title),text:page.title+' ↗',out:true};
 }
 function showWrite(i){
  if(i>=0&&setupOpen)showSettings(false);
  state.chosen=i;sheetShown=i>=0;
  if(i<0){tell({sheet:{n:++told,shown:false,data:null}});schedule();return}
  const w=model.word[i],page=model.pages[model.page[i]],inPage=page.order.reduce((n,x)=>n+(x===w),0);
  listOpen=false;
  tell({sheet:{n:++told,shown:true,data:{word:model.words[w],trend:TREND_LABEL[trend[w]],weekly:'7日ごとに '+weekly(model,w,state.day).join('、')+' 回',page:link(page),where:dayLabel(page.day)+' · このページで '+inPage+'回'}},list:{shown:false}});
  schedule();
 }
 function fillList(){
  const totals=new Array(model.words.length).fill(0),n=count();
  for(let i=0;i<n;i++)totals[model.word[i]]++;
  const rows=model.words.map((word,w)=>({word,trend:TREND_LABEL[trend[w]],total:totals[w].toLocaleString('ja-JP')+'回'}));
  let pages=[],more=0;
  if(state.only>=0){
   // The same writing as a list: the pages that write the chosen word, newest first.
   const written=model.pages.filter(page=>page.day-model.first<=state.day&&page.order.includes(state.only)).reverse();
   pages=written.slice(0,60).map(link);more=Math.max(0,written.length-60);
  }
  tell({list:{n:++told,shown:true,data:{only:state.only,rows,pages,more}}});
 }
 function toggleList(){
  listOpen=!listOpen;
  if(listOpen){showWrite(-1);fillList()}else tell({list:{shown:false}});
 }
 function only(w){state.only=state.only===w?-1:w;fillList();schedule()}
 const surface=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left-state.x)/state.zoom,y:(e.clientY-r.top-state.y)/state.zoom,sx:e.clientX-r.left,sy:e.clientY-r.top}};
 function zoomAt(factor,sx,sy){
  const before=state.zoom;state.zoom=Math.max(1,Math.min(MAX_ZOOM,state.zoom*factor));
  const k=state.zoom/before;state.x=sx-(sx-state.x)*k;state.y=sy-(sy-state.y)*k;clampView();schedule();
 }
 const pointers=new Map();let drag=null,pinch=0;
 canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);
  if(pointers.size===1)drag={x:e.clientX,y:e.clientY,vx:state.x,vy:state.y,moved:false};
  else{drag=null;const [a,b]=[...pointers.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y)}
 });
 canvas.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===2){
   const [a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y),r=canvas.getBoundingClientRect();
   if(pinch>0)zoomAt(d/pinch,(a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top);pinch=d;return;
  }
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;
  if(drag.moved&&state.zoom>1){state.x=drag.vx+dx;state.y=drag.vy+dy;clampView();schedule()}
 });
 const release=e=>{
  const had=pointers.delete(e.pointerId);
  if(had&&drag&&!drag.moved&&e.type==='pointerup'&&place){const p=surface(e);showWrite(pick(place,count(),p.x,p.y))}
  if(!pointers.size)drag=null;pinch=0;
 };
 canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);
 // The wheel moves the page; with Ctrl or ⌘, or in full screen, it draws the surface nearer.
 canvas.addEventListener('wheel',e=>{
  if(!(e.ctrlKey||e.metaKey||scene.classList.contains('big')))return;
  e.preventDefault();const p=surface(e);zoomAt(e.deltaY<0?1.18:1/1.18,p.sx,p.sy);
 },{passive:false});
 canvas.addEventListener('dblclick',e=>{const p=surface(e);if(state.zoom>1){state.zoom=1;state.x=state.y=0;schedule()}else zoomAt(4,p.sx,p.sy)});
 canvas.addEventListener('keydown',e=>{
  const step=40,keys={ArrowLeft:[step,0],ArrowRight:[-step,0],ArrowUp:[0,step],ArrowDown:[0,-step]};
  if(e.key==='+'||e.key==='='){zoomAt(1.4,place.width/2,place.height/2);e.preventDefault()}
  else if(e.key==='-'){zoomAt(1/1.4,place.width/2,place.height/2);e.preventDefault()}
  else if(e.key==='0'||e.key==='Escape'){if(e.key==='Escape'&&state.chosen>=0)showWrite(-1);else{state.zoom=1;state.x=state.y=0;schedule()}}
  else if(keys[e.key]&&state.zoom>1){state.x+=keys[e.key][0];state.y+=keys[e.key][1];clampView();schedule();e.preventDefault()}
 });
 function showTone(){
  const now=tone(),[,label]=TONES.find(([id])=>id===now),look=appearance();
  const names=now==='layers'?PASS_ORDER[look].slice(0,3):[now,now,now],depth=now==='layers'?['steady','steady','steady']:['rise','steady','fall'];
  toneButton.querySelectorAll('i').forEach((bar,i)=>{bar.style.background='rgb('+SERIES[names[i]][look][depth[i]]+')'});
  toneButton.setAttribute('aria-label','色味: '+label+'。押すと替わります');toneButton.title='色味: '+label;
 }
 toneButton.onclick=()=>{
  const offered=tonesFor(appearance());state.tone=offered[(offered.findIndex(([id])=>id===tone())+1)%offered.length][0];
  try{view.localStorage.setItem(TONE_KEY,state.tone)}catch{}
  showTone();schedule();
 };
 // Playing: the writing goes on one write after another, so that the front is seen to cover what
 // is under it. With reduced motion it goes one whole day at a time.
 let playFrame=0,playTimer=0,playLast=0;
 const reduced=()=>view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function showPlay(){playButton.setAttribute('aria-pressed',String(state.playing));playButton.setAttribute('aria-label',state.playing?'止める':'再生');playButton.title=state.playing?'止める':'再生'}
 function follow(){
  const day=dayOf(count());
  if(day!==state.day){state.day=day;trend=trends(model,day);if(listOpen)fillList()}
  showTime();
 }
 function halt(){
  state.playing=false;if(playFrame){frames.cancel(playFrame);playFrame=0}if(playTimer){view.clearTimeout(playTimer);playTimer=0}
  if(state.at!=null&&state.at>=model.total){state.at=null;state.day=Math.max(0,model.days-1)}
  showPlay();schedule();
 }
 function tick(){
  playFrame=0;if(!state.playing||!active||active.aborted)return;
  const now=view.performance.now(),passed=Math.min(.25,(now-playLast)/1000);playLast=now;
  state.at=Math.min(model.total,state.at+model.total/SPEEDS[state.speed][1]*passed);follow();
  draw();
  if(state.at>=model.total){
   // Repeating, the whole writing rests a moment and is then written again from the first write.
   if(state.repeat){playTimer=view.setTimeout(()=>{playTimer=0;if(!state.playing)return;state.at=0;follow();playLast=view.performance.now();playFrame=frames.request(tick)},REPEAT_REST_MS);return}
   state.day=Math.max(0,model.days-1);halt();showTime();schedule();return;
  }
  playFrame=frames.request(tick);
 }
 function step(){
  playTimer=0;if(!state.playing)return;
  if(state.day>=model.days-1){if(!state.repeat){halt();return}state.day=-1}
  const rest=state.day+1>=model.days-1&&state.repeat?REPEAT_REST_MS:0;state.day++;trend=trends(model,state.day);showTime();if(listOpen)fillList();schedule();
  playTimer=view.setTimeout(step,Math.max(rest,SPEEDS[state.speed][2]));
 }
 function play(){
  if(state.playing){halt();return}
  if(model.days<2||!active)return;
  showWrite(-1);state.playing=true;showPlay();
  if(reduced()){state.at=null;if(state.day>=model.days-1)state.day=0;trend=trends(model,state.day);showTime();schedule();playTimer=view.setTimeout(step,SPEEDS[state.speed][2]);return}
  // From the end it starts again at the first write; from elsewhere it goes on from where it stands.
  if(count()>=model.total)state.at=0;else if(state.at==null)state.at=count();
  follow();playLast=view.performance.now();playFrame=frames.request(tick);
 }
 // Repeat is one more icon beside playing. It only says what a playing the reader started does at
 // the end; it never starts one.
 const showRepeat=()=>repeatButton.setAttribute('aria-pressed',String(state.repeat));
 repeatButton.onclick=()=>{state.repeat=!state.repeat;try{view.localStorage.setItem(REPEAT_KEY,state.repeat?'1':'0')}catch{}showRepeat()};
 repeatButton.disabled=model.days<2;showRepeat();
 playButton.onclick=play;playButton.disabled=model.days<2;
 // Dragged, the band moves the writing the same way playing does: between two days it stands part
 // of the way through the later one. Let go, it is drawn sharp where it stands. With reduced motion
 // it goes by whole days.
 function rest(){settle=0;if(state.moving){state.moving=false;schedule()}}
 time.addEventListener('input',()=>{
  if(state.playing)halt();
  let at=Number(time.value)/SUB;
  if(reduced()){at=Math.max(1,Math.round(at));time.value=String(at*SUB)}
  if(Number.isInteger(at)&&at>=1){state.at=null;state.day=at-1}
  else{state.at=countAt(model,at);state.day=dayOf(count());state.moving=true;if(settle)view.clearTimeout(settle);settle=view.setTimeout(rest,SETTLE_MS)}
  trend=trends(model,state.day);
  if(state.chosen>=count())showWrite(-1);else if(state.chosen>=0)showWrite(state.chosen);
  if(listOpen)fillList();schedule();
 });
 // The keys go by whole days, as before.
 time.addEventListener('keydown',e=>{
  const by={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-7,PageUp:7}[e.key],to=e.key==='Home'?1:e.key==='End'?model.days:by?Math.max(1,Math.min(model.days,(by<0?Math.ceil(pos()):Math.floor(pos()))+by)):0;
  if(!to)return;
  e.preventDefault();time.value=String(to*SUB);time.dispatchEvent(new view.Event('input',{bubbles:true}));
 });
 // The settings open beside their icon: the size of the writing and the speed of playing.
 const settings=()=>({size:state.size,speed:state.speed});
 function option(label,i){
  if(label==='文字'){state.size=i;try{view.localStorage.setItem(SIZE_KEY,String(i))}catch{}showWrite(-1);schedule()}
  else{state.speed=i;try{view.localStorage.setItem(SPEED_KEY,String(i))}catch{}}
  tell({setup:{n:++told,shown:true,data:settings()}});
  setup.querySelector('[aria-label="'+label+'"] [aria-pressed=true]')?.focus();
 }
 function showSettings(open){
  setupOpen=open;
  if(open){sheetShown=false;state.chosen=-1;tell({setup:{n:++told,shown:true,data:settings()},sheet:{shown:false}});schedule()}
  else tell({setup:{shown:false}});
 }
 scene.addEventListener('keydown',e=>{if(e.key==='Escape'&&setupOpen){showSettings(false);gear.focus();e.stopPropagation()}},true);
 scene.addEventListener('pointerdown',e=>{if(setupOpen&&!setup.contains(e.target)&&!gear.contains(e.target))showSettings(false)},true);
 showTone();showPlay();
 fullscreen(schedule);
 summary();
 lifecycle.onActivate(activeSignal=>{
  active=activeSignal;observer=new view.ResizeObserver(schedule);observer.observe(stage);
  const look=new view.MutationObserver(()=>{showTone();schedule()});look.observe(doc.documentElement,{attributes:true,attributeFilter:['data-appearance']});
  activeSignal.addEventListener('abort',()=>{halt();if(settle){view.clearTimeout(settle);settle=0}state.moving=false;warming=0;strips.clear();observer?.disconnect();observer=null;look.disconnect();frames.cancelAll();frame=0;active=null},{once:true});
  schedule();
 });
 return {showWrite,toggleList,only,option,toggleSettings:()=>showSettings(!setupOpen)};
}
