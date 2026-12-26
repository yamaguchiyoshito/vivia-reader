import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {DIVE_SPEC as S,clamp,smooth,lerp,mulberry,diveArticles,chooseTitles,batches,fitCount,wrapText,readEnds,releaseAt,riseSpeed,createWaves,focusAt,depthAt,exposureAt,zenithAt,veilAt,pitchFor,velocityAt,recede,createTuft,stepBlade,tracePoints,swellAt,faceAt,leafWidth} from './model.js?v=dive1';
import {createWater,createFlatWater} from './water.js?v=dive1';

const styles=`
:host{display:block;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:#f1f5ee;font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.lake{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--lake-offset,152px)),1000px);background:#0c1612;font-family:var(--serif);touch-action:none;cursor:crosshair;color-scheme:dark}
.lake canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#ink{z-index:1}
.titles{position:absolute;inset:0;z-index:2;transition:opacity .25s}
.titles.leaving{opacity:0;pointer-events:none}
.title{position:absolute;transform:translate(-50%,-50%);max-width:min(70%,30em);min-width:44px;min-height:44px;padding:8px 12px;border:0;background:none;color:#eef3ea;font:500 clamp(17px,1.6vw,23px)/1.6 var(--serif);letter-spacing:.03em;text-align:center;cursor:pointer;text-wrap:balance;line-break:strict}
.title:hover,.title:focus-visible{color:#fff}
:focus-visible{outline:2px solid #cfe0d2;outline-offset:3px;border-radius:10px}
.up{position:absolute;left:0;top:0;width:100%;height:20%;z-index:3;border:0;background:none;cursor:pointer}
.up:focus-visible{outline-offset:-6px}
.hint{position:absolute;left:28px;bottom:22px;right:120px;z-index:3;margin:0;color:#dce4d4;font:13.5px/1.6 var(--sans);opacity:.86;pointer-events:none;transition:opacity 1.2s}
.hint.quiet{opacity:0}
.source{position:absolute;right:14px;bottom:8px;z-index:4;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#dce4d4;opacity:.78}.source:hover,.source:focus-visible{opacity:1}.source svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.still{position:absolute;z-index:2;left:50%;top:26%;bottom:16%;transform:translateX(-50%);width:min(86%,36em);margin:0;padding:0;list-style:none;display:grid;align-content:space-evenly;gap:12px;overflow:auto;color:#f6f9f3;font:500 clamp(15.5px,1.4vw,20px)/1.65 var(--serif);text-align:center}
.next{position:absolute;z-index:4;left:50%;bottom:54px;transform:translateX(-50%);min-height:44px;padding:0 16px;border:0;border-radius:22px;background:#f5f5ed24;color:#f1f5ee;font:13px/1 var(--sans);cursor:pointer}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:540px){.hint{left:16px;bottom:18px;font-size:12.5px;right:96px}.source{right:8px;bottom:6px}.title{max-width:78%}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const markup=`<div class="lake" id="lake"><h2 class="sr">水底</h2>
<canvas id="water" aria-hidden="true"></canvas><canvas id="ink" aria-hidden="true"></canvas>
<div class="titles" id="titles" role="group" aria-label="落ちる記事を選ぶ"></div>
<button class="up" id="up" type="button" aria-label="水面へ戻る" hidden></button>
<ol class="still" id="still" hidden></ol>
<button class="next" id="next" type="button" hidden>次の文へ</button>
<section class="sr" id="text" aria-live="polite"><h3 id="article"></h3><ol id="lines"></ol></section>
<p class="hint" id="hint"></p><a class="source" id="source" aria-label="元の記事を開く" title="元の記事を開く" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6H6v12h12v-4M13 5h6v6M19 5l-8 8"/></svg></a></div>`;
const HINT={surface:'題名を押すと、その一本の中に落ちる。',under:'水に触れると泡が立つ。文はほどけて光へ昇る。光を押すと水面へ。',still:'文は順に入れ替わる。上の光を押すと水面へ。'};
const SLOTS={wide:[[.27,.3],[.67,.23],[.5,.52],[.23,.72],[.75,.74]],narrow:[[.38,.2],[.6,.36],[.5,.52],[.36,.68],[.62,.83]]};

export function mountDive(panel,library,signal,lifecycle){
  const frames=frameScheduler.client('dive',signal,()=>lifecycle?.active!==false);
  const articles=diveArticles(library);
  if(!articles.length)throw Error('No article is deep enough');
  const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
  root.innerHTML='<style>'+styles+'</style>'+markup;panel.replaceChildren(host);
  const $=id=>root.getElementById(id),lake=$('lake'),ink=$('ink'),ctx=ink.getContext('2d');
  if(!ctx)throw Error('Canvas unavailable');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'),random=Math.random,waves=createWaves(),L=S.letter,B=S.bubble,V=S.vortex,Q=S.quality;
  const gauss=()=>(random()+random()+random()+random()-2)*.87,u=[0,0,0];
  let water=createWater($('water'),waves);
  if(water.mode==='failed'){const fresh=document.createElement('canvas');fresh.id='water';fresh.setAttribute('aria-hidden','true');const reason=water.reason;$('water').replaceWith(fresh);water=createFlatWater(fresh,reason)}
  lake.dataset.diveWater=water.mode;if(water.reason)lake.dataset.diveReason=water.reason;
  let W=0,H=0,dpr=1,narrow=false,Y0=0,X0=0,serif='serif',tanV=1;
  let state='surface',clock=0,T=0,fall=0,plungeAt=-99,last=null,raf=0,visible=false,active=false,quality=0,every=1,frameNo=0,slow=[],seen=new Set();
  let started=false,weedDt=0,soft=null,softCtx=null,article=null,groups=[],group=0,groupAt=0,cursor=0,taken=0,chars=[],words=[],sents=[],bubbles=[],vortices=[],fore=[],pops=[],lastPop=0,ribbons=null,drag=null,sprites=[];
  const inkMemo=new Map();let inkMax=0;
  function scratch(w,h){if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c}
  function inkRaw(ch,font){const o=scratch(28,28),c=o.getContext('2d',{willReadFrequently:true});c.font=font;c.textAlign='center';c.textBaseline='middle';c.fillText(ch,14,14);const d=c.getImageData(0,0,28,28).data;let s=0;for(let i=3;i<d.length;i+=4)s+=d[i];return s}
  // how much ink a letter carries, against a dense kanji: heavier letters lag the water and let go later
  function inkOf(ch,font){if(!inkMax)inkMax=inkRaw('機',font)||1;if(!inkMemo.has(ch))inkMemo.set(ch,Math.min(1,inkRaw(ch,font)/inkMax));return inkMemo.get(ch)}
  function makeSprite(px){const d=Math.ceil(px*2.6),o=scratch(d,d),c=o.getContext('2d'),m=d/2;c.beginPath();c.arc(m,m,px,0,6.283);c.clip();
    let g=c.createRadialGradient(m,m,px*.35,m,m,px);g.addColorStop(0,'rgba(220,240,228,.03)');g.addColorStop(.8,'rgba(220,240,228,.12)');g.addColorStop(1,'rgba(235,248,240,.3)');c.fillStyle=g;c.fillRect(0,0,d,d);
    g=c.createRadialGradient(m-px*.5,m-px*.62,0,m-px*.5,m-px*.62,px*.95);g.addColorStop(0,'rgba(255,255,255,.5)');g.addColorStop(.35,'rgba(255,255,255,.14)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,d,d);
    return {p:px/2,o}}
  for(const p of[2,4,7,10,16])sprites.push(makeSprite(p*2));

  // --- the surface, before the plunge
  function offerTitles(){
    const picks=chooseTitles(articles,random,S.batch.titles,seen),slots=narrow?SLOTS.narrow:SLOTS.wide,box=$('titles');
    box.replaceChildren();box.classList.remove('leaving');box.hidden=false;
    picks.forEach((a,i)=>{const b=document.createElement('button');b.type='button';b.className='title';b.textContent=a.title;b.style.left=slots[i][0]*100+'%';b.style.top=slots[i][1]*100+'%';
      b.addEventListener('click',()=>plunge(a,slots[i]));box.append(b)});
  }
  function toSurface(focus=false){
    state='surface';article=null;chars=[];words=[];sents=[];bubbles=[];vortices=[];fore=[];pops=[];drag=null;
    $('up').hidden=true;$('still').hidden=true;$('next').hidden=true;$('source').hidden=true;$('article').textContent='';$('lines').replaceChildren();
    setHint(HINT.surface);offerTitles();lake.dataset.diveState=state;paint();run();
    if(focus)$('titles').querySelector('button')?.focus();
  }
  function setHint(text){const el=$('hint');el.textContent=text;el.classList.remove('quiet')}
  function plunge(a,slot){
    if(state!=='surface')return;
    article=a;seen.add(a.id);if(seen.size>articles.length-S.batch.titles)seen.clear();
    groups=batches(a.sentences,narrow?S.batch.narrow:S.batch.wide);group=0;cursor=0;taken=0;X0=W*clamp(slot[0],.3,.7);
    $('titles').classList.add('leaving');$('article').textContent=a.title;
    const link=$('source');link.href=sourceURL(a.title);link.target='_blank';link.rel='noopener';link.hidden=false;
    if(reduce.matches){state='still';$('titles').hidden=true;$('up').hidden=false;setHint(HINT.still);showStill();lake.dataset.diveState=state;paint();$('up').focus();return}
    state='falling';fall=0;lake.dataset.diveState=state;run();
  }
  function enter(){
    state='under';T=0;plungeAt=clock;$('titles').hidden=true;$('up').hidden=false;setHint(HINT.under);lake.dataset.diveState=state;
    bubbles=[];vortices=[];fore=[];pops=[];
    const g=narrow?V.gammaNarrow:V.gamma,half=narrow?V.halfNarrow:V.half;
    // the plunge leaves a pair of opposite vortices under the entry, and smaller eddies shed along its path
    vortices.push({x:X0-half,y:Y0+30,g,born:.04,rc0:V.core},{x:X0+half,y:Y0+30,g:-g,born:.04,rc0:V.core});
    for(let i=0;i<V.eddies;i++)vortices.push({x:X0+gauss()*half*2.2,y:Y0+40+random()*H*.42,g:(random()<.5?-1:1)*g*(.1+.22*random()),born:.1+random()*.7,rc0:14+random()*16});
    for(let i=0,n=narrow?B.entryNarrow:B.entry;i<n;i++)bubbles.push({sz:.9+Math.pow(random(),4.5)*(narrow?8:10),x:0,y:0,vx:0,vy:0,born:.02+random()*.55,live:false,dead:false,entry:true,wob:random()*6.283});
    for(let i=0,n=narrow?70:130;i<n;i++)fore.push({x:W*random(),y:H*(.1+1.1*random()),v:500+random()*800,r:2.5+Math.pow(random(),3)*9,wob:random()*6.283});
    layout(true);$('up').focus({preventScroll:true});
  }
  // --- one batch of sentences: where each letter belongs, when it may be read, when it lets go
  function layout(first){
    chars=[];words=[];sents=[];groupAt=T;
    const size=narrow?15.5:20,font=`500 ${size}px ${serif}`,max=narrow?W*.8:Math.min(W*.5,640),lh=narrow?25:32,top=H*(narrow?.3:.32),bottom=H*.84,most=narrow?S.batch.narrow:S.batch.wide;
    ctx.font=font;const measure=s=>ctx.measureText(s).width,coming=article.sentences.slice(cursor,cursor+most).map(t=>wrapText(t,measure,max));
    // only as many sentences as the dark water between the light and the bed can hold
    taken=fitCount(coming.map(b=>b.length),lh,lh*.7,bottom-top,most);
    const texts=article.sentences.slice(cursor,cursor+taken),blocks=coming.slice(0,taken),total=blocks.reduce((n,b)=>n+b.length*lh,0),gap=taken>1?Math.min(lh*1.6,(bottom-top-total)/(taken-1)):0;
    const offs=narrow?[0]:[-.13,.09,-.05,.15,0,-.11,.1,-.04,.07,.02,-.08];
    const seg=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'word'}):null;
    let y=(top+bottom-total-gap*(taken-1))/2;
    texts.forEach((text,i)=>{
      const b=blocks[i],cx=W*(.5+offs[i%offs.length]),sent={n:0,tx:0,ty:0,m:0};sents.push(sent);
      const wordOf=[];for(const part of seg?seg.segment(text):[...text].map(segment=>({segment}))){const w={sent,tx:0,ty:0,m:0};words.push(w);for(const ch of part.segment)wordOf.push(w)}
      let ci=0;b.forEach((line,j)=>{let x=cx-measure(line)/2;for(const ch of line){const cw=measure(ch),k=inkOf(ch,font);
        chars.push({ch,font,tx:x+cw/2,ty:y+j*lh+lh/2,word:wordOf[ci++]??wordOf.at(-1),sent,x:0,y:0,vx:0,vy:0,th:gauss()*2,om:0,ink:k,tau:L.dragMin+L.dragInk*k,
          born:groupAt+(first?.05+random()*.6:random()*1.2),live:false,gone:false,fr:0,a:first?1:0,ph:random()*6.283,spin:(random()-.5)*1.6,vt:riseSpeed(k)});sent.n++;x+=cw}});
      y+=b.length*lh+gap;
    });
    const ends=readEnds(sents.map(s=>s.n),groupAt+(first?L.formed:L.formedLater));
    sents.forEach((s,i)=>{s.readEnd=ends[i]});
    for(const c of chars)c.rel=releaseAt(c.sent.readEnd,c.ink,random());
    const list=$('lines');list.replaceChildren(...texts.map(t=>{const li=document.createElement('li');li.textContent=t;return li}));
    lake.dataset.diveBatch=(cursor+1)+'-'+(cursor+taken)+'/'+article.sentences.length;lake.dataset.diveReadEnd=ends.at(-1).toFixed(1);
  }
  function showStill(){
    const texts=groups[group],make=t=>{const li=document.createElement('li');li.textContent=t;return li};
    $('still').replaceChildren(...texts.map(make));$('still').hidden=false;$('lines').replaceChildren(...texts.map(make));
    $('next').hidden=groups.length<2;lake.dataset.diveBatch=String(group+1)+'/'+groups.length;
  }
  // --- touching the water: air is dragged in where the hand goes, and the water turns behind it
  function stir(x,y,vx,vy,dt,first){
    const sp=Math.hypot(vx,vy);let n=(first?B.burst:0)+(B.perSecond+sp*B.perSpeed)*dt;n=Math.floor(n)+(random()<n%1?1:0);
    for(let i=0;i<n&&bubbles.length<B.max;i++)bubbles.push({sz:.8+Math.pow(random(),3.2)*6.5,x:x+gauss()*12,y:Math.max(Y0+14,y+gauss()*12),vx:vx*.5+gauss()*(first?260:120),vy:vy*.5+gauss()*(first?260:120),born:T,live:true,dead:false,wob:random()*6.283});
    if(sp>60&&(first||T-(drag?.spun??-9)>.25)){const nx=-vy/sp,ny=vx/sp,g=Math.min(sp,1600)*95;if(drag)drag.spun=T;
      vortices.push({x:x+nx*30,y:Math.max(Y0+20,y+ny*30),g,born:T,rc0:20},{x:x-nx*30,y:Math.max(Y0+20,y-ny*30),g:-g,born:T,rc0:20});
      if(vortices.length>V.max)vortices.splice(0,vortices.length-V.max)}
    $('hint').classList.add('quiet');lake.dataset.diveBubbles=String(bubbles.reduce((n,b)=>n+(b.live&&!b.dead?1:0),0));
  }
  function pop(x){if(clock-lastPop<.12)return;lastPop=clock;pops.push([(x-W/2)/W*4,.4+random()*1.6,clock]);if(pops.length>3)pops.shift()}
  function step(dt){
    T+=dt;
    // vortices carry one another
    for(const v of vortices){if(T<v.born)continue;v.skip=true;velocityAt(vortices,v.x,v.y,T,Y0,u);v.skip=false;
      const age=T-v.born,g=v.g*Math.exp(-age/V.tau),d=2*(v.y-Y0)+1e-3;v.ux=u[0]+g/(6.2832*d)*(1-Math.exp(-d*d/(v.rc0*v.rc0+4*V.nu*age)));v.uy=u[1]}
    for(const v of vortices){if(T<v.born)continue;v.x+=v.ux*dt;v.y=Math.max(Y0+12,v.y+v.uy*dt)}
    // letters: drag towards the water's velocity, buoyancy towards the depth where their sentence rests,
    // and weak threads to their word and their sentence. Their own weight rights them.
    const tb=T-groupAt+(group?1.5:0),kk=smooth((tb-L.start)/L.ramp)*(1+L.firm*smooth((tb-3)/3));
    for(const w of words){w.cx=w.cy=w.ax=w.ay=0;w.m=0}for(const s of sents){s.cx=s.cy=s.ax=s.ay=0;s.m=0}
    let left=0;
    for(const c of chars){if(c.gone)continue;left++;
      if(!c.live){if(T<c.born)continue;c.live=true;
        if(group){c.x=W*(.12+.76*random());c.y=lerp(Y0+H*.25,H*.92,random());c.vx=gauss()*30;c.vy=gauss()*30}
        else{c.x=X0+gauss()*16;c.y=Y0+14+random()*46;c.vx=gauss()*160;c.vy=650+random()*800}}
      if(c.a<1)c.a=Math.min(1,c.a+dt/1.1);
      c.fr=smooth((T-c.rel)/L.loosen);if(c.fr>0&&c.relY===undefined)c.relY=c.y;if(c.fr>.02)continue;
      const w=c.word,s=c.sent;w.cx+=c.x;w.cy+=c.y;w.ax+=c.tx;w.ay+=c.ty;w.m++;s.cx+=c.x;s.cy+=c.y;s.ax+=c.tx;s.ay+=c.ty;s.m++}
    for(const w of words)if(w.m){w.cx/=w.m;w.cy/=w.m;w.tx=w.ax/w.m;w.ty=w.ay/w.m}
    for(const s of sents)if(s.m){s.cx/=s.m;s.cy/=s.m;s.tx=s.ax/s.m;s.ty=s.ay/s.m;s.fx=L.kX*(s.tx-s.cx);s.fy=L.N2*(s.ty-s.cy)}
    for(const c of chars){if(!c.live||c.gone)continue;velocityAt(vortices,c.x,c.y,T,Y0,u);
      const w=c.word,s=c.sent,hold=1-c.fr,kq=kk*hold*(w.m&&s.m?1:0);
      let ax=(u[0]-c.vx)/c.tau,ay=(u[1]-c.vy)/c.tau;
      if(kq){ax+=kq*(L.kWord*(w.cx+(c.tx-w.tx)-c.x)+L.kSent*(s.cx+(w.tx-s.tx)-w.cx))+kk*s.fx*hold;ay+=kq*(L.kWord*(w.cy+(c.ty-w.ty)-c.y)+L.kSent*(s.cy+(w.ty-s.ty)-w.cy))+s.fy*Math.max(.35,kk)*hold}
      ax+=c.fr*(c.vt*.45/c.tau)*Math.sin(T*2.1+c.ph);ay-=c.fr*c.vt/c.tau;
      c.vx+=ax*dt;c.vy+=ay*dt;c.x+=c.vx*dt;c.y+=c.vy*dt;
      if(c.y<Y0+12){if(c.fr>0){c.gone=true;pop(c.x);continue}c.y=Y0+12;if(c.vy<0)c.vy*=-.2}
      if(c.x<14){c.x=14;c.vx=Math.abs(c.vx)*.3}if(c.x>W-14){c.x=W-14;c.vx=-Math.abs(c.vx)*.3}
      if(c.y>H-10){c.y=H-10;c.vy=-Math.abs(c.vy)*.3}
      c.th+=(u[2]*.5+c.fr*c.spin-c.th/L.right*Math.max(.25,kk)*hold)*dt}
    // bubbles: carried by the same water, rising at their own terminal speed, gone at the surface
    for(const b of bubbles){if(b.dead)continue;
      if(!b.live){if(T<b.born)continue;b.live=true;b.x=X0+gauss()*24;b.y=Y0+12+random()*70;b.vx=gauss()*220;b.vy=500+random()*1000}
      velocityAt(vortices,b.x,b.y,T,Y0,u);const rise=B.riseA+B.riseB*b.sz;
      b.vx+=(u[0]+(10+7*b.sz)*Math.sin(T*(9-b.sz*.35)+b.wob)-b.vx)/B.relax*dt;b.vy+=(u[1]-rise-b.vy)/B.relax*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.y<Y0+b.sz){b.dead=true;if(b.sz>3&&!b.entry)pop(b.x)}}
    if(bubbles.length>B.max/2&&bubbles[0].dead)bubbles=bubbles.filter(b=>!b.dead);
    if(!left&&chars.length){if(cursor+taken<article.sentences.length){cursor+=taken;group++;layout(false)}else{chars=[];lake.dataset.diveBatch='done';setHint('光を押すと水面へ。')}}
  }
  // --- drawing
  function waterFrame(){
    const seed=Math.floor(clock*20)%64;
    if(state==='surface'||state==='falling'){
      const k=state==='falling'?smooth(fall/.3):0;
      water.render({t:clock,depth:lerp(1.7,.14,k*k),tanV,pitch:-1.02,exposure:1.9,veil:smooth((fall-.16)/.14),above:true,seed,zenith:.1});
    }else{
      const t=state==='still'?30:T,zen=zenithAt(t),e=clock-plungeAt;
      water.render({t:clock,depth:depthAt(t),tanV,pitch:pitchFor(zen,tanV),exposure:exposureAt(t),veil:state==='still'?0:veilAt(t),seed,zenith:zen,
        rings:[[-.1,.3,plungeAt],[.22,.05,plungeAt+.08],[0,.4,plungeAt+.05],...pops].map(r=>e>12&&r[2]<plungeAt+1?null:r)});
    }
  }
  function drawBubble(b){
    if(b.sz<1.8){ctx.globalAlpha=.6;ctx.beginPath();ctx.arc(0,0,b.sz*.7,0,6.283);ctx.fill();return}
    const sp=sprites.find(s=>s.p>=b.sz)??sprites.at(-1),d=sp.o.width*(b.sz/sp.p)/2,fl=clamp((b.sz-3)/12)*.3,q=fl*.5*Math.sin(T*11+b.wob);
    ctx.globalAlpha=.9;ctx.rotate(.25*Math.sin(T*(9-b.sz*.35)+b.wob));ctx.scale(1+fl+q,1-fl*.6-q);ctx.drawImage(sp.o,-d/2,-d/2,d,d);
  }
  // waterweed: tape grass in three distances. Near the eye one or two leaves pass as blurred shadow; in the middle the tufts
  // are seen leaf by leaf; far off a patch dissolves into the colour of the water. Roots are below the frame.
  function growWeeds(){
    const r=mulberry(31),tuft=o=>createTuft(r,o);
    ribbons=narrow?[...tuft({x:W*1.06,y:H+90,leaves:1,length:H*1.1,width:40,spread:.05,lean:-.45,layer:0,curl:.9}),
        ...tuft({x:W*.08,y:H+40,leaves:12,length:H*.95,width:8,spread:.3,lean:.02,layer:1}),...tuft({x:W*.7,y:H+30,leaves:9,length:H*.7,width:7,spread:.3,lean:-.1,layer:1}),
        ...tuft({x:W*.4,y:H+6,leaves:9,length:H*.2,width:2.2,spread:.4,layer:2}),...tuft({x:W*.62,y:H+6,leaves:7,length:H*.16,width:2,spread:.4,layer:2})]
      :[...tuft({x:-W*.06,y:H+140,leaves:1,length:H*1.5,width:84,spread:.08,lean:-.1,layer:0,curl:.3}),...tuft({x:W*.97,y:H+120,leaves:1,length:H*1.2,width:66,spread:.08,lean:-.05,layer:0,curl:.3}),
        ...tuft({x:W*.13,y:H+50,leaves:18,length:H*1.2,width:12,spread:.3,lean:.02,layer:1}),...tuft({x:W*.23,y:H+36,leaves:9,length:H*.62,width:9,spread:.34,lean:0,layer:1}),
        ...tuft({x:W*.76,y:H+44,leaves:15,length:H*.95,width:11,spread:.3,lean:-.12,layer:1}),...tuft({x:W*.86,y:H+30,leaves:8,length:H*.6,width:8.5,spread:.3,lean:-.2,layer:1}),
        ...tuft({x:W*.34,y:H+8,leaves:12,length:H*.24,width:2.6,spread:.4,layer:2}),...tuft({x:W*.47,y:H+8,leaves:9,length:H*.17,width:2.2,spread:.4,layer:2}),
        ...tuft({x:W*.63,y:H+8,leaves:13,length:H*.26,width:2.6,spread:.4,layer:2}),...tuft({x:W*.71,y:H+8,leaves:8,length:H*.18,width:2.2,spread:.4,layer:2})];
    for(let i=0;i<240;i++)for(const b of ribbons)stepBlade(b,quiet,1/30); // let them find how they lie in the lake's own drift
  }
  const quiet=(x,y,out)=>{out[0]=swellAt(x,0,W,(H-y)/H);out[1]=0;return out};
  function flowAt(x,y,out){
    if(state==='under'){velocityAt(vortices,x,y,T,Y0,out);out[0]*=.6;out[1]*=.6}else{out[0]=0;out[1]=0}
    out[0]+=swellAt(x,clock,W,(H-y)/H);return out;
  }
  // the outline of one leaf: the chain of joints smoothed, with the width a ribbon shows as it twists
  const SUB=3,edgeL=[],edgeR=[];
  function outline(b,scale){
    const n=b.th.length,m=n*SUB;edgeL.length=0;edgeR.length=0;
    for(let i=0;i<=m;i++){
      const s=i/m,f=s*n,j=Math.min(n-1,Math.floor(f)),u=f-j,x0=b.xs[Math.max(0,j-1)],x1=b.xs[j],x2=b.xs[j+1],x3=b.xs[Math.min(n,j+2)],y0=b.ys[Math.max(0,j-1)],y1=b.ys[j],y2=b.ys[j+1],y3=b.ys[Math.min(n,j+2)],u2=u*u,u3=u2*u;
      const x=.5*(2*x1+(x2-x0)*u+(2*x0-5*x1+4*x2-x3)*u2+(3*x1-x0-3*x2+x3)*u3),y=.5*(2*y1+(y2-y0)*u+(2*y0-5*y1+4*y2-y3)*u2+(3*y1-y0-3*y2+y3)*u3);
      let dx=.5*((x2-x0)+2*(2*x0-5*x1+4*x2-x3)*u+3*(3*x1-x0-3*x2+x3)*u2),dy=.5*((y2-y0)+2*(2*y0-5*y1+4*y2-y3)*u+3*(3*y1-y0-3*y2+y3)*u2);const d=Math.hypot(dx,dy)||1;dx/=d;dy/=d;
      const half=b.w*leafWidth(s)*(.34+.66*Math.abs(faceAt(b,s,clock)))*scale/2;
      edgeL.push(x+dy*half,y-dx*half);edgeR.push(x-dy*half,y+dx*half);
    }
  }
  function leafPath(c){
    c.beginPath();c.moveTo(edgeL[0],edgeL[1]);for(let i=2;i<edgeL.length;i+=2)c.lineTo(edgeL[i],edgeL[i+1]);
    for(let i=edgeR.length-2;i>=0;i-=2)c.lineTo(edgeR[i],edgeR[i+1]);c.closePath();
  }
  // light through a leaf: the leaf is a few cells thick, so where the light stands behind it the leaf is green,
  // brighter at the thin edge than along the middle. It never leaves the colour of the water.
  const LEAF=[[4,13,10],[66,118,80]],EDGE=[[8,22,16],[112,160,118]],STOPS=6;
  function leafFill(c,b,depth,lit,from,alpha){
    const n=b.th.length,g=c.createLinearGradient(b.xs[0],b.ys[0],b.xs[n],b.ys[n]);
    for(let i=0;i<STOPS;i++){
      const s=i/(STOPS-1),j=Math.round(s*n),x=b.xs[j],y=b.ys[j],face=faceAt(b,s,clock),off=(x-W/2)/(W*.5);
      const behind=smooth((H*.9-y)/(H*.75))*(.6+.4*Math.exp(-off*off)),gather=lit?smooth((focusAt(waves,(x-W/2)/W*4,.5+b.layer*.5,Math.max(depth-.4-(H-y)/500,.1),clock)-1.3)/1.8):0;
      const k=clamp(behind*(face>0?1:.6)+gather*.22);
      g.addColorStop(s,'rgba('+(lerp(from[0][0],from[1][0],k)|0)+','+(lerp(from[0][1],from[1][1],k)|0)+','+(lerp(from[0][2],from[1][2],k)+gather*8|0)+','+alpha+')');
    }
    c.fillStyle=g;c.fill();
  }
  function weeds(depth,dt){
    if(!ribbons)growWeeds();
    if(dt>0)for(const b of ribbons)stepBlade(b,flowAt,dt);
    const q=1/10,sw=Math.ceil(W*q),sh=Math.ceil(H*q),lit=state!=='still';
    if(!soft||soft.width!==sw||soft.height!==sh){soft=scratch(sw,sh);softCtx=soft.getContext('2d')}
    softCtx.setTransform(q,0,0,q,0,0);softCtx.clearRect(0,0,W,H);softCtx.fillStyle='rgba(2,8,6,.62)';
    for(const b of ribbons)if(b.layer===2){outline(b,1);leafPath(ctx);leafFill(ctx,b,depth,lit,LEAF,.34)}
    for(const b of ribbons)if(b.layer===1){outline(b,1);leafPath(ctx);leafFill(ctx,b,depth,lit,EDGE,.9);if(b.w>3){outline(b,.6);leafPath(ctx);leafFill(ctx,b,depth,lit,LEAF,.8)}}
    for(const b of ribbons)if(b.layer===0){outline(b,1);leafPath(softCtx);softCtx.fill()}
    ctx.globalAlpha=1;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(soft,0,0,W,H);
  }
  function paint(){
    if(!W)return;
    if(frameNo++%every===0||state!=='under')waterFrame();
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
    if(state==='surface'||state==='falling')return;
    const t=state==='still'?30:T,zenY=H*zenithAt(t);
    weeds(depthAt(t),weedDt);weedDt=0;
    if(state==='still')return;
    ctx.fillStyle='#eef7f0';
    for(const b of bubbles){if(!b.live||b.dead)continue;ctx.save();ctx.translate(b.x,b.y);drawBubble(b);ctx.restore()}
    ctx.globalAlpha=1;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='rgba(3,12,9,.9)';ctx.shadowBlur=9;ctx.fillStyle='#f6f9f3';
    for(const c of chars){if(!c.live||c.gone)continue;
      const k=c.fr>0?smooth((c.relY-c.y)/Math.max(40,c.relY-Y0)):0,m=recede(c.x,c.y,k,W,H,Y0,zenY),sp=Math.hypot(c.vx,c.vy);
      ctx.globalAlpha=c.a*lerp(1,.66,clamp(sp/420))*(c.fr>0?clamp((c.y-Y0-12)/L.fade)*(1-.55*smooth((c.relY-c.y)/300)):1);ctx.font=c.font;
      if(Math.abs(c.th)<.006&&m[2]===1){ctx.fillText(c.ch,m[0],m[1]);continue}
      ctx.save();ctx.translate(m[0],m[1]);ctx.scale(m[2],m[2]);ctx.rotate(c.th);ctx.fillText(c.ch,0,0);ctx.restore()}
    ctx.shadowBlur=0;ctx.globalAlpha=1;
    // the air dragged down with the eye, torn upward as the clouded water clears
    const veil=veilAt(T);
    if(veil>0){const e=T-.0,tau=.55;for(const b of fore){const y=b.y-b.v*tau*(1-Math.exp(-e/tau))-70*e,x=b.x+18*Math.sin(e*6+b.wob);if(y<-60)continue;
      const sp=sprites.at(-1),d=sp.o.width*(b.r/sp.p)/2;ctx.globalAlpha=Math.min(1,veil*1.5)*.9;ctx.drawImage(sp.o,x-d/2,y-d/2,d,d)}ctx.globalAlpha=1}
  }
  // --- time
  function tune(ms){
    if(water.mode!=='webgl2'||state!=='under'||T<2)return;
    slow.push(ms);if(slow.length<Q.window)return;
    const mean=slow.reduce((a,b)=>a+b,0)/slow.length;slow=[];
    if(mean>Q.slowFrameMs&&quality<Q.scales.length-1){quality++;resize()}
    else if(mean>Q.verySlowFrameMs&&every<4)every++;
    lake.dataset.diveScale=String(Q.scales[quality]);lake.dataset.diveEvery=String(every);
  }
  function frame(now){
    raf=0;if(!canRun())return;
    const dt=last===null?0:Math.min(.05,(now-last)/1000);if(last!==null)tune(now-last);last=now;clock+=dt;weedDt+=dt;
    if(state==='falling'){fall+=dt;if(fall>=.3)enter()}
    else if(state==='under'){const target=T+dt;while(T+S.step<=target+1e-9)step(S.step)}
    paint();lake.dataset.diveTime=clock.toFixed(2);raf=frames.request(frame);
  }
  // The smoke test and review films step the same clock by hand, so that slow machines show the same dive.
  host.advance=seconds=>{for(let left=seconds;left>1e-9;left-=1/30){const dt=Math.min(1/30,left);clock+=dt;weedDt+=dt;
    if(state==='falling'){fall+=dt;if(fall>=.3)enter()}else if(state==='under'){const target=T+dt;while(T+S.step<=target+1e-9)step(S.step)}}
    frameNo=0;paint();lake.dataset.diveTime=clock.toFixed(2)};
  function canRun(){return active&&!signal.aborted&&lifecycle?.active!==false&&visible&&!panel.hidden&&!document.hidden&&!reduce.matches&&state!=='still'}
  function run(){if(raf){frames.cancel(raf);raf=0}last=null;slow=[];if(canRun())raf=frames.request(frame)}
  function resize(){
    const box=lake.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);if(!w||!h)return;
    const changed=w!==W||h!==H;W=w;H=h;dpr=Math.min(devicePixelRatio||1,2);narrow=W<S.batch.narrowBelow;Y0=Math.round(H*S.surfaceLine);
    tanV=Math.tan((narrow?S.water.fovNarrow:S.water.fovWide)*Math.PI/180);serif=getComputedStyle(lake).fontFamily||'serif';
    ink.width=Math.round(W*dpr);ink.height=Math.round(H*dpr);
    const scale=water.mode==='webgl2'?Q.scales[quality]*(narrow?2:1):.5;water.resize(Math.max(2,Math.round(W*scale)),Math.max(2,Math.round(H*scale)));
    if(changed){ribbons=null;if(state==='surface')offerTitles();else if(state==='under'&&chars.length){const keep=T;layout(group===0&&keep<1);}}
    paint();
  }
  function fit(){const header=document.querySelector('header');host.style.setProperty('--lake-offset',Math.ceil((header?.getBoundingClientRect().height??112)+28)+'px')}
  function point(event){const box=lake.getBoundingClientRect();return [event.clientX-box.left,event.clientY-box.top]}
  lake.addEventListener('pointerdown',event=>{if(state!=='under'||event.button>0||event.target.closest?.('button,a'))return;const [x,y]=point(event);drag={x,y,t:event.timeStamp,id:event.pointerId};lake.setPointerCapture?.(event.pointerId);stir(x,y,0,0,0,true)},{signal});
  lake.addEventListener('pointermove',event=>{if(state!=='under'||!drag||event.pointerId!==drag.id)return;const [x,y]=point(event),dt=Math.max(.004,(event.timeStamp-drag.t)/1000);
    stir(x,y,(x-drag.x)/dt,(y-drag.y)/dt,Math.min(dt,.05),false);drag.x=x;drag.y=y;drag.t=event.timeStamp},{signal});
  for(const type of['pointerup','pointercancel'])lake.addEventListener(type,event=>{if(drag?.id===event.pointerId)drag=null},{signal});
  $('up').addEventListener('click',()=>toSurface(true),{signal});
  $('next').addEventListener('click',()=>{group=(group+1)%groups.length;showStill()},{signal});
  root.addEventListener('keydown',event=>{if(event.key==='Escape'&&state!=='surface'&&!event.defaultPrevented){event.preventDefault();toSurface(true)}},{signal});
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  onActivate(activeSignal=>{
    active=true;fit();resize();
    const ro=new ResizeObserver(()=>{if(!activeSignal.aborted){fit();resize()}}),io=new IntersectionObserver(es=>{if(activeSignal.aborted)return;visible=es.at(-1).isIntersecting;run()});
    ro.observe(lake);io.observe(lake);
    document.addEventListener('visibilitychange',run,{signal:activeSignal});
    // a change of the motion setting ends the dive: the surface is the same in both
    reduce.addEventListener('change',()=>toSurface(),{signal:activeSignal});
    document.fonts?.ready.then(()=>{if(!activeSignal.aborted){inkMemo.clear();inkMax=0;resize()}});
    activeSignal.addEventListener('abort',()=>{active=false;visible=false;run();ro.disconnect();io.disconnect()},{once:true});
    if(!started){started=true;toSurface()}else{paint();run()}
  });
  signal.addEventListener('abort',()=>{if(raf)frames.cancel(raf);water.dispose()},{once:true});
}
