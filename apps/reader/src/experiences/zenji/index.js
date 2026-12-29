import {surfaceModel,gridFor,pageAt,createSea,createRun,pitches,shapeOf,rootAt,beatAt,SILENCE,dayLabel,clockLabel,DAY} from './model.js?v=zenji3';
import {createSurface,drawSurface,drawBand,groundCSS,LAG} from './render.js?v=zenji3';
import {createSound} from './sound.js?v=zenji3';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {STYLE} from './style.js?v=zenji3';

const NAME='全字',SUB=48,POINTS=360,SOUND_KEY='vivia-reader:zenji-sound',PACE_KEY='vivia-reader:zenji-pace',STEP_MS=700,MOST_STRIKES=40;
export function mountZenji(panel,{book,catalog},{signal,lifecycle}){
 const doc=panel.ownerDocument,view=doc.defaultView,model=surfaceModel(book),reviewed=new Set((catalog??[]).map(entry=>entry.id)),pitch=pitches(model);
 const el=(tag,cls='',text='')=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const host=el('div'),root=host.attachShadow({mode:'open'}),style=el('style','',STYLE),scene=el('section','zenji');
 scene.innerHTML=`<header class="zenji-head"><h2>${NAME}</h2><p data-sum></p><button class="zenji-icon zenji-pace" type="button" data-pace aria-pressed="false"><svg viewBox="0 0 18 18" aria-hidden="true"><path data-all d="M4 5l4 4-4 4M10 5l4 4-4 4"/><path data-day d="M7 5l4 4-4 4"/></svg></button><button class="zenji-icon zenji-sound" type="button" data-sound aria-pressed="true"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 7.2h2.6L9 4.4v9.2L5.6 10.8H3z"/><path data-on d="M11.6 6.6a3.4 3.4 0 010 4.8M13.6 4.8a6 6 0 010 8.4"/><path data-off d="M12 7l3.4 4M15.4 7L12 11"/></svg></button></header>
 <div class="zenji-stage"><canvas data-ready="false" tabindex="0" role="img"></canvas><div class="zenji-sheet" role="status" hidden></div></div>
 <p class="zenji-plate"><b>${NAME}</b><span>一字が一画素、一ページが一打。</span><span data-plate></span></p>
 <div class="zenji-time"><button class="zenji-icon zenji-play" type="button" data-play aria-label="再生" title="再生" aria-pressed="false"><svg viewBox="0 0 18 18" aria-hidden="true"><path data-go d="M6 4l8 5-8 5z"/><path data-halt d="M6 4v10M12 4v10"/></svg></button><span data-first></span><div class="zenji-band"><canvas aria-hidden="true"></canvas><input type="range" min="0" step="1" aria-label="ここまで書いたところ"></div><span data-last></span></div>
 <p class="zenji-note">書いた字を、ページを作った順に一字一画素で並べています。明るい字は題名、白い字はあとの日に足した行です。白い字がページのどこにあるかは記録に無いので、ページの終わりに置いています。再生すると、ページを作るたびに書いている縁がうねり、丸い音が一つ鳴ります。長いページほど低い音です。ページが続くと一打は小さくなり、低い音が続きます。色と音の高さの並びそのものに意味はありません。面を押すと、そこを書いたページを開けます。数えたのは ${dayLabel(model.asOf)} 時点の本文です。</p>`;
 root.append(style,scene);panel.replaceChildren(host);
 const $=q=>scene.querySelector(q),stage=$('.zenji-stage'),canvas=$('.zenji-stage canvas'),sheet=$('.zenji-sheet'),time=$('.zenji-band input'),band=$('.zenji-band canvas');
 const kept=(key,fallback)=>{try{return view.localStorage.getItem(key)??fallback}catch{return fallback}};
 const keep=(key,value)=>{try{view.localStorage.setItem(key,value)}catch{}};
 // The first press plays the whole month in a minute; the other pace is a day in a minute.
 const begin=model.first-1800,end=model.last+1,PACES={all:Math.max(1,(end-begin)/60),day:DAY/60};
 const dayStart=model.firstDay*DAY-9*3600;
 const state={time:end,playing:false,pace:kept(PACE_KEY,'all')==='day'?'day':'all',chosen:-1};
 const frames=frameScheduler.client('zenji',signal,()=>!!active&&!active.aborted);
 const sound=createSound(view);sound.set(kept(SOUND_KEY,'on')!=='off');
 let active=null,place=null,surface=null,frame=0,observer=null,sea=null,run=createRun(),history=[],clock=0,last=0,timer=0,pace=0,cost=0,beaten=null;
 const reduced=()=>view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const dark=()=>doc.documentElement.dataset.appearance==='dark';
 time.max=String(model.days*SUB);time.dataset.days=String(model.days);time.disabled=model.pages.length<2;
 $('[data-first]').textContent=dayLabel(model.first).slice(5).replace('-','/');
 $('[data-last]').textContent=dayLabel(model.last).slice(5).replace('-','/');
 const showTime=()=>{time.value=String(Math.max(0,Math.min(model.days*SUB,Math.round((state.time-dayStart)/DAY*SUB))))};
 const freshSea=()=>createSea(POINTS,state.pace==='day'?{speed:40,spread:6,decay:4}:{speed:75,spread:9,decay:3});
 function measure(){
  const box=stage.getBoundingClientRect(),width=Math.round(box.width),height=Math.round(box.height);
  if(width<40||height<40)return false;
  if(!place||place.width!==width||place.height!==height){
   place={width,height};surface=createSurface(doc,model,gridFor(model.total,width,height));surface.jump(state.time,1e-9);sea?.rest();history=[];showPage(-1);
  }
  return true;
 }
 function summary(){
  const n=surface?surface.written:model.total,pages=model.pages.filter(page=>page.created<=state.time).length,date=dayLabel(Math.min(Math.max(state.time,model.first),model.last));
  const chars=n.toLocaleString('ja-JP')+'字',count=pages.toLocaleString('ja-JP')+'ページ';
  $('[data-sum]').textContent=place&&place.width<520?chars+' · '+count+' · '+date.slice(5).replace('-','/'):chars+' · '+count+' · '+date;
  $('[data-plate]').textContent=(state.playing?clockLabel(Math.min(state.time,model.last)):date)+' · '+(surface?'一字 '+surface.grid.scale.toFixed(2)+' 画素':'');
  time.setAttribute('aria-valuetext',date+'、'+chars);
  canvas.setAttribute('aria-label',NAME+'。'+count+'、'+chars+'を、作った順に一字一画素で並べた面。'+'面を押すと、そこを書いたページを開けます。');
 }
 function draw(){
  if(!active||active.aborted||!measure())return;
  const moving=state.playing&&!reduced(),ratio=moving?1:Math.min(2,view.devicePixelRatio||1);
  if(canvas.width!==Math.round(place.width*ratio)||canvas.height!==Math.round(place.height*ratio)){canvas.width=Math.round(place.width*ratio);canvas.height=Math.round(place.height*ratio)}
  stage.style.setProperty('--zenji-ground',groundCSS);
  const back=history.length?history[Math.max(0,history.length-1-Math.round(LAG/Math.max(pace,1/120)))]:null;
  drawSurface(canvas.getContext('2d'),surface,{width:place.width,height:place.height,ratio,sea:moving?sea:null,late:back});
  const width=band.clientWidth,height=band.clientHeight,sharp=Math.min(2,view.devicePixelRatio||1);
  if(width>0){band.width=Math.round(width*sharp);band.height=Math.round(height*sharp);drawBand(band.getContext('2d'),model,(state.time-model.first)/Math.max(1,model.last-model.first),width,height,sharp,dark())}
  summary();
  // Whole or not at all: the surface appears once, when it is laid.
  canvas.dataset.ready='true';canvas.dataset.written=String(surface.written);canvas.dataset.playing=String(state.playing);
 }
 function schedule(){if(!frame)frame=frames.request(()=>{frame=0;draw()})}
 function link(page){
  const a=el('a');
  if(reviewed.has(page.id)){a.href='#shidoku/'+page.id;a.textContent=page.title}
  else{a.href=sourceURL(page.title);a.target='_blank';a.rel='noopener noreferrer';a.textContent=page.title+' ↗'}
  return a;
 }
 function showPage(i){
  state.chosen=i;sheet.replaceChildren();sheet.hidden=i<0;
  if(i<0)return;
  const page=model.pages[i],shut=el('button','zenji-icon zenji-close');shut.type='button';shut.setAttribute('aria-label','閉じる');shut.title='閉じる';
  shut.innerHTML='<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 5l8 8M13 5l-8 8"/></svg>';shut.onclick=()=>{showPage(-1);canvas.focus()};
  const title=el('p','zenji-title');title.append(link(page));
  sheet.append(shut,title,el('p','',clockLabel(page.created)+' に作成 · '+page.chars.toLocaleString('ja-JP')+'字'));
  if(page.later)sheet.append(el('p','','あとの日に足した行があります。'));
 }
 canvas.addEventListener('click',e=>{
  if(!place||!surface)return;
  const box=canvas.getBoundingClientRect(),{cols,scale}=surface.grid,index=Math.floor((e.clientY-box.top)/scale)*cols+Math.floor((e.clientX-box.left)/scale);
  showPage(index<surface.front?pageAt(model,index):-1);
 });
 canvas.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&state.chosen>=0){showPage(-1);e.stopPropagation()}
  else if(e.key===' '||e.key==='Enter'){e.preventDefault();play()}
 });
 const playButton=$('[data-play]'),soundButton=$('[data-sound]'),paceButton=$('[data-pace]');
 function showPlay(){playButton.setAttribute('aria-pressed',String(state.playing));playButton.setAttribute('aria-label',state.playing?'止める':'再生');playButton.title=state.playing?'止める':'再生'}
 function showSound(){
  const text=!sound.available?'音: この端末では鳴りません':sound.on?'音: 入。押すと切ります':'音: 切。押すと入れます';
  soundButton.setAttribute('aria-pressed',String(sound.on&&sound.available));soundButton.setAttribute('aria-label',text);soundButton.title=text;soundButton.disabled=!sound.available;
 }
 function showPace(){
  const text=state.pace==='day'?'速さ: 一日を一分で。押すと全体を一分で':'速さ: 全体を一分で。押すと一日を一分で';
  paceButton.setAttribute('aria-pressed',String(state.pace==='day'));paceButton.setAttribute('aria-label',text);paceButton.title=text;
 }
 soundButton.onclick=()=>{sound.set(!sound.on);keep(SOUND_KEY,sound.on?'on':'off');if(state.playing)sound.wake();showSound()};
 paceButton.onclick=()=>{state.pace=state.pace==='day'?'all':'day';keep(PACE_KEY,state.pace);sea=freshSea();history=[];run.rest();showPace()};
 // Halted, the surface is laid at rest where it stands and drawn sharp.
 function halt(){
  const was=state.playing;state.playing=false;
  if(frame){frames.cancel(frame);frame=0}if(timer){view.clearTimeout(timer);timer=0}
  sound.hold(0);beaten=null;run.rest();sea?.rest();history=[];
  if(was&&surface)surface.jump(state.time,1e-9);
  showPlay();showTime();schedule();
 }
 function tick(){
  frame=0;if(!state.playing||!active||active.aborted||!measure())return;
  const now=view.performance.now(),dt=Math.min(.05,Math.max(.001,(now-last)/1000)),speed=PACES[state.pace];last=now;clock+=dt;pace+=(dt-pace)*.1;
  state.time=Math.min(end+speed,state.time+dt*speed);
  const {struck}=surface.advance(state.time,speed,clock),{cols}=surface.grid,weight=struck.length>MOST_STRIKES?struck.length/MOST_STRIKES:1,every=Math.ceil(weight);
  struck.forEach((i,k)=>{
   const x=(model.start[i]%cols)/cols;
   // Many in one frame push as a few, with the same weight in all.
   // Strikes that run together push softer each, as they sound softer each.
   if(k%every===0)sea.strike(x*POINTS,(weight>1?every:1)/(1+run.value/8));
   sound.strike(pitch(model.pages[i].chars),x,run.strike(),null,shapeOf(model.pages[i],i?model.made[i]-model.made[i-1]:SILENCE[1]));run.add();
  });
  const slot=speed<=DAY/30?900:DAY/4,beat=beatAt(model,state.time,slot);
  if(beat.index!==beaten){if(beaten!==null)sound.pulse(beat.weight,beat.bright);beaten=beat.index}
  run.step(dt);sound.hold(run.held()*.9,null,speed<=DAY/30?rootAt(state.time):0);sea.step(dt);
  history.push(Float64Array.from(sea.h));if(history.length>40)history.shift();
  draw();showTime();cost+=((view.performance.now()-now)-cost)*.1;
  canvas.dataset.frameMs=cost.toFixed(1);canvas.dataset.fps=(1/Math.max(pace,1e-3)).toFixed(0);canvas.dataset.voices=String(sound.voices);canvas.dataset.audio=sound.state;
  // After the last page the edge is let come to rest before it stops.
  if(state.time>=end&&sea.still()&&!surface.lit){state.time=end;halt();return}
  frame=frames.request(tick);
 }
 // With reduced motion it goes a day at a time, at rest and without sound.
 function step(){
  timer=0;if(!state.playing)return;
  if(state.time>=end){halt();return}
  state.time=Math.min(end,(Math.floor((state.time-dayStart)/DAY)+2)*DAY+dayStart-1);
  surface?.jump(state.time,1e-9);showTime();schedule();timer=view.setTimeout(step,STEP_MS);
 }
 function play(){
  if(state.playing){halt();return}
  if(model.pages.length<2||!active||!measure())return;
  showPage(-1);state.playing=true;showPlay();
  // From the end it starts again before the first page; from elsewhere it goes on from where it stands.
  if(state.time>=end){state.time=begin;surface.jump(state.time,1e-9)}
  if(reduced()){showTime();schedule();timer=view.setTimeout(step,STEP_MS);return}
  sound.wake();sea=freshSea();history=[];run.rest();clock=0;pace=1/60;last=view.performance.now();frame=frames.request(tick);
 }
 playButton.onclick=play;playButton.disabled=model.pages.length<2;
 // The band moves the writing without sound: where it is let go, the surface is laid at rest.
 time.addEventListener('input',()=>{
  if(state.playing)halt();
  const value=Number(time.value);
  state.time=value>=model.days*SUB?end:Math.max(begin,dayStart+value/SUB*DAY);
  surface?.jump(state.time,1e-9);showPage(-1);schedule();
 });
 // The keys go by whole days.
 time.addEventListener('keydown',e=>{
  const at=Number(time.value)/SUB,by={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-7,PageUp:7}[e.key];
  const to=e.key==='Home'?1:e.key==='End'?model.days:by?Math.max(1,Math.min(model.days,(by<0?Math.ceil(at):Math.floor(at))+by)):0;
  if(!to)return;
  e.preventDefault();time.value=String(to*SUB);time.dispatchEvent(new view.Event('input',{bubbles:true}));
 });
 showPlay();showSound();showPace();showTime();
 attachFullscreen({scene,head:$('.zenji-head'),root,signal,lifecycle,label:NAME,sheet:false,onChange:schedule});
 summary();
 lifecycle.onActivate(activeSignal=>{
  active=activeSignal;observer=new view.ResizeObserver(()=>{if(state.playing&&place){const box=stage.getBoundingClientRect();if(Math.round(box.width)!==place.width||Math.round(box.height)!==place.height)halt()}schedule()});observer.observe(stage);
  const look=new view.MutationObserver(schedule);look.observe(doc.documentElement,{attributes:true,attributeFilter:['data-appearance']});
  activeSignal.addEventListener('abort',()=>{halt();sound.close();observer?.disconnect();observer=null;look.disconnect();frames.cancelAll();frame=0;active=null},{once:true});
  schedule();
 });
}
