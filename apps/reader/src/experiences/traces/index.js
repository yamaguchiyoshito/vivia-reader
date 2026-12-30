import {writingModel,layout,moduleFor,front,pick,trends,weekly,dayLabel,countAt,posOf,TREND_LABEL} from './model.js?v=traces11';
import {drawWriting,drawBand,createStrips,PALETTE,TONES,tonesFor,SERIES,PASS_ORDER} from './render.js?v=traces11';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {STYLE} from './style.js?v=traces11';

// What the reader may set, as in 雨景: three sizes of the writing and three speeds of playing.
const SIZES=[['小さめ',.75],['ふつう',1],['大きめ',1.4]],SPEEDS=[['ゆっくり',48,1100],['ふつう',24,700],['速め',12,450]],SIZE_KEY='vivia-reader:traces-size',SPEED_KEY='vivia-reader:traces-speed',REPEAT_KEY='vivia-reader:traces-repeat',REPEAT_REST_MS=1600;
const NAME='覆字',MAX_ZOOM=8,TONE_KEY='vivia-reader:traces-tone',SUB=200,SETTLE_MS=220,STRIPS_UNTIL=1.3;
export function mountTraces(panel,{writes,shelf,catalog},{signal,lifecycle}){
 const doc=panel.ownerDocument,view=doc.defaultView,model=writingModel(writes,shelf,catalog??[]);
 const el=(tag,cls='',text='')=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const host=el('div'),root=host.attachShadow({mode:'open'}),style=el('style','',STYLE),scene=el('section','traces');
 scene.innerHTML=`<header class="traces-head"><h2>${NAME}</h2><p data-sum></p><button class="traces-icon traces-tone" type="button" data-tone><span aria-hidden="true"><i></i><i></i><i></i></span></button><button class="traces-icon" type="button" data-settings aria-label="覆字の設定" title="覆字の設定" aria-expanded="false"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 5.5h5M12 5.5h3M3 12.5h2M9 12.5h6"/><circle cx="10" cy="5.5" r="1.8"/><circle cx="7" cy="12.5" r="1.8"/></svg></button><button class="traces-icon" type="button" data-words aria-label="言葉の一覧" title="言葉の一覧" aria-expanded="false"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h7"/></svg></button></header>
 <div class="traces-stage"><canvas data-ready="false" tabindex="0" role="img"></canvas><div class="traces-list" hidden><ul></ul><div class="traces-pages" hidden></div></div><div class="traces-sheet" role="status" hidden></div><div class="traces-settings" role="group" aria-label="覆字の設定" hidden></div></div>
 <div class="traces-time"><button class="traces-icon traces-play" type="button" data-play aria-label="再生" title="再生" aria-pressed="false"><svg viewBox="0 0 18 18" aria-hidden="true"><path data-go d="M6 4l8 5-8 5z"/><path data-halt d="M6 4v10M12 4v10"/></svg></button><button class="traces-icon traces-repeat" type="button" data-repeat aria-label="くり返し再生" title="くり返し再生" aria-pressed="false"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 8V7a2 2 0 0 1 2-2h7.5M11.5 2.8 13.7 5l-2.2 2.2M14 10v1a2 2 0 0 1-2 2H4.5M6.5 15.2 4.3 13l2.2-2.2"/></svg></button><span data-first></span><div class="traces-band"><canvas aria-hidden="true"></canvas><input type="range" min="0" step="1" aria-label="この日まで書いたところ"></div><span data-last></span></div>
 <p class="traces-note">よく書く${model.words.length}の言葉を、書いた回数ぶん、ページを作った順に並べています。面の下まで書くと上へ戻り、前の字の上に書きます。はっきり見える字ほど、いま書いているところに近い字です。濃淡は三つで、増えている言葉、変わらず書いている言葉、減っている言葉。重ねでは、面を一周するたびに色が替わります。色味そのものに意味はありません。字の位置と傾きに意味はありません。数えたのは ${dayLabel(Math.floor((model.asOf+9*3600)/86400))} 時点の本文です。</p>`;
 root.append(style,scene);panel.replaceChildren(host);
 const $=q=>scene.querySelector(q),stage=$('.traces-stage'),canvas=$('.traces-stage canvas'),sheet=$('.traces-sheet'),list=$('.traces-list'),time=$('.traces-band input'),band=$('.traces-band canvas');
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
 $('[data-first]').textContent=dayLabel(model.first).slice(5).replace('-','/');
 $('[data-last]').textContent=dayLabel(model.first+model.days-1).slice(5).replace('-','/');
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
  if(!place||place.width!==width||place.height!==height||place.size!==state.size){place=layout(model,width,height,moduleFor(width)*SIZES[state.size][1]);place.size=state.size;state.zoom=1;state.x=state.y=0;state.chosen=-1;sheet.hidden=true}
  return true;
 }
 function summary(){
  const n=count(),passes=place?front(place,n).passes:0,date=dayLabel(model.first+state.day);
  // A narrow head has four icons beside it, so it says the same in fewer words.
  $('[data-sum]').textContent=place&&place.width<520?n.toLocaleString('ja-JP')+'回 · 面を '+passes.toFixed(1)+'回 · '+date.slice(5).replace('-','/'):model.words.length+'の言葉を '+n.toLocaleString('ja-JP')+'回 · 面を '+passes.toFixed(1)+'回 覆いました · '+date;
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
 function link(page){
  const a=el('a'),reviewed=model.reviewed.has(page.id);
  if(reviewed){a.href='#shidoku/'+page.id;a.textContent=page.title}
  else{a.href=sourceURL(page.title);a.target='_blank';a.rel='noopener noreferrer';a.textContent=page.title+' ↗'}
  return a;
 }
 function close(){
  const b=el('button','traces-icon traces-close');b.type='button';b.setAttribute('aria-label','閉じる');b.title='閉じる';
  b.innerHTML='<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 5l8 8M13 5l-8 8"/></svg>';return b;
 }
 function showWrite(i){
  if(i>=0&&!setup.hidden)showSettings(false);
  state.chosen=i;sheet.replaceChildren();sheet.hidden=i<0;
  if(i<0){schedule();return}
  const w=model.word[i],page=model.pages[model.page[i]],inPage=page.order.reduce((n,x)=>n+(x===w),0);
  const shut=close();shut.onclick=()=>showWrite(-1);
  const where=el('div','traces-page'),title=el('p','traces-title');title.append(link(page));
  where.append(title,el('p','',dayLabel(page.day)+' · このページで '+inPage+'回'));
  sheet.append(shut,el('h3','',model.words[w]),el('p','',TREND_LABEL[trend[w]]),el('p','','7日ごとに '+weekly(model,w,state.day).join('、')+' 回'),where);
  list.hidden=true;$('[data-words]').setAttribute('aria-expanded','false');schedule();
 }
 function fillList(){
  const ul=list.querySelector('ul'),pages=list.querySelector('.traces-pages');ul.replaceChildren();pages.replaceChildren();
  const totals=new Array(model.words.length).fill(0),n=count();
  for(let i=0;i<n;i++)totals[model.word[i]]++;
  model.words.forEach((word,w)=>{
   const li=el('li'),b=el('button');b.type='button';b.setAttribute('aria-pressed',String(state.only===w));
   b.append(el('b','',word),el('span','',TREND_LABEL[trend[w]]),el('small','',totals[w].toLocaleString('ja-JP')+'回'));
   b.onclick=()=>{state.only=state.only===w?-1:w;fillList();schedule()};li.append(b);ul.append(li);
  });
  pages.hidden=state.only<0;
  if(state.only>=0){
   // The same writing as a list: the pages that write the chosen word, newest first.
   const written=model.pages.filter(page=>page.day-model.first<=state.day&&page.order.includes(state.only)).reverse();
   for(const page of written.slice(0,60))pages.append(link(page));
   if(written.length>60)pages.append(el('p','','ほか '+(written.length-60)+'ページ'));
  }
 }
 $('[data-words]').onclick=()=>{
  list.hidden=!list.hidden;$('[data-words]').setAttribute('aria-expanded',String(!list.hidden));
  if(!list.hidden){showWrite(-1);fillList()}
 };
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
 const toneButton=$('button[data-tone]'),playButton=$('[data-play]');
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
  if(day!==state.day){state.day=day;trend=trends(model,day);if(!list.hidden)fillList()}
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
  const rest=state.day+1>=model.days-1&&state.repeat?REPEAT_REST_MS:0;state.day++;trend=trends(model,state.day);showTime();if(!list.hidden)fillList();schedule();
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
 const repeatButton=$('[data-repeat]');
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
  if(!list.hidden)fillList();schedule();
 });
 // The keys go by whole days, as before.
 time.addEventListener('keydown',e=>{
  const by={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-7,PageUp:7}[e.key],to=e.key==='Home'?1:e.key==='End'?model.days:by?Math.max(1,Math.min(model.days,(by<0?Math.ceil(pos()):Math.floor(pos()))+by)):0;
  if(!to)return;
  e.preventDefault();time.value=String(to*SUB);time.dispatchEvent(new view.Event('input',{bubbles:true}));
 });
 // The settings open beside their icon: the size of the writing and the speed of playing.
 const setup=$('.traces-settings'),gear=$('[data-settings]');
 function fillSettings(){
  setup.replaceChildren();
  const line=(label,choices,current,change)=>{
   const row=el('div','traces-option');row.append(el('strong','',label));
   const group=el('div','traces-picker');group.setAttribute('role','group');group.setAttribute('aria-label',label);
   choices.forEach(([text],i)=>{const b=el('button','',text);b.type='button';b.setAttribute('aria-pressed',String(i===current));b.onclick=()=>{change(i);fillSettings();setup.querySelector('[aria-label="'+label+'"] [aria-pressed=true]')?.focus()};group.append(b)});
   row.append(group);setup.append(row);
  };
  line('文字',SIZES,state.size,i=>{state.size=i;try{view.localStorage.setItem(SIZE_KEY,String(i))}catch{}showWrite(-1);schedule()});
  line('速さ',SPEEDS,state.speed,i=>{state.speed=i;try{view.localStorage.setItem(SPEED_KEY,String(i))}catch{}});
  setup.append(el('p','','文字を変えると、同じ回数で面を覆う回数が変わります。速さは再生の速さです。'));
 }
 function showSettings(open){
  setup.hidden=!open;gear.setAttribute('aria-expanded',String(open));
  if(open){sheet.hidden=true;state.chosen=-1;fillSettings();schedule()}
 }
 gear.onclick=()=>showSettings(setup.hidden);
 scene.addEventListener('keydown',e=>{if(e.key==='Escape'&&!setup.hidden){showSettings(false);gear.focus();e.stopPropagation()}},true);
 scene.addEventListener('pointerdown',e=>{if(!setup.hidden&&!setup.contains(e.target)&&!gear.contains(e.target))showSettings(false)},true);
 showTone();showPlay();
 attachFullscreen({scene,head:$('.traces-head'),root,signal,lifecycle,label:NAME,sheet:false,bleed:true,onChange:schedule});
 summary();
 lifecycle.onActivate(activeSignal=>{
  active=activeSignal;observer=new view.ResizeObserver(schedule);observer.observe(stage);
  const look=new view.MutationObserver(()=>{showTone();schedule()});look.observe(doc.documentElement,{attributes:true,attributeFilter:['data-appearance']});
  activeSignal.addEventListener('abort',()=>{halt();if(settle){view.clearTimeout(settle);settle=0}state.moving=false;warming=0;strips.clear();observer?.disconnect();observer=null;look.disconnect();frames.cancelAll();frame=0;active=null},{once:true});
  schedule();
 });
}
