// ホーム (prototype): a platform at night where each train is one sitting (DESIGN.md, ホーム).
// The model makes the timetable; this module lets one train come in, stand and leave, and lets
// the reader board it: the pages of the sitting, in the order they were written.
// The picture is drawn small and stretched, and it is not drawn again while nothing moves.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {PLATFORM_SPEC as S,sittings,timetable,nextDeparture,formation,darkWindows,arrivalSeconds,timeline,headAt,doorAt,settleAt,movingAt,stopAt,wordsFor,clockLabel} from './model.js?v=platform1';
import {VERTEX,fragmentSource} from './shader.js?v=platform1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const styles=`
:host{display:block;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:#e9ecdf;font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.platform{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--platform-offset,152px)),760px);background:#0b1210}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.head{position:absolute;z-index:3;left:0;right:0;top:var(--vv-head-inset,8px);min-height:var(--vv-head-row,44px);display:flex;align-items:center;gap:var(--vv-head-gap,8px);padding:0 8px 0 20px}
.head p{flex:1;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 var(--sans));color:#e9ecdfb8;font-variant-numeric:tabular-nums}
.icon{flex:none;width:44px;height:44px;display:inline-grid;place-items:center;padding:0;border:0;border-radius:50%;background:none;color:#e9ecdf;opacity:.7;cursor:pointer}
.icon:hover,.icon:focus-visible,.icon[aria-expanded="true"]{opacity:1}
.icon svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:2px solid #cfe0d2;outline-offset:2px}
.slip{position:absolute;z-index:2;left:28px;bottom:26px;max-width:min(560px,calc(100% - 56px));min-height:44px;padding:0;border:0;background:none;color:inherit;text-align:left;cursor:pointer;transition:opacity .9s;border-radius:8px}
.slip .when{display:block;font:12px/1.5 var(--sans);color:#e9ecdfa8;font-variant-numeric:tabular-nums;margin-bottom:6px}
.slip .from{display:block;font:500 22px/1.5 var(--serif);color:#f4f1e2}
.slip .to{display:block;font:400 15px/1.7 var(--serif);color:#f4f1e2c7}
.ride{position:absolute;z-index:4;left:20px;bottom:20px;width:min(440px,calc(100% - 40px));max-height:calc(100% - 84px);display:flex;flex-direction:column;border-radius:14px;background:#0f1815eb;box-shadow:0 12px 40px #0008}
.ride header{display:flex;align-items:center;gap:8px;padding:4px 4px 0 18px}
.ride header p{flex:1;margin:0;font:12px/1.5 var(--sans);color:#e9ecdfa8;font-variant-numeric:tabular-nums}
.ride ol{margin:0;padding:4px 18px 40px;list-style:none;overflow:auto;overscroll-behavior:contain;-webkit-mask-image:linear-gradient(#000 calc(100% - 44px),transparent);mask-image:linear-gradient(#000 calc(100% - 44px),transparent)}
.boarded .slip{visibility:hidden}
.ride li{display:grid;grid-template-columns:3.4em 1fr;align-items:baseline;gap:10px}
.ride time{font:12px/1.5 var(--sans);color:#e9ecdf8f;font-variant-numeric:tabular-nums}
.ride a{display:block;min-height:44px;padding:9px 0;color:#f4f1e2;font:500 16px/1.6 var(--serif);text-decoration:none}
.ride a:hover,.ride a:focus-visible{text-decoration:underline;text-underline-offset:4px}
.ride li.dark a{color:#f4f1e296}
.ride small{display:block;font:11.5px/1.5 var(--sans);color:#e9ecdf80}
.legend{position:absolute;z-index:5;right:12px;top:calc(var(--vv-head-inset,8px) + var(--vv-head-row,44px) + 4px);width:min(340px,calc(100% - 24px));max-height:calc(100% - 72px);overflow:auto;padding:14px 16px;border-radius:14px;background:#0f1815f2;box-shadow:0 12px 40px #0008;font:12.5px/1.75 var(--sans);color:#e9ecdfd6}
.legend p{margin:0 0 8px}.legend p:last-child{margin:0;color:#e9ecdf99}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:620px){.slip{left:18px;bottom:18px;max-width:calc(100% - 36px)}.slip .from{font-size:18px}.slip .to{font-size:13px}.head{padding-left:14px}.ride{left:10px;bottom:10px;width:calc(100% - 20px)}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const PASS='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l6 6-6 6M13 6l6 6-6 6"/></svg>';
const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
const markup=`<div class="platform" id="stage"><h2 class="sr">ホーム</h2>
<canvas id="scene" aria-hidden="true"></canvas>
<div class="head"><p id="line" aria-live="polite"></p>
<button class="icon" id="pass" type="button" aria-label="つぎの電車へ" title="つぎの電車へ">${PASS}</button>
<button class="icon" id="info" type="button" aria-label="この画面の読み方" title="この画面の読み方" aria-expanded="false" aria-controls="legend">${INFO}</button></div>
<button class="slip" id="slip" type="button" aria-expanded="false" aria-controls="ride" hidden><span class="when" id="when"></span><span class="from" id="from"></span><span class="to" id="to"></span><span class="sr">この電車に乗る</span></button>
<section class="ride" id="ride" aria-label="この電車で書いたページ" hidden><header><p id="ride-when"></p><button class="icon" id="off" type="button" aria-label="降りる" title="降りる">${CLOSE}</button></header><ol id="pages"></ol></section>
<div class="legend" id="legend" hidden>
<p>電車は、ひと続きに書いたページの束。30分あくと、つぎの電車になる。</p>
<p>時刻は書きはじめた時刻。日付は外してある。行き先は、その束で最後に書いたページ。</p>
<p>窓ひとつが1ページ。灯りを落とした窓は、まだ文のないページ。書いた間隔が長い束ほど、ゆっくり入ってくる。車体の汚れは、書いた日からの日数。</p>
<p>札を押すと乗る。書いた順に並ぶ。</p>
<p>空、町、ホームは何も表さない。待つ時間は縮めてある。1日に${S.bulkDay}ページ以上が入った日は、時刻表に載せていない。</p></div></div>`;

// The WebGL picture. Returns null when the browser cannot draw it.
function createScene(canvas){
  let gl=null;
  try{gl=canvas.getContext('webgl',{antialias:false,alpha:false,powerPreference:'high-performance'})}catch{gl=null}
  if(!gl)return null;
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader');return s};
  let program,texture,buffer;
  try{
    program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,VERTEX));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragmentSource()));
    gl.bindAttribLocation(program,0,'a');gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'link');
  }catch(error){return {failed:String(error?.message??error)}}
  gl.useProgram(program);
  buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const U=Object.fromEntries(['R','XH','LEN','NSLOT','T','YAW','FOC','DIM','DOOR','NIGHT','AGE','BOB','CAMP','TXT'].map(n=>[n,gl.getUniformLocation(program,n)]));
  texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
  const pixel=new Uint8Array(4);
  return {
    // The blind: the title of the last page, written once for each train.
    blind(text,serif){
      const c=document.createElement('canvas');c.width=1024;c.height=256;const x=c.getContext('2d');if(!x)return;
      x.fillStyle='#000';x.fillRect(0,0,c.width,c.height);x.fillStyle='#fff';x.textBaseline='middle';x.textAlign='center';
      let size=170,str=text;const font=()=>{x.font='500 '+size+'px '+serif};font();
      while(x.measureText(str).width>c.width-40&&size>110){size-=4;font()}
      while(x.measureText(str).width>c.width-40&&str.length>2)str=str.slice(0,-2)+'…';
      x.fillText(str,c.width/2,c.height/2+4);
      gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    },
    resize(w,h){if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}},
    draw(v){
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(U.R,canvas.width,canvas.height);gl.uniform1f(U.XH,v.head??-1e4);gl.uniform1f(U.LEN,v.head===null?0:v.length);
      gl.uniform1f(U.NSLOT,v.slots);gl.uniform4f(U.DIM,v.dark[0],v.dark[1],v.dark[2],v.dark[3]);gl.uniform1f(U.NIGHT,v.night);
      gl.uniform1f(U.DOOR,v.head===null?0:v.door);gl.uniform1i(U.TXT,0);gl.uniform1f(U.AGE,v.age);
      gl.uniform3f(U.CAMP,v.narrow?.6:1.6,1.6,v.narrow?-2.0:-2.9);gl.uniform1f(U.BOB,v.head===null?0:v.bob);gl.uniform1f(U.T,v.t);
      gl.uniform1f(U.YAW,v.narrow?-1.12:-.84);gl.uniform1f(U.FOC,v.narrow?.80:.92);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      // A draw call returns before the picture is made. Reading one pixel waits for it, so the time is
      // the real cost and a slow machine is never handed frames faster than it can finish them.
      if(v.wait)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    },
    lost:()=>gl.isContextLost(),
    dispose(){gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program)}
  };
}

export function mountPlatform(panel,books,signal,lifecycle){
  const frames=frameScheduler.client('platform',signal,()=>lifecycle?.active!==false);
  const rows=timetable(sittings(books));
  if(!rows.length)throw Error('No sitting to show');
  const host=document.createElement('div'),root=host.attachShadow({mode:'open'});host.id='vivia-platform';
  root.innerHTML='<style>'+styles+'</style>'+markup;panel.replaceChildren(host);
  const $=id=>root.getElementById(id),stage=$('stage'),canvas=$('scene'),slip=$('slip'),ride=$('ride'),legend=$('legend'),info=$('info');
  attachFullscreen({scene:stage,head:root.querySelector('.head'),root,signal,lifecycle,label:'ホーム',bleed:true,className:'icon'});
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'),Q=[1,.75,.5,.4,.33,.25];
  let scene=createScene(canvas);
  if(!scene||scene.failed){stage.dataset.platformReason=scene?.failed??'webgl unavailable';scene=null;canvas.hidden=true}
  stage.dataset.platformPicture=scene?'webgl':'none';
  let W=0,H=0,narrow=false,quality=2,dropped=false,calm=0,slow=[],serif='serif';
  let index=0,row=rows[0],line=timeline(arrivalSeconds(row.pace)),form=formation(row.pages.length),dark=darkWindows(row.pages),words=wordsFor(row);
  let t=0,last=null,raf=0,active=false,visible=false,dirty=true,boarded=false,phase='',wasMoving=false;
  const still=()=>reduce.matches||!scene;
  // Without motion (or without the picture) the train is simply there, with its doors open.
  const standing=()=>line.a1+S.time.doorDelay+S.time.door+.2;
  function board(open){
    boarded=open&&!slip.hidden;ride.hidden=!boarded;slip.setAttribute('aria-expanded',String(boarded));
    const back=!boarded&&open===false&&root.activeElement===$('off');
    stage.classList.toggle('boarded',boarded);stage.dataset.platformBoarded=String(boarded);
    if(boarded)$('off').focus();else if(back)slip.focus();
  }
  function show(i,at){
    index=(i%rows.length+rows.length)%rows.length;row=rows[index];line=timeline(arrivalSeconds(row.pace));
    form=formation(row.pages.length);dark=darkWindows(row.pages);words=wordsFor(row);
    t=still()?standing():at;last=null;dirty=true;board(false);
    $('when').textContent=words.when;$('from').textContent=words.from;$('to').textContent=words.to;$('ride-when').textContent=words.when;
    const list=$('pages');list.replaceChildren(...row.pages.map(page=>{
      const li=document.createElement('li'),time=document.createElement('time'),a=document.createElement('a');
      time.textContent=clockLabel(page.clock);a.textContent=page.title;a.href=sourceURL(page.title);a.target='_blank';a.rel='noopener';
      if(!page.lit){li.className='dark';const note=document.createElement('small');note.textContent='まだ文がない';a.append(note)}
      li.append(time,a);return li}));
    scene?.blind(row.to,serif);
    stage.dataset.platformTrain=String(index);stage.dataset.platformPages=String(row.pages.length);stage.dataset.platformWindows=String(form.windows);
    paint();
  }
  function phaseAt(){return t<line.a0?'waiting':t<line.a1?'arriving':t<line.s1?'standing':'leaving'}
  function paint(){
    const now=phaseAt(),next=rows[(index+1)%rows.length];
    if(now!==phase){phase=now;stage.dataset.platformState=now}
    const text=t<line.a1-1.5?words.next:t<line.s1?words.here:wordsFor(next).next;
    if($('line').textContent!==text)$('line').textContent=text;
    const shown=still()?1:t<line.a1+.3?0:t<line.a1+1.5?(t-line.a1-.3)/1.2:t<line.s1-.2?1:Math.max(0,1-(t-line.s1+.2));
    slip.style.opacity=String(shown);
    if(slip.hidden!==(shown<=0)){slip.hidden=shown<=0;if(slip.hidden&&boarded)board(false)}
    if(scene&&dirty&&W&&H&&!scene.lost()){
      // A picture that will stay is drawn once at full size; a moving one at the size the machine keeps up with.
      // Where the machine had to go below half size, the still picture is held to twice the moving one.
      const moving=!still()&&movingAt(t,line),scale=moving?Q[quality]:dropped?Math.min(1,Q[quality]*2):1,head=headAt(t,line,stopAt(narrow,form.slots));
      const began=performance.now();
      scene.resize(Math.max(2,Math.round(W*scale)),Math.max(2,Math.round(H*scale)));stage.dataset.platformScale=String(scale);
      scene.draw({head,length:form.length,slots:form.slots,dark,night:row.tag==='終電'?.35:1,door:doorAt(t,line),age:row.age,bob:settleAt(t,line),t,narrow,wait:moving});
      dirty=false;if(moving)tune(performance.now()-began);
    }
    stage.dataset.platformTime=t.toFixed(2);
  }
  function step(dt){
    // A boarded train waits for the reader.
    if(boarded&&t>=line.a1&&t<line.s1)t=Math.min(t+dt,line.s1-S.time.door-1);else t+=dt;
    if(t>=line.end){show(index+1,0);return}
    const moving=movingAt(t,line);if(moving||wasMoving)dirty=true;wasMoving=moving;
  }
  function tune(ms){
    // The picture is drawn smaller on a machine that cannot keep up: at once after one very slow
    // frame, otherwise after four slow ones. It is made larger only while it never had to go down.
    stage.dataset.platformCost=ms.toFixed(0);
    if(ms>120&&quality<Q.length-1){quality++;dropped=true;slow=[];calm=0;return}
    slow.push(ms);if(slow.length<4)return;
    const m=[...slow].sort((a,b)=>a-b)[2];slow=[];
    if(m>42&&quality<Q.length-1){quality++;dropped=true;calm=0}
    else if(m<10&&!dropped&&quality>0&&++calm>=9){quality--;calm=0}
  }
  function frame(now){
    raf=0;if(!canRun())return;
    const dt=last===null?0:Math.min(.1,(now-last)/1000);last=now;
    if(dt>0)step(dt);
    paint();raf=frames.request(frame);
  }
  // The smoke test and review films step the same clock by hand.
  host.advance=seconds=>{for(let left=seconds;left>1e-9;left-=1/30)step(Math.min(1/30,left));dirty=true;paint()};
  // The smoke test asks for the longest train, the heaviest picture, whatever the hour it runs at.
  host.trains=()=>rows.map(r=>r.pages.length);host.arrive=i=>{show(i,0);run()};
  function canRun(){return active&&!signal.aborted&&lifecycle?.active!==false&&visible&&!panel.hidden&&!document.hidden&&!still()}
  function run(){if(raf){frames.cancel(raf);raf=0}last=null;slow=[];if(canRun())raf=frames.request(frame)}
  function resize(force){
    const box=stage.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);if(!w||!h)return;
    if(!force&&w===W&&h===H)return;
    W=w;H=h;narrow=W<620;serif=getComputedStyle(stage).getPropertyValue('--serif').trim()||'serif';
    dirty=true;paint();
  }
  function fit(){const header=document.querySelector('header');host.style.setProperty('--platform-offset',Math.ceil((header?.getBoundingClientRect().height??112)+28)+'px')}
  function explain(open){legend.hidden=!open;info.setAttribute('aria-expanded',String(open))}
  // つぎの電車へ: a standing train closes its doors and leaves; before that, the next one is announced.
  $('pass').addEventListener('click',()=>{
    if(still()){show(index+1,0);return}
    if(phase==='standing'){board(false);t=Math.max(t,line.s1-.5-S.time.door);dirty=true;paint()}
    else if(phase!=='leaving')show(index+1,0);
  },{signal});
  slip.addEventListener('click',()=>board(!boarded),{signal});
  $('off').addEventListener('click',()=>board(false),{signal});
  info.addEventListener('click',()=>explain(legend.hidden),{signal});
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented)return;
    if(!legend.hidden){event.preventDefault();explain(false);info.focus()}else if(boarded){event.preventDefault();board(false)}
  },{signal});
  root.addEventListener('pointerdown',event=>{if(!legend.hidden&&!event.target.closest?.('#legend,#info'))explain(false)},{signal});
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();scene=null;canvas.hidden=true;stage.dataset.platformPicture='none';stage.dataset.platformReason='context lost';show(index,0);run()},{signal});
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  let started=false;
  onActivate(activeSignal=>{
    active=true;fit();resize(true);
    const ro=new ResizeObserver(()=>{if(!activeSignal.aborted){fit();resize(false)}}),io=new IntersectionObserver(es=>{if(activeSignal.aborted)return;visible=es.at(-1).isIntersecting;run()});
    ro.observe(stage);io.observe(stage);
    document.addEventListener('visibilitychange',run,{signal:activeSignal});
    reduce.addEventListener('change',()=>{show(index,0);run()},{signal:activeSignal});
    document.fonts?.ready.then(()=>{if(!activeSignal.aborted){scene?.blind(row.to,serif);dirty=true;paint()}});
    activeSignal.addEventListener('abort',()=>{active=false;visible=false;run();ro.disconnect();io.disconnect()},{once:true});
    if(!started){started=true;const d=new Date();show(nextDeparture(rows,d.getHours()*60+d.getMinutes()),0)}else{dirty=true;paint();run()}
  });
  signal.addEventListener('abort',()=>{if(raf)frames.cancel(raf);scene?.dispose()},{once:true});
}
