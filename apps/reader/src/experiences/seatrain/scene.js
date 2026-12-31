// 海線: the ride itself. The model reads the record, the two renderers paint, and this keeps the
// clock, the two views, the words and the controls. It draws into the elements ./index.js made,
// and writes the head line, the card, the tag of a house and the list of stations itself.
import {trainIndex,rideFrom,startFor,boardingPages,wordsAt,sectionAt,pictureOf,runAt,stationName,kan,chainPrompt,SEATRAIN_SPEC as SPEC} from './model.js';
import {createOutside} from './outside.js';
import {createWindow} from './window.js';
import {sourceURL} from '../../data/articles.js';
import {frameScheduler} from '../../runtime/animation/frames.js';

const FADE=.7,FRAME=1/31;
// The copy icon in the head: what it is called before and after the last station, and what it says.
const COPY={wait:'六つ目の駅に着くと、連なりをコピーできます',ready:'通ってきた駅の連なりを、ChatGPT 用の文にしてコピーする',
 early:'六つ目の駅に着くと、通ってきたページの連なりを ChatGPT 用の文にしてコピーできます。',done:'コピーしました。ChatGPT に貼ってください。',
 failed:'自動でコピーできませんでした。表示した文を選んでコピーしてください。'};
const CLOSE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';

export function seatrainScene({host,scene,line,copy,stage,canvas,train,toOutside,play,next,cn,ct,cs,acts,tag,sheet},{railway,books,catalog},{signal,lifecycle,doc}){
 const view=doc.defaultView,index=trainIndex(books,railway),reviewed=new Set((catalog??[]).map(entry=>entry.id));
 const el=(tag,cls='',text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 const icon=(cls,svg,label)=>{const b=el('button','sea-icon '+cls);b.type='button';b.innerHTML=svg;b.setAttribute('aria-label',label);b.title=label;return b};
 canvas.dataset.ready='false';
 const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
 const frames=frameScheduler.client('seatrain',signal,()=>lifecycle?.active!==false);
 const linkTo=(a,page)=>{if(reviewed.has(page.id)){a.href='#shidoku/'+page.id;a.removeAttribute('target');a.removeAttribute('rel')}else{a.href=sourceURL(page.title);a.target='_blank';a.rel='noopener noreferrer'}return a};
 // The ride and the clock. leg is the section being run; run counts its seconds; rest is the wait at a station.
 let turn=0,ride=null,picture=null,phase='boarding',leg=0,run=0,rest=0,clock=0,paused=false,inside=false,fade=0,seen=[];
 let outside=null,inner=null,place=null,grain=null,raf=0,previous=0,owed=0,said='',detail=1,slow=0,timed=0;
 function board(startId){
  ride=startId?rideFrom(index,startId):null;picture=ride?pictureOf(ride):null;
  phase='boarding';leg=0;run=0;rest=0;paused=false;inside=false;fade=0;seen=[];delete stage.dataset.seatrainCopied;outside=inner=null;tag.hidden=sheet.hidden=true;
 }
 const posNow=()=>!ride?0:phase==='boarding'?0:phase==='arrived'?ride.last:leg+(rest>0?0:runAt(run/SPEC.sectionSeconds));
 const speedNow=()=>phase!=='running'||rest>0?0:Math.max(0,Math.min(1,run/3,(SPEC.sectionSeconds-run)/3));
 const still=()=>reduce.matches;
 function arriveAt(k){leg=k;run=0;if(k>=ride.last){phase='arrived';rest=0;inside=false;fade=0}else rest=SPEC.dwellSeconds}
 function advance(seconds){
  if(!ride||phase!=='running')return;
  let left=seconds;clock+=seconds;if(fade>0)fade=Math.max(0,fade-seconds/FADE);
  while(left>0&&phase==='running'){
   if(rest>0){const d=Math.min(rest,left);rest-=d;left-=d;continue}
   const d=Math.min(SPEC.sectionSeconds-run,left);run+=d;left-=d;
   if(run>=SPEC.sectionSeconds-1e-9)arriveAt(leg+1);
  }
 }
 // Boarding: the button under the title, or the train itself.
 function depart(){if(!ride||!ride.last||phase!=='boarding')return;if(still())step();else{phase='running';paused=false}said='';go()}
 // With motion reduced nothing runs: each press of 次の駅へ puts the train at the next station.
 function step(){
  if(!ride||phase==='arrived')return;
  phase='running';arriveAt(leg+1);if(still())rest=0;
 }
 function measure(){
  const box=stage.getBoundingClientRect(),width=Math.round(box.width),height=Math.round(box.height);
  if(width<40||height<40)return false;
  const narrow=width<620,base=narrow?390:1440,scale=width/base,W=base,H=Math.round(height/scale);
  if(!place||place.width!==width||place.height!==height){
   const dpr=Math.min(detail<.5?1:2,view.devicePixelRatio||1);place={width,height,scale,W,H,dpr,narrow};
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);outside=inner=null;scene.classList.toggle('narrow',narrow);
  }
  return true;
 }
 // A fine grain over the picture, so that the flat tones do not band. Made once.
 function grainOf(){
  if(grain)return grain;
  const c=doc.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),id=g.createImageData(128,128);let s=7;
  for(let i=0;i<id.data.length;i+=4){s=(s*1664525+1013904223)>>>0;const v=s>>>31?255:0;id.data[i]=id.data[i+1]=id.data[i+2]=v;id.data[i+3]=3+(s>>>24&7)}
  g.putImageData(id,0,0);return grain=c;
 }
 const section=()=>sectionAt(ride,Math.min(leg,ride.last-1));
 function paint(){
  if(!ride||!measure())return;
  const g=canvas.getContext('2d'),{W,H,scale,dpr}=place,pos=posNow();
  if(!outside)outside=createOutside({width:W,height:H,picture});
  outside.setDetail(detail);const began=view.performance.now();
  if(!inner&&ride.last>0)inner=createWindow({width:W,height:H,doc});
  g.setTransform(dpr*scale,0,0,dpr*scale,0,0);g.globalAlpha=1;
  const part=inside&&inner?{...section(),pos}:null,seconds=phase==='arrived'?SPEC.sectionSeconds:rest>0?0:still()?6:run;
  if(!part||fade>0)outside.draw(g,pos,clock,speedNow());
  if(part){g.globalAlpha=1-fade;inner.draw(g,part,seconds);g.globalAlpha=1}
  else if(fade>0&&inner){g.globalAlpha=fade;inner.draw(g,{...section(),pos},seconds);g.globalAlpha=1}
  g.fillStyle=g.createPattern(grainOf(),'repeat');g.fillRect(0,0,W,H);
  canvas.dataset.ready='true';
  // A machine that cannot keep up gets fewer waves first, then fewer pixels. It is not put back.
  if(phase==='running'&&!inside&&detail>.3){slow+=view.performance.now()-began;if(++timed>=12){if(slow/timed>24){detail=detail>.75?.5:.25;if(detail<.5)place=null}slow=timed=0}}
  stage.dataset.seatrainDetail=String(detail);
  // The button over the train.
  const box=outside.trainRect();train.hidden=inside||ride.last===0||phase==='arrived';
  const bw=Math.max(44,box.width*scale),bh=Math.max(44,box.height*scale);
  Object.assign(train.style,{left:(box.x+box.width/2)*scale-bw/2+'px',top:(box.y+box.height/2)*scale-bh/2+'px',width:bw+'px',height:bh+'px'});
  say();
 }
 function say(){
  const pos=posNow(),words=wordsAt(ride,pos),part=inside?section():null;
  const key=[phase,leg,inside,words.name,paused,rest>0,seen.length].join();if(key===said)return;said=key;
  line.textContent=part?part.head:words.head;
  cn.textContent=part&&phase==='running'?part.from+'と'+part.to+'のあいだ':words.name;
  const a=linkTo(el('a','',words.title),{id:words.id,title:words.title});a.style.color='inherit';a.style.textDecoration='none';ct.replaceChildren(a);
  cs.textContent=part?'':words.sub;cs.hidden=!cs.textContent;
  acts.replaceChildren();
  const act=(text,fn)=>{const b=el('button','',text);b.type='button';b.addEventListener('click',fn,{signal});acts.append(b);return b};
  if(phase==='boarding'){
   act(ride.last?'乗る':'この駅から線路は出ていません',depart);
   if(boardingPages(index).length>1)act('ほかの駅から乗る',()=>{turn++;board(startFor(index,turn));said='';go()});
  }
  if(phase==='arrived'){
   const page=ride.stations[ride.last];acts.append(linkTo(el('a','','原文を読む'),page));
   act('通ってきた駅',()=>{showSheet(sheet.hidden)});
   if(ride.canGoOn)act('この駅から乗る',()=>{board(page.id);said='';go()});
   act('ほかの駅から乗る',()=>{turn++;board(startFor(index,turn));said='';go()});
  }
  const hint=phase==='boarding'?'乗る':'車内からの眺めに替える';train.setAttribute('aria-label',hint);train.title=hint;
  const ready=phase==='arrived'&&ride.last>0,tip=ready?COPY.ready:COPY.wait;
  copy.setAttribute('aria-disabled',String(!ready));copy.setAttribute('aria-label',tip);copy.title=tip;
  const moving=phase==='running';
  play.hidden=!moving||still();play.setAttribute('aria-pressed',String(!paused));play.setAttribute('aria-label',paused?'進める':'止める');play.title=paused?'進める':'止める';
  next.hidden=!moving;toOutside.hidden=!inside;
  Object.assign(stage.dataset,{seatrainPhase:phase,seatrainView:inside?'window':'outside',seatrainAt:String(words.at),seatrainLast:String(ride.last),
   seatrainEnds:String(ride.ends),seatrainPaused:String(paused),seatrainRiders:String(part?part.off.length:0),seatrainHouses:String(part?part.houses.length:0)});
 }
 function showSheet(open){
  sheet.hidden=!open;if(!open)return;
  const close=icon('',CLOSE,'閉じる');close.addEventListener('click',()=>{showSheet(false)},{signal});
  const list=el('ol');ride.stations.forEach((station,i)=>{const li=el('li');li.append(el('span','',stationName(i)),linkTo(el('a','',station.title),station));list.append(li)});
  sheet.replaceChildren(close,el('h3','','通ってきた駅'),list);
  if(seen.length){const ul=el('ul');for(const house of seen){const li=el('li');li.append(el('span','',kan(house.minutes)+'分ちがい'),linkTo(el('a','',house.title),house));ul.append(li)}sheet.append(el('h3','','車窓から見えたもの'),ul)}
  close.focus();
 }
 // The stations taken, as one text for ChatGPT. Where the clipboard is refused the text is shown to be copied by hand.
 const promptNow=()=>ride&&phase==='arrived'?chainPrompt(ride,station=>sourceURL(station.title)):'';
 async function copyChain(){
  const text=promptNow();if(!text){line.textContent=COPY.early;return}
  const was=ride;
  try{await view.navigator.clipboard.writeText(text);if(signal?.aborted||ride!==was)return;line.textContent=COPY.done;stage.dataset.seatrainCopied='true'}
  catch{
   if(signal?.aborted||ride!==was)return;
   const close=icon('',CLOSE,'閉じる');close.addEventListener('click',()=>{showSheet(false);copy.focus()},{signal});
   const area=el('textarea');area.readOnly=true;area.value=text;area.setAttribute('aria-label','手動コピー用の文');
   sheet.replaceChildren(close,el('h3','','ChatGPT に貼る文'),area);sheet.hidden=false;area.focus();area.select();line.textContent=COPY.failed;
  }
 }
 function showTag(hit){
  if(!hit){tag.hidden=true;return}
  const [title,minutes,lit,id,by]=section().houses[hit.i],house={id,title,minutes};
  if(!seen.some(x=>x.id===id))seen.push(house);
  tag.replaceChildren(el('b','',title),el('span','',stationName(by)+'のページと'+kan(minutes)+'分ちがいで書いたページ'+(lit?'':'。まだ文はありません')),linkTo(el('a','','原文をひらく'),house));
  tag.hidden=false;const s=place.scale;
  Object.assign(tag.style,{left:Math.max(12,Math.min(place.width-312,(hit.x+hit.width)*s+8))+'px',top:Math.max(52,hit.y*s-8)+'px'});said='';
 }
 function setInside(on){
  if(on===inside||!ride||ride.last===0||(on&&phase==='arrived'))return;
  inside=on;fade=still()?0:1-fade;if(!on)tag.hidden=true;said='';go();
  (on?toOutside:train).focus({preventScroll:true});
 }
 const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!doc.hidden&&!host.closest('[hidden]');
 function tick(now){
  raf=0;const dt=Math.min(.25,previous?(now-previous)/1000:0);previous=now;owed+=dt;
  if(owed>=FRAME){
   if(phase==='running'&&!paused&&!still())advance(owed);else if(fade>0)fade=Math.max(0,fade-owed/FADE);
   owed=0;paint();
  }
  go(true);
 }
 // The picture moves only while the train runs or one view is giving way to the other.
 function go(loop=false){
  if(!loop){paint()}
  const moving=(phase==='running'&&!paused&&!still())||fade>0;
  if(!moving||!canMove()){previous=0;return}
  if(!raf)raf=frames.request(tick);
 }
 train.addEventListener('click',()=>{if(phase==='boarding')depart();else setInside(true)},{signal});
 toOutside.addEventListener('click',()=>setInside(false),{signal});
 play.addEventListener('click',()=>{paused=!paused;said='';go()},{signal});
 next.addEventListener('click',()=>{step();said='';go()},{signal});
 copy.addEventListener('click',()=>{copyChain()},{signal});
 canvas.addEventListener('click',event=>{
  if(!inside||!inner||!place)return;
  stage.focus({preventScroll:true});
  const box=canvas.getBoundingClientRect();showTag(inner.houseAt((event.clientX-box.left)/place.scale,(event.clientY-box.top)/place.scale));
 },{signal});
 // For the checks: move the clock by hand, and read where the houses stand.
 host.advance=seconds=>{advance(seconds);said='';paint()};
 host.ride=()=>ride?{last:ride.last,ends:ride.ends,stations:ride.stations.map(station=>station.title)}:null;
 host.prompt=()=>promptNow();
 host.houses=()=>inner?inner.houses().map(h=>({...h,scale:place.scale})):[];
 const observer=new view.ResizeObserver(()=>go());observer.observe(stage);
 reduce.addEventListener('change',()=>{said='';go()},{signal});
 doc.addEventListener('visibilitychange',()=>go(),{signal});
 signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
 // Escape closes what is open, innermost first. go() is for the frame, when its size changes.
 const api={go:()=>go(),escape(){if(!sheet.hidden)showSheet(false);else if(!tag.hidden)tag.hidden=true;else if(inside)setInside(false)}};
 board(startFor(index,turn));
 if(!ride){line.textContent='六つ目の駅に届く線路がまだないので、電車は出ません。';return api}
 const start=lifecycle?.onActivate??(begin=>begin(signal));
 start(()=>go());
 return api;
}
