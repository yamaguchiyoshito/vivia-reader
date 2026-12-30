import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {AMBIENT_SPEC,createAmbientClock,paintAtmosphere} from '../../runtime/animation/ambient.js?v=vds030-diurnal1';

// Adapted from the vivia. rain module; article metadata comes from the static snapshot.
export function mountRain(container,pages,signal,lifecycle){
 const frames=frameScheduler.client('rain',signal,()=>lifecycle?.active!==false);
 const box=document.createElement('section');box.className='ukei';box.setAttribute('aria-label','雨景');
 container.replaceChildren(box);
 const memo={};
 const doc=box.attachShadow({mode:'open'});
 doc.innerHTML=`<style>
:host{--ink:#192822;--green:#354c3d;--muted:#46614c;--sage:#dce4d4;--rule:#ccdad1;--paper:#fcfdfb;--serif:"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif;color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP",sans-serif}
*{box-sizing:border-box}.wrap,h1,h2,p{margin:0}.wrap{display:grid;grid-template-rows:auto minmax(0,1fr);height:100vh;height:100dvh;background:var(--paper)}
button{font:inherit;color:inherit}button,a{touch-action:manipulation}button{cursor:pointer;border:none;background:none;padding:0;color:inherit}a{color:inherit}button:focus-visible,a:focus-visible{outline:3px solid #006952;outline-offset:2px}button:disabled{opacity:.5;cursor:default}
[hidden]{display:none!important}
header,.row,.action,nav{display:flex;align-items:center}
header{position:relative;justify-content:space-between;background:var(--paper);z-index:5;border-bottom:1px solid var(--rule)}
.drop{text-decoration:none;cursor:pointer}
nav{position:absolute;left:50%;transform:translateX(-50%);gap:2px}nav button{position:relative;color:#46614c;font-size:14px;min-width:65px;min-height:40px;letter-spacing:.08em}
nav button[aria-pressed=true]{color:var(--ink);font-weight:600}nav button[aria-pressed=true]:after{content:'';position:absolute;height:2px;width:25px;bottom:0;left:50%;transform:translateX(-50%);background:var(--green)}
i{display:inline-flex}i svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.row{gap:9px}.action,.button{justify-content:center;gap:8px;min-height:42px;padding:0 12px;border-radius:8px;color:var(--green);font-size:14px}.action.icon{width:42px;padding:0}.button{background:var(--green);color:white}.action:hover,nav button:hover,.action[aria-expanded=true]{background:#e9eee3}.button:hover{background:var(--ink)}
main{position:relative;isolation:isolate;overflow:hidden;background:#f5f7f3}canvas,#drops{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#drops{overflow:clip}.lane{position:absolute;top:0;overflow:clip;mask-image:linear-gradient(transparent,#000 4%,#000 94%,transparent);-webkit-mask-image:linear-gradient(transparent,#000 4%,#000 94%,transparent)}
.drop{pointer-events:auto;position:absolute;left:50%;top:0;background:transparent;writing-mode:vertical-rl;white-space:nowrap;letter-spacing:.12em;line-height:1.5;text-align:start;display:flex;align-items:center;flex-direction:column;align-items:flex-start;justify-content:center;min-width:40px;min-height:40px;color:#19352d;text-shadow:0 0 5px white,0 0 2px white,0 1px 3px white;font-family:var(--serif);font-weight:500;will-change:transform;transition:opacity .36s,color .24s}
.drop span{display:block}.drop:before{position:absolute;content:'';bottom:calc(100% + 7px);left:50%;width:1px;height:var(--tail);background:linear-gradient(transparent,currentColor);opacity:.53}
.drop:after{content:'';position:absolute;top:calc(100% + 9px);left:50%;margin-left:-.13em;width:.26em;height:.31em;border:1px solid currentColor;background:linear-gradient(145deg,transparent 10%, #fff7 28%, currentColor 100%);border-radius:62% 62% 50% 50%;opacity:.82}
.lane[data-d="2"] .drop{color:#426554}.lane[data-d="3"] .drop{color:#4e695d}
#drops .sharp .drop{color:#18382b}.lane.soft .drop{opacity:.14;filter:blur(1.3px);pointer-events:none}
#drops .over .drop{color:#124731;background:linear-gradient(90deg,transparent,#ffffffe0,transparent);outline:none}#drops .over .drop:after{outline:1px solid currentColor;outline-offset:4px}#drops .over{z-index:2;mask-image:none}
.drop:focus-visible span{outline:2px solid #167052}
#toggle{width:42px;height:42px;color:white;background:var(--green);border-radius:50%;margin-right:6px}#toggle:hover{background:var(--ink)}
#preview{z-index:4;position:absolute;bottom:24px;left:50%;transform:translateX(-50%);padding:14px 23px;pointer-events:none;text-align:center;width:max-content;max-width:min(90%,620px);background:#fffffff2;border:1px solid #ffffff;border-radius:5px;box-shadow:0 5px 26px #243d2d13;font:500 17px/1.65 var(--serif)}#preview small{display:block;font:12px/1.5 sans-serif;color:var(--muted);margin-top:4px}
dialog{border:1px solid var(--rule);background:var(--paper);width:min(470px,93vw);max-height:85vh;max-height:85dvh;border-radius:13px;padding:22px;color:inherit;box-shadow:0 16px 65px #18373222}dialog::backdrop{background:#253f302a;backdrop-filter:blur(2px)}.sheet{display:flex;flex-direction:column;gap:16px}.sheet h2{font:500 22px var(--serif)}.sheet p{font-size:14px;line-height:1.85;color:var(--muted)}.between{justify-content:space-between}.sheetHeader{position:sticky;top:-22px;background:var(--paper);z-index:2}
.picker{display:flex;gap:6px;flex-wrap:wrap}.picker button{color:var(--muted);border:1px solid var(--rule);padding:7px 11px;font-size:14px;border-radius:6px}.picker button[aria-pressed=true]{color:white;background:var(--green);text-decoration:underline;text-underline-offset:4px}
.options{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.options strong{font-weight:500;font-size:15px}
.sr{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
:host{display:block;font-size:14px;line-height:1.55;color-scheme:light}
.wrap{height:clamp(398px,calc(100dvh - var(--offset,224px)),1100px);border:1px solid var(--rule);border-radius:14px;overflow:clip}
header{min-height:56px;padding:2px 14px}#toggle{width:38px;height:38px;min-height:38px;margin:0}
.drop{font-family:var(--serif)}
#preview{max-height:58%;overflow:hidden;overflow-wrap:anywhere}
#preview img{float:left;max-width:min(22vw,120px);height:76px;object-fit:cover;margin-right:12px;border-radius:3px}
#preview small{line-height:1.65}
#expanded{inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;margin:0;border:0;border-radius:0;overscroll-behavior:contain}
.wrap.big{width:100%;height:100%;border:0;border-radius:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
@media(max-width:700px){nav{position:static;transform:none;gap:0;flex:1;justify-content:center}nav button{min-width:0;max-width:50px;flex:1;font-size:13px;letter-spacing:0}.action.icon,#toggle{width:clamp(30px,9.8vw,40px)}#toggle{height:clamp(30px,9.8vw,40px);min-height:0}.row{gap:0}header{min-height:50px;padding:0 5px}#preview{font-size:15px;padding:8px 12px}dialog{padding:14px}}
/* Quiet Instruments — contemplative content, instrumental controls */
:host{--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif);font-family:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif)}
.wrap{border:0;border-radius:var(--vds-interface-radius-panel,16px)}
.wrap.big{border-radius:0}
/* Enlarged, the rain is the whole screen, edge to edge, and the controls lie on it. */
.wrap.big{padding:0}
.wrap.big header{position:absolute;top:0;left:0;right:0;padding-top:max(8px,env(safe-area-inset-top));padding-left:max(12px,env(safe-area-inset-left));padding-right:max(12px,env(safe-area-inset-right));border:0;background:none}
.wrap.big main{position:absolute;inset:0}
header{border-bottom:0;min-height:60px;padding:8px 12px}
nav{gap:4px}
nav button{border-radius:var(--vds-interface-radius-tab,999px);min-height:44px;letter-spacing:0}
nav button[aria-pressed=true]{background:var(--sage);font-weight:500;text-decoration:underline;text-underline-offset:4px}
nav button[aria-pressed=true]:after{display:none}
.action.icon,#toggle{width:44px;height:44px;min-width:44px;min-height:44px;border-radius:50%}
.action.icon{background:#e9eee3}
#toggle{background:var(--green);color:white}
.action.icon:hover{background:var(--sage)}
#toggle:hover{background:var(--ink)}
.action,.button{border-radius:var(--vds-interface-radius-tab,999px);min-height:44px}
.drop{font-family:var(--serif);font-weight:400}
#preview{border:0;border-radius:var(--vds-interface-radius-panel,16px);font:400 17px/1.8 var(--serif)}
#preview small{font-family:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif)}
dialog{border-radius:var(--vds-interface-radius-floating,24px)}
.sheet h2{font:500 20px/1.4 var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif)}
.picker button{min-height:44px;border-radius:var(--vds-interface-radius-tab,999px);border-color:var(--muted)}
@media(max-width:700px){header{padding:4px 8px}.row{gap:4px}nav button{min-width:44px;max-width:none}}
@media(max-width:440px){header{display:grid;grid-template-columns:1fr 1fr;gap:4px}header>.row:last-child{justify-self:end}nav{grid-row:2;grid-column:1/-1;justify-content:center}nav button{flex:1;max-width:80px}#preview{font-size:16px}}
:host-context([data-appearance=dark]){--ink:var(--vv-ink);--green:var(--vv-action);--muted:var(--vv-muted);--sage:var(--vv-sage);--rule:var(--vv-rule);--paper:var(--vv-paper);color-scheme:dark}
:host-context([data-appearance=dark]) main{background:#192822}
:host-context([data-appearance=dark]) nav button{color:var(--vv-muted)}
:host-context([data-appearance=dark]) .action.icon,
:host-context([data-appearance=dark]) .action:hover,
:host-context([data-appearance=dark]) nav button:hover{background:var(--vv-sage)}
:host-context([data-appearance=dark]) .button{color:var(--vv-on-active);background:var(--vv-action)}
:host-context([data-appearance=dark]) .drop,
:host-context([data-appearance=dark]) .lane .drop,
:host-context([data-appearance=dark]) #drops .sharp .drop{color:var(--vv-ink);text-shadow:0 0 4px #101C16,0 1px 3px #101C16}
:host-context([data-appearance=dark]) #drops .over .drop{color:var(--vv-ink);background:var(--vv-paper)}
:host-context([data-appearance=dark]) #preview{background:var(--vv-paper);border-color:var(--vv-rule);color:var(--vv-ink)}
:host-context([data-appearance=dark]) button:focus-visible,
:host-context([data-appearance=dark]) a:focus-visible{outline-color:var(--vv-focus)}

 
:host-context([data-appearance=dark]) #toggle,
:host-context([data-appearance=dark]) .picker button[aria-pressed=true]{color:var(--vv-on-active);background:var(--vv-action)}
:host-context([data-appearance=dark]) #toggle:hover,
:host-context([data-appearance=dark]) .button:hover{background:var(--vv-muted)}
:host-context([data-appearance=dark]) nav button[aria-pressed=true]{color:var(--vv-ink);background:var(--vv-sage)}
:host-context([data-appearance=dark]) .action[aria-expanded=true]{background:var(--vv-sage)}
:host-context([data-appearance=dark]) .drop:focus-visible span{outline-color:var(--vv-focus)}

</style><dialog id="expanded" aria-label="雨景"></dialog><div class="wrap">
<header><div class="row"><button class="action icon" id="toggle"></button><button class="action icon" id="shuffle" title="記事を入れ替える" aria-label="記事を入れ替える"><i data-i="shuffle"></i></button></div>
<nav aria-label="ピントを合わせる距離"><button aria-pressed="true">全景</button><button aria-pressed="false">前景</button><button aria-pressed="false">中景</button><button aria-pressed="false">背景</button></nav>
<div class="row"><button id="settings" title="雨の設定" aria-label="雨の設定" class="action icon"><i data-i="settings"></i></button><button id="full" class="action icon"><i></i></button></div>
</header>
<main aria-label="降ってくる記事名"><canvas id="view" aria-hidden="true"></canvas><canvas id="atmosphere" aria-hidden="true"></canvas><canvas id="rain" aria-hidden="true"></canvas><div id="drops"></div><div id="preview" hidden></div></main>
<div id="announce" class="sr" role="status"></div>
<dialog id="panel" aria-labelledby="pTitle"><div class="sheet"><div class="row between sheetHeader"><h2 id="pTitle">雨の設定</h2><button autofocus class="action icon" id="close" aria-label="閉じる"><i data-i="x"></i></button></div><div id="content" class="sheet"></div></div></dialog>
</div>

`;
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
