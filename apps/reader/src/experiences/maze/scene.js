// 歩成, the scene only: the maze that is dug by walking (DESIGN.md, 歩成). This module holds the
// walk, draws it, lays the rooms and doors over the picture as buttons, and tells what stands
// around it as one value (onView). The outer parts are ./index.js.
import {replay,walk,goBack,ages,bounds,recordOf,startFor,walksOf,openWalk,mazePrompt,doorPoint,SIDES} from './model.js?v=maze3';
import {drawMaze,createGrain,lit,ease,PALETTES,OPEN,SCAR} from './render.js?v=maze3';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';

export const NAME='歩成';
const KEY='vivia-reader:maze-walk',READ='vivia-reader:last-article',DIG_MS=1500,BACK_MS=700;
export const dayOf=ms=>new Date(ms+9*3600e3).toISOString().slice(0,10);
// els: {wrap,stage,canvas,layer,sheet,again,carry}. layer is empty: the scene fills it.
export function mazeScene({wrap,stage,canvas,layer,sheet,again,carry},{index,books,catalog},{signal,lifecycle,doc,onView}){
 const view=doc.defaultView,reviewed=new Set((catalog??[]).map(entry=>entry.id)),byId=new Map(books.map(page=>[page.id,page]));
 const el=(tag,cls='',text='')=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const kept=()=>{try{return walksOf(JSON.parse(view.localStorage.getItem(KEY)))}catch{return walksOf(null)}};
 const keep=()=>{if(maze)store.walks[0]=recordOf(maze,acts);try{view.localStorage.setItem(KEY,JSON.stringify(store))}catch{}};
 // The page last opened in 試読 in this tab, when it can be a room.
 const lastRead=()=>{try{const id=JSON.parse(view.sessionStorage.getItem(READ))?.id;return index.pages.has(id)?id:null}catch{return null}};
 const titleOf=id=>byId.get(id)?.title??id;
 const frames=frameScheduler.client('maze',signal,()=>!!active&&!active.aborted);
 const reduced=()=>view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const dark=()=>doc.documentElement.dataset.appearance==='dark';
 let maze=null,acts=[],active=null,place=null,frame=0,observer=null,grain=null,face='',cam=null,pan={x:0,y:0},move=null,nodes=null,chosen=-1,was=[];
 let store=kept(),told=null,shown=0,sum='',saying='',carryOff=false;
 // What stands around the picture, as one value.
 const publish=()=>onView({sum,said:saying,carryOff,sheet:told});
 const tell=next=>{told=next?{...next,n:++shown}:null;publish()};
 function begin(){
  let made=replay(index,store.walks[0]);
  if(!made){
   store.walks.shift();
   const start=lastRead()??startFor(index,dayOf(Date.now()),store.turn);
   made=replay(index,{start,acts:[]});
   if(made)store=openWalk(store,recordOf(made.maze,made.acts));
  }
  maze=made?.maze??null;acts=made?.acts??[];pan={x:0,y:0};move=null;cam=null;was=maze?ages(maze):[];
 }
 begin();
 // A walk opened from another room, or one left before: the maze walked until now is kept behind it.
 function open(record){
  if(move||!replay(index,record))return;
  keep();store=openWalk(store,record);begin();
  nodes=null;keep();showRoom(-1);say();schedule();again.focus({preventScroll:true});
 }
 // Where the whole maze is seen if it fits; if not, the room one stands in, at the least scale.
 function aim(){
  // The doors and their words stand outside the rooms, so room is left for them on every side.
  const b=bounds(maze),narrow=place.width<600,side=narrow?74:76,pad=narrow?52:76,least=narrow?.42:.46;
  const fit=Math.min((place.width-2*side)/(b.x1-b.x0+2*OPEN),(place.height-2*pad)/(b.y1-b.y0+2*OPEN),1.1),room=maze.rooms[maze.current];
  return fit>=least?{x:(b.x0+b.x1)/2,y:(b.y0+b.y1)/2,z:fit}:{x:room.x,y:room.y,z:least};
 }
 function measure(){
  const box=stage.getBoundingClientRect(),width=Math.round(box.width),height=Math.round(box.height);
  if(width<40||height<40)return false;
  if(!place||place.width!==width||place.height!==height){place={width,height};if(!move)cam=null}
  return true;
 }
 function build(){
  // Rooms and doors are real buttons over the picture; the words left in the walls are not.
  layer.replaceChildren();nodes={rooms:[],doors:[],scars:[]};
  maze.rooms.forEach((room,i)=>{
   const b=el('button','maze-room');b.type='button';b.append(el('span','',room.title));
   b.setAttribute('aria-label',(i===maze.current?'いま居る部屋: ':'歩いた部屋: ')+room.title);if(i===maze.current)b.setAttribute('aria-current','true');
   b.onclick=()=>showRoom(i);b.onfocus=()=>reveal(i);layer.append(b);nodes.rooms.push(b);
   for(const scar of room.scars){const s=el('span','maze-scar',scar.word);s.setAttribute('aria-hidden','true');layer.append(s);nodes.scars.push({node:s,room:i,slot:scar.slot})}
  });
  for(const door of maze.rooms[maze.current].doors){
   const b=el('button','maze-door',door.word);b.type='button';b.setAttribute('aria-label','扉「'+door.word+'」を開ける');
   b.onclick=()=>take(door.word);layer.append(b);nodes.doors.push({node:b,slot:door.slot});
  }
 }
 // A long walk does not fit the view, and the view follows the room one stands in. A room reached
 // by the keyboard that lies outside the view is brought to its middle, so it can be seen and chosen.
 function reveal(i){
  if(move||!cam||!place||!maze?.rooms[i])return;
  const room=maze.rooms[i],x=(room.x-cam.x)*cam.z+place.width/2,y=(room.y-cam.y)*cam.z+place.height/2,edge=28;
  if(x>=edge&&x<=place.width-edge&&y>=edge&&y<=place.height-edge)return;
  const goal=aim();pan={x:room.x-goal.x,y:room.y-goal.y};schedule();
 }
 function summary(){
  const room=maze.rooms[maze.current],open=room.doors.length,shut=maze.rooms.reduce((n,r)=>n+r.scars.length,0),n=maze.rooms.length;
  const text=place&&place.width<520?'部屋 '+n+' · 扉 '+open:
   '歩いた部屋は '+n+'。'+(open?'いま開いている扉は '+open+'。':'ここは行き止まり。')+(shut?'選ばなかった扉は '+shut+'、その先は作られていない。':'');
  // Told only when it changes: this runs at every frame of a walk.
  if(text!==sum||carryOff!==n<2){sum=text;carryOff=n<2;publish()}
  canvas.setAttribute('aria-label',NAME+'。歩いて掘り出した '+n+' 部屋の迷宮。いま居るのは「'+room.title+'」。');
 }
 function say(){
  const room=maze.rooms[maze.current],words=room.doors.map(d=>d.word);
  saying='「'+room.title+'」の部屋。'+(words.length?'扉は '+words.join('、')+'。':'扉はありません。ほかの部屋へ戻れます。');publish();
 }
 function draw(now){
  frame=0;if(!active||active.aborted||!maze||!measure())return;
  const palette=PALETTES[dark()?'dark':'light'],key=dark()?'dark':'light';
  if(face!==key){face=key;grain=createGrain(doc,palette);stage.style.setProperty('--maze-ground','rgb('+palette.mass.join(',')+')');stage.style.setProperty('--maze-door',palette.door);stage.style.setProperty('--maze-scar',palette.scar);stage.style.setProperty('--maze-focus',palette.door)}
  if(!nodes)build();
  const ratio=Math.min(2,view.devicePixelRatio||1);
  if(canvas.width!==Math.round(place.width*ratio)||canvas.height!==Math.round(place.height*ratio)){canvas.width=Math.round(place.width*ratio);canvas.height=Math.round(place.height*ratio)}
  const goal=aim();goal.x+=pan.x;goal.y+=pan.y;
  let u=1;
  if(move){u=Math.min(1,((now??view.performance.now())-move.start)/move.ms);if(u>=1)move=null}
  const e=move?ease(0,1,u):1;
  if(!cam)cam={...goal};
  else if(move){for(const k of ['x','y','z'])cam[k]=move.cam[k]+(goal[k]-move.cam[k])*e}
  else cam={...goal};
  const now_=ages(maze),dug=move?.kind==='dig'?maze.rooms.length-1:-1,shift=move?ease(move.kind==='dig'?.3:0,move.kind==='dig'?.9:1,u):1;
  const light=maze.rooms.map((_,i)=>i===dug?.3+.7*shift:lit((was[i]??now_[i])+(now_[i]-(was[i]??now_[i]))*shift));
  const opening=move?ease(move.kind==='dig'?.8:.4,1,u):1,stubs=[];
  maze.rooms.forEach((room,i)=>{
   for(const scar of room.scars){
    // A door just left closes: it draws back into the wall.
    const closing=move&&i===move.left?1-ease(0,.4,u):0;
    stubs.push({room:i,slot:scar.slot,depth:SCAR+(OPEN-SCAR)*closing,lit:light[i]*(.55+.4*closing)});
   }
   if(i===maze.current)for(const door of room.doors)stubs.push({room:i,slot:door.slot,depth:OPEN*opening,lit:light[i]*.95});
  });
  const way=dug>=0?maze.ways.at(-1):null;
  const {X,Y}=drawMaze(canvas.getContext('2d'),maze,{view:{...place,ratio,...cam},light,stubs,palette,grain,dig:way?{room:dug,way,u,from:way.a}:null});
  // The words follow the picture.
  const z=cam.z,size=Math.max(11,Math.min(17,15.5*z));
  maze.rooms.forEach((room,i)=>{
   const b=nodes.rooms[i],w=room.w*z,h=room.h*z,l=light[i],show=i===dug?ease(.62,.95,u):1;
   b.style.width=w+'px';b.style.height=h+'px';b.style.transform='translate('+(X(room.x)-w/2)+'px,'+(Y(room.y)-h/2)+'px)';
   b.style.fontSize=(i===maze.current?size+1:size)+'px';b.style.setProperty('--maze-lines',String(Math.max(1,Math.floor((h-12)/(size*1.5)))));
   b.style.color=key==='light'||l>.5?palette.ink:palette.pale;b.style.opacity=String(show);
  });
  const label=(node,room,slot,depth,door)=>{
   const p=doorPoint(room,slot),gap=door?8:10,x=X(p.x+p.dx*depth),y=Y(p.y+p.dy*depth),w=node.offsetWidth,h=node.offsetHeight;
   const pull=door?Math.max(0,(h-20)/2):0;
   node.style.transform='translate('+(p.dx>0?x+gap:p.dx<0?x-gap-w:x-w/2)+'px,'+(p.dy>0?y+gap-pull:p.dy<0?y-gap-h+pull:y-h/2)+'px)';
  };
  for(const d of nodes.doors){label(d.node,maze.rooms[maze.current],d.slot,OPEN,true);d.node.style.opacity=String(opening);d.node.style.pointerEvents=opening<.6?'none':''}
  for(const s of nodes.scars)label(s.node,maze.rooms[s.room],s.slot,SCAR,false);
  summary();
  // Whole or not at all: the first maze appears once, when it is drawn.
  canvas.dataset.ready='true';canvas.dataset.rooms=String(maze.rooms.length);canvas.dataset.doors=String(maze.rooms[maze.current].doors.length);canvas.dataset.moving=String(!!move);
  if(move)frame=frames.request(draw);else was=now_;
 }
 function schedule(){if(!frame)frame=frames.request(draw)}
 function start(kind,left){
  nodes=null;pan={x:0,y:0};showRoom(-1);keep();say();
  move=reduced()||!cam?null:{kind,left,start:view.performance.now(),ms:kind==='dig'?DIG_MS:BACK_MS,cam:{...cam}};
  if(!move)was=ages(maze);
  canvas.dataset.moving=String(!!move);
  schedule();
 }
 function take(word){
  if(move||!maze)return;
  const left=maze.current;was=ages(maze);
  if(!walk(maze,word))return;
  acts.push(word);was.push(0);start('dig',left);build();nodes.rooms.at(-1).focus({preventScroll:true});
 }
 function back(i){
  if(move||!maze)return;
  const left=maze.current;was=ages(maze);
  if(!goBack(maze,i))return;
  acts.push(i);start('back',left);build();nodes.rooms[i].focus({preventScroll:true});
 }
 // The sheet is told as a value: a title (or the link of a room), a line, what can be done from it.
 const linkOf=room=>reviewed.has(room.id)?{href:'#shidoku/'+room.id,text:room.title}:{href:sourceURL(room.title),target:'_blank',rel:'noopener noreferrer',text:room.title+' ↗'};
 function close(){const i=chosen;showRoom(-1);(nodes?.rooms[i]??(i===-3?carry:again)).focus({preventScroll:true})}
 function showRoom(i){
  chosen=i;
  if(i<0||!maze){tell(null);return}
  const room=maze.rooms[i],page=index.pages.get(room.id),items=[];
  if(i!==maze.current)items.push({text:'この部屋へ戻る',run:()=>back(i)});
  if(maze.rooms.length>1)items.push({text:'この部屋からはじめる',run:()=>open({start:room.id,acts:[]})});
  tell({link:linkOf(room),line:(page.chars?page.chars.toLocaleString('ja-JP')+'字 · ':'')+(room.word?'「'+room.word+'」の扉から':'はじめの部屋'),items});
 }
 // The first room can be changed, and a maze can be walked again, as often as wanted. Nothing is
 // lost by it: the maze walked until now is kept, and can be gone back to from the same sheet.
 function pressAgain(){
  if(!maze)return;
  if(chosen===-2){showRoom(-1);return}
  chosen=-2;
  const here=maze.rooms[0].id,read=lastRead(),day=dayOf(Date.now()),items=[];
  if(acts.length)items.push({text:'同じ部屋から歩き直す',run:()=>open({start:here,acts:[]})});
  if(read&&read!==here)items.push({text:'試読で開いた「'+titleOf(read)+'」から',run:()=>open({start:read,acts:[]})});
  items.push({text:'別の部屋から',run:()=>{
   let start=here;
   for(let i=0;i<8&&start===here;i++){store.turn++;start=startFor(index,day,store.turn)}
   open({start,acts:[]});
  }});
  const left=store.walks.slice(1);
  if(left.length){
   items.push({kept:'歩いた迷宮'});
   for(const walk of left){
    const made=replay(index,walk);if(!made)continue;
    items.push({text:'「'+titleOf(walk.start)+'」から '+made.maze.rooms.length+' 部屋',run:()=>open(walk)});
   }
  }
  tell({again:true,title:'はじめの部屋',line:'いまは「'+titleOf(here)+'」から。'+(acts.length?'いまの迷宮は残ります。':''),items});
 }
 // The way walked leaves only by the reader's hand: the words go to the clipboard on this press,
 // and nowhere else. If the clipboard is refused, the same words are shown to be copied by hand.
 async function pressCarry(){
  if(!maze||maze.rooms.length<2)return;
  const text=mazePrompt(maze,room=>({url:new URL(sourceURL(room.title),view.location.origin).href,excerpt:(byId.get(room.id)?.excerpt??'').slice(0,240)})),rooms=maze.rooms.length;
  let done=true;
  try{await view.navigator.clipboard.writeText(text)}catch{done=false}
  chosen=-3;
  if(done){
   saying='歩いた道すじを写しました。ChatGPT に貼ってください。';
   tell({title:'道すじを写しました',line:rooms+' 部屋、約 '+text.length.toLocaleString('ja-JP')+' 字。ChatGPT に貼ってください。',items:[]});
  }else{
   saying='自動では写せませんでした。表示した文を選んでコピーしてください。';
   tell({title:'写せませんでした',line:'下の文を選んでコピーしてください。',items:[],area:true});
   // The words are put in by hand, as a value: they are not part of the sheet's markup.
   const area=sheet.querySelector('textarea');if(area){area.value=text;area.focus();area.select()}
  }
 }
 wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&told){close();e.stopPropagation()}});
 // The mass can be dragged to look around; the next step brings the view back.
 let held=null;
 stage.addEventListener('pointerdown',e=>{if(e.target!==canvas&&e.target!==layer||move||!cam)return;held={x:e.clientX,y:e.clientY,pan:{...pan}};stage.classList.add('held');stage.setPointerCapture?.(e.pointerId)});
 stage.addEventListener('pointermove',e=>{if(!held||!cam)return;pan={x:held.pan.x-(e.clientX-held.x)/cam.z,y:held.pan.y-(e.clientY-held.y)/cam.z};schedule()});
 const drop=()=>{held=null;stage.classList.remove('held')};
 stage.addEventListener('pointerup',drop);stage.addEventListener('pointercancel',drop);
 if(maze)say();
 lifecycle.onActivate(activeSignal=>{
  active=activeSignal;
  if(!maze){sum='部屋になるページがありません。';publish();canvas.dataset.ready='true';return}
  observer=new view.ResizeObserver(schedule);observer.observe(stage);
  const look=new view.MutationObserver(schedule);look.observe(doc.documentElement,{attributes:true,attributeFilter:['data-appearance']});
  activeSignal.addEventListener('abort',()=>{move=null;was=maze?ages(maze):[];observer?.disconnect();observer=null;look.disconnect();frames.cancelAll();frame=0;active=null},{once:true});
  schedule();
 });
 return {close,pressAgain,pressCarry,schedule};
}
