// 雨景, the rain: the land and the water, the falling titles, the preview, the settings and
// the switch to the whole screen. The frame is React's (index.js); the scene finds its
// elements in the shadow root as before and fills what changes.
import {sourceURL} from '../../data/articles.js';
import {AMBIENT_SPEC,createAmbientClock,paintAtmosphere} from '../../runtime/animation/ambient.js';

// Adapted from the vivia. rain module; article metadata comes from the static snapshot.
export function rainScene({box,doc,frames},pages,signal,lifecycle){
 const memo={};
 const articles=pages.map(p=>p.title), keys=pages.map(p=>p.id||p.title),index=new Map(keys.map((k,i)=>[k,i]));

 const url=id=>sourceURL(articles[id]);
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'grapheme'}):null;
const $=s=>doc.querySelector(s);
const make=(tag,t,cl,p)=>{let a=document.createElement(tag);if(t)a.textContent=t;if(cl)a.className=cl;if(p)p.append(a);return a};
const icons={expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',collapse:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',settings:'M3 7h6m4 0h8M3 17h11m4 0h3M9 4h4v6H9ZM14 14h4v6h-4Z',play:'M8 5l11 7-11 7Z',pause:'M9 5v14M15 5v14',shuffle:'M3 6h2C10 6 14 18 19 18h2M17 14l4 4-4 4M3 18h2c2 0 4-2 5-3.6M14 9.4C15 8 17 6 19 6h2m-4-4 4 4-4 4',x:'M5 5l14 14M19 5 5 19'};
function icon(p,name){p.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'}
doc.querySelectorAll('[data-i]').forEach(i=>icon(i,i.dataset.i));
const scene=$('main'),root=$('#drops'),panel=$('#panel'),content=$('#content'),tip=$('#preview'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
const used=keys.map(k=>memo.used?.get(k)||0);
let inView=false, photoTimer;
const environmentClock=createAmbientClock(memo.environmentSeconds);
let atmosphereContext=null,lastAtmosphere=-Infinity;
let W,H,ctx,focusDepth=memo.depth||0,stopped=reduce.matches||!!memo.stopped,density=memo.density??1,speed=memo.speed??1,landscape=memo.landscape||0,active=null,lanes=[],raf=0,previous=0;
const random=(a=0,b=1)=>a+Math.random()*(b-a);
function seed(n){return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
function initCanvas(id){
 const c=$(id),s=Math.min(2,window.devicePixelRatio||1);
 c.width=W*s;c.height=H*s;const p=c.getContext('2d');p.scale(s,s);return p;
}
// Fixed terrain and reflection textures are drawn once per resize or landscape selection.
const darkAppearance=()=>document.documentElement.dataset.appearance==='dark';
let paintedDark;
function drawScene(){
 const dark=darkAppearance();paintedDark=dark;
 const p=initCanvas('#view'),rnd=seed(AMBIENT_SPEC.terrainSeed),lake=AMBIENT_SPEC.horizonRatio*H;
 function grad(y,end,colors){let g=p.createLinearGradient(0,y,0,end);colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));return g}
 p.fillStyle=grad(0,H,(dark?['#192822','#263D30','#354C3D']:['#fafbf8','#f3f7f3','#dce9e7']));p.fillRect(0,0,W,H);
 if(!landscape){
  const raw=Array.from({length:2048},rnd);
  function noise(t){let i=Math.floor(t),d=t-i;d=d*d*(3-2*d);return raw[i%2048]*(1-d)+raw[(i+1)%2048]*d-.5}
  for(let k=0;k<7;k++){
   const palette=dark?['#3B5545','#354C3D','#304638','#2A4034','#263D30','#20332A','#192822']:['#deebe7','#d6e5e1','#cddee0','#bcd3ce','#afc9c4','#96b6b3','#769e97'];
   let profile=[];
   for(let x=0;x<=W;x++){
    const dx=x/W;
    let n=0;for(let f=1;f<512;f*=2)n+=noise(k*70+dx*6*f)/Math.pow(f,.94);
    let side=k%2===0?dx:1-dx;
    let y=(k===0?.55-.12*Math.abs(dx-.5)+.12*n:
      k===1?.62-.18*Math.abs(dx-.54)+.098*n:
      .456+k*.041+side*.37+n*.069)*H;
    profile.push(Math.min(lake,y));
   }
   const shade=palette[k];p.fillStyle=grad(Math.min(...profile),lake+1,[shade,shade+'bb',dark?'#243A30':'#e3edeb']);
   p.beginPath();p.moveTo(0,lake);for(let x=0;x<=W;x++)p.lineTo(x,profile[x]);p.lineTo(W,lake);p.fill();
   for(let x=0;x<W;x++){
    let y=profile[x];if(y>lake-2)continue;
    p.fillStyle=shade;p.globalAlpha=Math.min(.82,(lake-y)*.012);
    const z=(.3+1.8*rnd()**3)*(1+k*.9);
    p.beginPath();p.moveTo(x-z*.17,y+1);p.lineTo(x,y-z);p.lineTo(x+z*.17,y+1);p.fill();
    p.globalAlpha=.18;
    for(let a=0;a<12;a++){
     const v=rnd()**2;p.fillStyle=rnd()<.6?shade:dark?'#6C8A74':'#fff';p.fillRect(x,y+v*(lake-y),.7,1+rnd()*4)
    }
   }
   p.globalAlpha=1;
  }
 }
 p.fillStyle=grad(lake,H,dark?(landscape?['#263D30','#192822']:['#354C3D','#263D30','#192822']):(landscape?['#ebf1ed','#edf3f0']:['#f1f5ef','#dce9e5','#cddee0']));p.fillRect(0,lake,W,H-lake);
 // Broken reflections on the surface.
 if(!landscape){
  const ratio=p.canvas.width/W;
  for(let i=0;i<(H-lake)*.75;i++){
   p.globalAlpha=.4*(1-i/(H-lake)/.75);
   p.drawImage(p.canvas,0,(lake-1-i*1.9)*ratio,W*ratio,ratio,(rnd()-.5)*(9+i),lake+i,W,1)
  }
  p.globalAlpha=1;
 }
 for(let i=0;i<W;i++){
  let t=rnd()**1.9;p.fillStyle=rnd()<.65?(dark?'#B9C8AE28':'#ffffff69'):(dark?'#8DA58E19':'#5f978919');p.fillRect(rnd()*W,lake+t*(H-lake),4+rnd()*64,.45+t*.63);
 }
 let tile=document.createElement('canvas');tile.width=tile.height=200;let q=tile.getContext('2d'),buf=q.createImageData(200,200);
 for(let i=0;i<buf.data.length;i+=4){buf.data[i]=buf.data[i+1]=buf.data[i+2]=rnd()<.5?0:255;buf.data[i+3]=rnd()*8}
 q.putImageData(buf,0,0);p.fillStyle=p.createPattern(tile,'repeat');p.fillRect(0,0,W,H);
 atmosphereContext=initCanvas('#atmosphere');drawAmbient(true);
}
function drawAmbient(force=false){
 const seconds=environmentClock.seconds;
 if(!atmosphereContext||(!force&&(seconds-lastAtmosphere)*1000<AMBIENT_SPEC.updateIntervalMs))return;
 paintAtmosphere(atmosphereContext,W,H,seconds,darkAppearance());lastAtmosphere=seconds;
}
let threads=[],waves=[];
function resetWater(){
 ctx=initCanvas('#rain');const r=seed(610);
 threads=Array.from({length:Math.round(W*(.045+.049*density))},()=>({x:r()*W,y:r(),v:86+r()*275,len:10+93*r()**2,a:.075+.24*r(),limit:H*(.81+r()*.17)}));
 waves=Array.from({length:Math.ceil(W/116)},()=>({x:r()*W,y:H*(.81+r()*.18),age:r()*1.9,dur:2.7+r(),marked:false}))
}
function water(dt){
 const p=ctx;p.clearRect(0,0,W,H);
 for(const t of threads){
  t.y+=dt*t.v/t.limit;
  if(t.y>=1){t.y%=1;if(Math.random()<.12)waves.push({x:t.x,y:t.limit,age:0,dur:random(2.5,4.2),marked:false});t.x=random(0,W)}
  const y=t.y*t.limit;
  p.fillStyle=(darkAppearance()?'rgba(141,165,142,':'rgba(56,107,104,')+t.a+')';p.fillRect(t.x,y-t.len,.72,t.len);p.fillRect(t.x,y,1.08,2)
 }
 for(let i=waves.length-1;i>=0;i--){
  const m=waves[i];m.age+=dt;let t=m.age/m.dur;if(t>=1){waves.splice(i,1);continue}
  const scale=(m.y/H-.78)*4, size=(m.marked?134:80)*(.32+scale),depth=.085+scale*.1;
  for(let j=0;j<(m.marked?4:3);j++){
   const life=t-j*.115;if(life<=0)continue;
   const rad=size*Math.pow(life,.58);
   for(let b=0;b<2;b++){
    p.lineWidth=(m.marked?1.3:1.05);p.globalAlpha=(1-t)**1.35*(b?.89:m.marked?.74:.48);
    p.strokeStyle=darkAppearance()?(b?'#B9C8AE':'#718B73'):(b?'white':'#426e65');p.beginPath();p.ellipse(m.x,m.y+b*1.35,rad,rad*depth,0,0,2*Math.PI);p.stroke()
   }
  }
  p.globalAlpha=1
 }
}
function choose(exclude=[],replaceLane=null){
 const occupied=new Set(lanes.filter(l=>l!==replaceLane).map(l=>l.id));
 const avoid=new Set(exclude);let best=Infinity, seen=0, result;
 for(let i=0;i<articles.length;i++){
  if(occupied.has(i))continue;
  const score=used[i]+(avoid.has(i)?1e9:0);
  if(score<best){best=score;seen=0}
  if(score===best&&Math.random()<1/++seen)result=i;
 }
 return result
}
function format(l){
 const sharp=l.d===focusDepth,soft=focusDepth&&!sharp;
 l.box.classList.toggle('soft',!!soft);l.box.classList.toggle('sharp',sharp);
 l.el.tabIndex=soft?-1:0;l.el.setAttribute('aria-hidden',String(!!soft));
 let px=(sharp?25:[0,26,18,14][l.d])*(W<540?.84:1);
 const chars=segmenter?Array.from(segmenter.segment(articles[l.id]),x=>x.segment):Array.from(articles[l.id]),cap=()=>Math.max(4,Math.floor(Math.min(340,l.bottom*(H<460?.76:.64))/(px*1.13)));
 while(px>14&&Math.ceil(chars.length/cap())*1.53*px>l.width-4)px--;
 const cols=Math.max(1,Math.floor((l.width-4)/(1.5*px)));
 const max=cols*cap(), units=chars.length>max?chars.slice(0,max-1).concat('…'):chars;
 const rows=Math.ceil(units.length/Math.ceil(units.length/cap()));
 l.el.style.fontSize=px+'px';l.el.style.setProperty('--tail',(l.d===1?110:l.d===2?80:55)+'px');
 l.el.replaceChildren();
 for(let i=0;i<units.length;){
  let end=i+rows;
  const punct=units.indexOf('、',i);
  if(!i&&rows<units.length&&units.length<=cap()*2&&punct>2&&punct+1<=cap()&&units.length-punct-1<=cap())end=punct+1;
  else if(i>0&&units.length-i<=cap())end=units.length;
  if(/^[、。！？]/.test(units[end]||''))end++;
  make('span',units.slice(i,end).join(''),'',l.el);i=end;
 }
 l.len=l.el.offsetHeight;l.el.href=url(l.id);l.el.setAttribute('aria-label',articles[l.id]+'（新しいタブで開く）')
}
function position(l){l.el.style.transform='translate3d(-50%,'+l.y.toFixed(2)+'px,0)'}
function showTip(l){
 if(active&&l!==active)leave(active);
 active=l;l.box.classList.add('over');tip.replaceChildren();
 make('div',articles[l.id],'',tip);
 clearTimeout(photoTimer);
 const src=pages[l.id].image;
 if(src)photoTimer=setTimeout(()=>{
  if(signal.aborted||lifecycle?.active===false||active!==l)return;
  const img=new Image();img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();tip.prepend(img);img.src=src;
 },230);
 const excerpt=pages[l.id].excerpt;
 if(excerpt)make('small',excerpt.length>86?excerpt.slice(0,85)+'…':excerpt,'',tip);
 tip.style.top=l.y>H*.25&&l.y+l.len>H*.75?'20px':'auto';tip.style.bottom=tip.style.top==='auto'?'18px':'auto';tip.hidden=false;
}
function leave(l){if(l!==active)return;clearTimeout(photoTimer);tip.hidden=true;if(active)active.box.classList.remove('over');active=null}
// The opening composition is curated. Subsequent titles rotate across the depths.
function layout(initial=false,keep=false){
 const before=lanes.map(l=>({id:l.id,hit:l.hit,pos:(l.y+l.len)/(l.bottom+l.len)}));
 leave(active);lanes=[];root.replaceChildren();
 const N=keep&&before.length&&W>=before.length*52&&keep!==2?before.length:Math.min(articles.length,19,Math.max(3,Math.round(W/(W<540?[110,85,65][density]:[145,105,78][density]))));
 const depths=[3,1,2,3,2,1,3,2,3,1,2,3,1,3,2,3,1,2,3];
 const opener=['因果を折り畳む','街はいつも雨のよう','束の間 冬をすいこんでいた','いくつもの週末','穏やかに不幸','時をためる魔法','接続されるまでの時間','同じ旋律が、二度目には違って聞こえる','神様のボート','世界の秘密をのぞき見る','反復にエネルギーが宿る'];
 const order=opener.slice(0,N).map(name=>articles.indexOf(name));
 if(N===1)depths[0]=1;
 if(!depths.slice(0,N).includes(focusDepth))focusDepth=0;
 doc.querySelectorAll('nav button').forEach((b,i)=>{
   b.disabled=!!i&&!depths.slice(0,N).includes(i);b.title=b.disabled?'この層に記事がありません':'';
   b.setAttribute('aria-pressed',i===focusDepth)
 });
 const y0=[.30,.14,.48,.047,.30,.55,.17,.07,.58,.23,.15,.45,.05,.32,.63,.21,.41,.07,.44];
 for(let i=0;i<N;i++){
  const d=depths[i], w=W/N, x=(i+.5)*w,bottom=H*[0,.958,.887,.818][d];
  const box=make('div','','lane',root),el=make('a','','drop',box);el.target='_blank';el.rel='noopener';
  Object.assign(box.style,{width:w+'px',height:bottom+'px',left:(x-w/2)+'px'});box.dataset.d=d;
  const id=initial?(order[i]>=0?order[i]:choose(order)):keep&&before[i]?before[i].id:choose(before.map(a=>a.id));
  if(!keep||!before[i])used[id]++;
  const l={d,width:w,x,box,el,id,bottom,velocity:[0,42,27,15][d]*(1+.12*Math.sin(i*1.7)),hit:!!(keep&&before[i]?.hit)};
  lanes.push(l);format(l);
  l.y=keep&&before[i]?before[i].pos*(bottom+l.len)-l.len:
    Math.max(12,Math.min((initial?y0[i]:random(.02,.75))*H,bottom-l.len-24));
  position(l);
  el.onpointermove=e=>{if(e.pointerType==='mouse'&&active!==l)showTip(l)};
  el.onpointerleave=()=>{if(!el.matches(':focus-visible'))leave(l)};
  el.onfocus=()=>{if(el.matches(':focus-visible')){showTip(l)}};
  el.onblur=()=>leave(l);
 }
}
function advance(dt){
 for(const l of lanes){
  l.y+=dt*l.velocity;
  if(!l.hit&&l.y+l.len+13>=l.bottom){
   l.hit=true;
   if(!focusDepth||focusDepth===l.d)waves.push({x:l.x,y:l.bottom,age:0,dur:4.6,marked:true})
  }
  if(l.y>l.bottom+4){leave(l);if(doc.activeElement===l.el)l.el.blur();l.id=choose([l.id],l);used[l.id]++;format(l);l.y=-l.len-15;l.hit=false}
  position(l)
 }
 water(dt)
}
function canAnimate(){
 return !signal.aborted&&lifecycle?.active!==false&&inView&&!stopped&&!document.hidden&&!panel.open&&!box.closest('[hidden]');
}
function frame(now){
 if(!canAnimate()){raf=0;previous=0;environmentClock.pause();return}
 if(!previous)previous=now;
 if(now-previous>=1000/60-1){advance(Math.min(.055,(now-previous)/1000)*[.56,1,1.65][speed]);previous=now}
 // Ambient time is independent of the foreground speed and density.
 if(!reduce.matches){environmentClock.tick(now);drawAmbient()}
 else environmentClock.pause();
 raf=frames.request(frame)
}
function run(){
 frames.cancel(raf);raf=previous=0;environmentClock.pause();
 if(canAnimate())raf=frames.request(frame)
}
function playback(){
 const a=$('#toggle');a.title=stopped?'雨景を再生':'雨景を一時停止';a.setAttribute('aria-label',a.title);
 a.replaceChildren();icon(make('i','','',a),stopped?'play':'pause');run()
}
$('#toggle').onclick=()=>{stopped=!stopped;playback()};
$('#shuffle').onclick=()=>{layout();$('#announce').textContent='記事を入れ替えました'};
function motionChanged(){environmentClock.pause();if(reduce.matches){stopped=true;playback()}else run()}
doc.querySelectorAll('nav button').forEach((b,i,group)=>b.onclick=()=>{
 leave(active);focusDepth=i;group.forEach(item=>item.setAttribute('aria-pressed',item===b));
 for(const l of lanes){
  const center=l.y+l.len*.5;format(l);l.y=center-l.len*.5;position(l)
 }
});
$('#close').onclick=()=>panel.close();
panel.addEventListener('close',run);
panel.onclick=e=>{if(e.target===panel){const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close()}};
$('#settings').onclick=()=>{leave(active);content.replaceChildren();settings();panel.showModal();run()};
function pickGroup(p,label,labels,cur,change){
 const g=make('div','','picker',p);g.setAttribute('role','group');g.setAttribute('aria-label',label);
 labels.forEach((t,i)=>{
  const b=make('button',t,'',g);b.setAttribute('aria-pressed',i===cur);
  b.onclick=()=>{Array.from(g.children).forEach(c=>c.setAttribute('aria-pressed',c===b));change(i)}
 })
}
function settings(){
 function line(label,choices,index,fn){
  const r=make('div','','options',content);make('strong',label,'',r);pickGroup(r,label,choices,index,fn)
 }
 line('雨量',['少なめ','ふつう','多め'],density,i=>{density=i;layout(false,2);resetWater();water(0)});
 line('速さ',['ゆっくり','ふつう','速め'],speed,i=>speed=i);
 line('風景',['山と湖','水面のみ'],landscape,i=>{landscape=i;drawScene()});
 make('p','記事名にカーソルを合わせると、降り続けたままプレビューが表示されます。押すと元記事が別タブで開きます。','',content);
 make('p','光と霧は雨の速さとは独立して、数分かけてゆっくり変わります。雨景を一時停止すると、背景もその時点で止まります。','',content);
}
const full=$('#full'),wrap=$('.wrap'),expanded=$('#expanded');
function syncSize(){
 const big=doc.fullscreenElement===wrap||expanded.open;
 wrap.classList.toggle('big',big);
 full.title=big?'全画面を解除':'全画面表示';full.setAttribute('aria-label',full.title);
 full.setAttribute('aria-pressed',String(big));icon(full.firstElementChild,big?'collapse':'expand');
}
function restore(){
 if(expanded.open)return;
 doc.append(wrap);syncSize();if(lifecycle?.active!==false)full.focus({preventScroll:true});
}
expanded.addEventListener('close',restore,{signal});

let switching=false;
full.onclick=async()=>{
 if(switching||signal.aborted||lifecycle?.active===false)return;
 leave(active);switching=true;
 try{
  if(expanded.open){expanded.close();return}
  if(doc.fullscreenElement===wrap){await document.exitFullscreen();return}
  if(document.fullscreenEnabled&&wrap.requestFullscreen){
   try{await wrap.requestFullscreen();if((signal.aborted||lifecycle?.active===false)&&doc.fullscreenElement===wrap)await document.exitFullscreen();return}catch{}
  }
  if(signal.aborted||lifecycle?.active===false)return;
  expanded.append(wrap);expanded.showModal();full.focus({preventScroll:true});
 }catch{
  if(!expanded.open&&expanded.contains(wrap))restore();
  $('#announce').textContent='画面を切り替えられませんでした。';
 }finally{switching=false;syncSize()}
};
function fullscreenKey(e){
 if(e.key==='Escape'&&!panel.open&&(expanded.open||doc.fullscreenElement===wrap)){
  e.preventDefault();full.click()
 }
}
function resize(){
 if(!scene.clientWidth||W===scene.clientWidth&&H===scene.clientHeight)return;
 const start=!W;
 W=scene.clientWidth;H=scene.clientHeight;
 drawScene();resetWater();layout(start&&!memo.lanes,!start);
 if(start&&memo.lanes){
  const saved=memo.lanes.filter(a=>index.has(a.key));
  if(saved.length>=lanes.length)lanes.forEach((l,i)=>{
    used[l.id]--;l.id=index.get(saved[i].key);format(l);
    l.y=saved[i].pos*(l.bottom+l.len)-l.len;l.hit=saved[i].hit;position(l)
  })
 }
 water(0)
}
const fit=()=>box.style.setProperty('--offset',Math.max(0,Math.round(box.getBoundingClientRect().top+window.scrollY+16))+'px');
const onActivate=lifecycle?.onActivate??(start=>start(signal));
function observeRain(activeSignal){
 const recolor=()=>{if(W&&H&&paintedDark!==darkAppearance()){drawScene();if(ctx)water(0)}};
 window.addEventListener('vivia-appearance-change',recolor,{signal:activeSignal});recolor();
 const ro=new ResizeObserver(()=>{if(!activeSignal.aborted)resize()});
 const io=new IntersectionObserver(entries=>{
  if(activeSignal.aborted)return;
  inView=entries[entries.length-1].isIntersecting;run()
 });
 window.addEventListener('resize',fit,{signal:activeSignal});
 document.addEventListener('visibilitychange',run,{signal:activeSignal});
 document.addEventListener('fullscreenchange',syncSize,{signal:activeSignal});
 document.addEventListener('keydown',fullscreenKey,{signal:activeSignal});
 reduce.addEventListener('change',motionChanged,{signal:activeSignal});
 activeSignal.addEventListener('abort',()=>{
  inView=false;run();ro.disconnect();io.disconnect();leave(active);
  if(panel.open)panel.close();if(expanded.open)expanded.close();
  if(doc.fullscreenElement===wrap)Promise.resolve(document.exitFullscreen()).catch(()=>{});
 },{once:true});
 fit();resize();syncSize();if(reduce.matches&&!stopped)motionChanged();
 ro.observe(scene);io.observe(scene);
}
signal.addEventListener('abort',()=>{
 frames.cancel(raf);environmentClock.pause();clearTimeout(photoTimer);
 if(panel.open)panel.close();if(expanded.open)expanded.close();
 Object.assign(memo,{depth:focusDepth,stopped,density,speed,landscape,environmentSeconds:environmentClock.seconds,
    used:new Map(keys.map((k,i)=>[k,used[i]])),
    lanes:lanes.map(l=>({key:keys[l.id],pos:(l.y+l.len)/(l.bottom+l.len),hit:l.hit}))});
},{once:true});
fit();resize();syncSize();playback();onActivate(observeRain)
}
