// 角 (prototype): tangled alleys at night, walked by the reader's own hand, and at the end a lit
// wall where a sentence written to someone may be waiting (DESIGN.md, 角). The alley is a set of
// frames rendered ahead with the light computed; only the sentence comes from the pages, set on
// the wall of each frame. Nothing moves unless the reader walks, and nothing is drawn again
// while the reader stands still. No person is drawn and the lamp itself is never seen.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {CORNER_SPEC as S,voices,setting,rng,nextMeeting,clamp,frameAt,cover,wallTransform,wallShown} from './model.js?v=corner1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const styles=`
:host{display:block;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:#e9ecdf;font:14px/1.7 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.corner{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--corner-offset,152px)),760px);background:#0a110e;outline:0}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:ns-resize;transition:opacity .7s}
.turning canvas{opacity:0}
.head{position:absolute;z-index:3;left:0;right:0;top:var(--vv-head-inset,8px);min-height:var(--vv-head-row,44px);display:flex;align-items:center;justify-content:flex-end;gap:var(--vv-head-gap,8px);padding:0 8px;pointer-events:none}
.icon{pointer-events:auto;flex:none;width:44px;height:44px;display:inline-grid;place-items:center;padding:0;border:0;border-radius:50%;background:none;color:#e9ecdf;opacity:.62;cursor:pointer;filter:drop-shadow(0 0 3px #000b)}
.icon:hover,.icon:focus-visible,.icon[aria-expanded="true"]{opacity:1}
.icon svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:2px solid #cfe0d2;outline-offset:2px}.corner:focus-visible{outline:1px solid #cfe0d266;outline-offset:-1px}
.voice{position:absolute;z-index:2;display:block;min-width:44px;min-height:44px;border-radius:6px;color:transparent;overflow:hidden;font-size:1px}
.legend{position:absolute;z-index:5;right:12px;top:calc(var(--vv-head-inset,8px) + var(--vv-head-row,44px) + 4px);width:min(340px,calc(100% - 24px));max-height:calc(100% - 72px);overflow:auto;padding:14px 16px;border-radius:12px;background:#0f1815eb;box-shadow:0 12px 40px #0008;font:12.5px/1.8 var(--sans);color:#e9ecdfd9}
.legend p{margin:0 0 8px}.legend p:last-child{margin:0;color:#e9ecdf99}
.note{position:absolute;z-index:2;left:24px;bottom:22px;margin:0;font:12px/1.6 var(--sans);color:#e9ecdf99}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const SKIP='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l6 6-6 6M13 6l6 6-6 6"/></svg>';
const NEXT='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg>';
const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const markup=`<div class="corner" id="stage" tabindex="0" role="group" aria-label="路地。上下の矢印キーで歩く"><h2 class="sr">辻灯</h2>
<canvas id="scene" aria-hidden="true"></canvas>
<div class="head">
<button class="icon" id="skip" type="button" aria-label="灯りの壁まで進む" title="灯りの壁まで進む">${SKIP}</button>
<button class="icon" id="next" type="button" aria-label="つぎの路地へ" title="つぎの路地へ" hidden>${NEXT}</button>
<button class="icon" id="info" type="button" aria-label="この画面の読み方" title="この画面の読み方" aria-expanded="false" aria-controls="legend">${INFO}</button></div>
<a class="voice" id="voice" target="_blank" rel="noopener" hidden></a>
<p class="note" id="note" hidden></p>
<p class="sr" id="said" aria-live="polite"></p>
<div class="legend" id="legend" hidden>
<p>入り組んだ路地を、自分で歩く。上へなぞるか、ホイールか、矢印キーで進む。戻ることもできる。</p>
<p>曲がった先の灯りの壁に、だれかに向けて書かれた一文が待っていることがある。待っていない路地のほうが多い。</p>
<p>一文を押すと、その文のあるページが開く。</p>
<p>路地、家、灯りは何も表さない。あらかじめ描いた一本の路地で、一文だけがページから来る。</p></div></div>`;

// Marks that lie down or move to the corner of their cell in a vertical column.
const TURNED=new Set([...'ー〜～…‥（）()「」『』［］[]—-']),CORNERED=new Set([...'。、．，']);
const INK='rgb(52,44,30)',PPM=240;

export function mountCorner(panel,data,{signal,lifecycle,random=Math.random,base=document.baseURI}={}){
  const frames=frameScheduler.client('corner',signal,()=>lifecycle?.active!==false);
  const list=voices(data?.shelf??data??[]),met=new Set(),draw=rng(Math.floor(random()*2**32));
  const host=document.createElement('div'),root=host.attachShadow({mode:'open'});host.id='vivia-corner';
  root.innerHTML='<style>'+styles+'</style>'+markup;panel.replaceChildren(host);
  const $=id=>root.getElementById(id),stage=$('stage'),canvas=$('scene'),g=canvas.getContext('2d'),link=$('voice'),said=$('said'),note=$('note'),legend=$('legend'),info=$('info'),next=$('next');
  attachFullscreen({scene:stage,head:root.querySelector('.head'),root,signal,lifecycle,label:'辻灯',bleed:true,className:'icon'});
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const wallW=Math.round((S.wall.right-S.wall.left)*PPM),wallH=Math.round((S.wall.top-S.wall.bottom)*PPM);
  const wall=document.createElement('canvas'),mask=document.createElement('canvas');wall.width=wallW;wall.height=wallH;
  const wg=wall.getContext('2d'),mg=mask.getContext('2d');
  let W=0,H=0,dpr=1,set=null,records=[],images=[],ready=0,progress=reduce.matches?1:0,target=progress,raf=0,last=null;
  let voice=null,marks=null,shownFrame=-1,shownKey='',push=0,turning=false,failed=false;
  stage.dataset.cornerVoices=String(list.length);

  function meet(certain){
    voice=nextMeeting(list,met,draw,S,{certain});marks=voice?setting(voice.text,S):null;shownKey='';
    stage.dataset.cornerWaiting=voice?'voice':'nobody';
  }
  // The sentence as it stands on the wall, before the frame hides part of it.
  function paintWall(record){
    wg.setTransform(1,0,0,1,0,0);wg.globalCompositeOperation='source-over';wg.clearRect(0,0,wallW,wallH);
    if(!marks)return false;
    const size=S.type.size*PPM,serif=getComputedStyle(host).getPropertyValue('--serif')||'serif';
    wg.fillStyle=INK;wg.font='500 '+size+'px '+serif;wg.textAlign='center';wg.textBaseline='middle';
    for(const mark of marks){
      const x=(mark.x-S.wall.left)*PPM,y=(S.wall.top-mark.y)*PPM+size/2;
      wg.save();wg.translate(x,y);
      if(TURNED.has(mark.char))wg.rotate(Math.PI/2);
      else if(CORNERED.has(mark.char))wg.translate(size*.55,-size*.55);
      wg.fillText(mark.char,0,0);wg.restore();
    }
    // What the corner of the house in front still hides is taken away, with a soft edge.
    const rows=record.v,cols=rows[0].length;mask.width=cols;mask.height=rows.length;
    const cells=mg.createImageData(cols,rows.length);
    rows.forEach((row,r)=>{for(let c=0;c<cols;c++)cells.data[(r*cols+c)*4+3]=row[c]==='1'?255:0});
    mg.putImageData(cells,0,0);
    wg.globalCompositeOperation='destination-in';wg.imageSmoothingEnabled=true;wg.drawImage(mask,0,0,wallW,wallH);
    return true;
  }
  const arrived=()=>{const image=images[records.length-1];return progress>=.999&&!!image?.complete&&image.naturalWidth>0};
  function place(record,fit){
    const end=arrived()&&!turning;
    stage.dataset.cornerMet=end?(voice?'voice':'nobody'):'';
    next.hidden=!end;
    const here=end&&voice&&marks?wallTransform(record,fit,PPM,S):null;
    if(here){
      const xs=marks.map(m=>(m.x-S.wall.left)*PPM),ys=marks.map(m=>(S.wall.top-m.y)*PPM),half=S.type.size*PPM*.7;
      const corners=[[Math.min(...xs)-half,Math.min(...ys)-half*.3],[Math.max(...xs)+half,Math.max(...ys)+half*2]]
        .map(([x,y])=>[here[0]*x+here[2]*y+here[4],here[1]*x+here[3]*y+here[5]]);
      const left=Math.min(corners[0][0],corners[1][0]),top=Math.min(corners[0][1],corners[1][1]);
      Object.assign(link.style,{left:left+'px',top:top+'px',width:Math.abs(corners[1][0]-corners[0][0])+'px',height:Math.abs(corners[1][1]-corners[0][1])+'px'});
      link.href=sourceURL(voice.title);link.textContent=voice.text+'（「'+voice.title+'」を開く）';link.hidden=false;
    }else link.hidden=true;
    const words=end?(voice?voice.text:'この路地では、だれにも会いませんでした。'):'';
    if(said.textContent!==words)said.textContent=words;
  }
  function paint(){
    if(failed||!set||!W||!records.length)return;
    const index=arrived()?records.length-1:frameAt(progress,records.length,Math.max(1,ready)),image=images[index];
    if(!image?.complete||!image.naturalWidth)return;
    const record=records[index],key=index+'/'+(voice?.text??'')+'/'+W+'x'+H+'/'+(progress>=.999)+'/'+ready;
    if(key===shownKey)return;
    shownKey=key;shownFrame=index;
    const fit=cover(set.w,set.h,W,H,set.focus??.5);
    g.setTransform(dpr,0,0,dpr,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;
    g.drawImage(image,fit.dx,fit.dy,fit.dw,fit.dh);
    if(marks&&wallShown(record)>0&&paintWall(record)){
      const t=wallTransform(record,fit,PPM,S);
      g.setTransform(dpr*t[0],dpr*t[1],dpr*t[2],dpr*t[3],dpr*t[4],dpr*t[5]);
      // Ink soaks into the wall: it darkens what is there and takes the wall's light and grain.
      g.globalCompositeOperation='multiply';g.globalAlpha=.88;g.drawImage(wall,0,0);
      g.setTransform(dpr,0,0,dpr,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;
    }
    stage.dataset.cornerFrame=String(index);
    place(record,fit);
  }
  function tick(now){
    raf=0;
    const dt=last===null?16:Math.min(64,now-last);last=now;
    const limit=records.length>1?(Math.max(1,ready)-1)/(records.length-1):0,goal=Math.min(target,limit);
    progress+=(goal-progress)*(1-Math.pow(1-S.step.ease,dt/16));
    if(Math.abs(goal-progress)<.0008)progress=goal;
    paint();
    if(progress!==goal)raf=frames.request(tick);else last=null;
  }
  function walk(delta){
    if(failed||turning||!records.length)return;
    if(delta>0&&target>=1){push+=delta;if(push>S.step.wheel*3)turn();return}
    push=0;target=clamp(target+delta);
    if(reduce.matches){progress=target;paint();return}
    if(!raf){last=null;raf=frames.request(tick)}
  }
  // On to another alley: the same walls, and someone else, or nobody, at the end.
  function turn(){
    if(turning||failed)return;
    turning=true;push=0;stage.classList.add('turning');link.hidden=true;next.hidden=true;
    const arrive=()=>{
      if(signal?.aborted)return;
      meet(reduce.matches);progress=target=reduce.matches?1:0;turning=false;stage.classList.remove('turning');paint();
      if(root.activeElement===next||!root.activeElement)stage.focus({preventScroll:true});
    };
    if(reduce.matches)arrive();else setTimeout(arrive,720);
  }
  function resize(){
    const box=stage.getBoundingClientRect();
    W=Math.round(box.width);H=Math.round(box.height);dpr=Math.min(2,devicePixelRatio||1);
    if(!W||!H)return;
    canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);shownKey='';paint();
  }
  function fail(error){
    failed=true;stage.dataset.cornerError=String(error?.message??error);
    note.textContent='路地を読み込めませんでした。';note.hidden=false;
  }
  // The frames: the lit wall first (it is where the walk ends, and where a reader who asked
  // for less motion begins), then the alley from its start.
  async function load(){
    const response=await fetch(new URL('assets/corner/walk.json',base),{signal});
    if(!response.ok)throw Error('walk.json '+response.status);
    const plan=await response.json(),box=stage.getBoundingClientRect();
    const name=plan.sets.n&&box.width/Math.max(1,box.height)<.85?'n':'w';
    set=plan.sets[name];records=plan.frames[name];
    if(!Array.isArray(records)||!records.length)throw Error('No frame');
    const source=i=>new URL('assets/corner/'+name+'/f'+String(i).padStart(3,'0')+'.webp',base).href;
    const fetchFrame=i=>new Promise((resolve,reject)=>{
      const image=new Image();image.decoding='async';images[i]=image;
      image.onload=()=>resolve(image);image.onerror=()=>reject(Error('frame '+i));image.src=source(i);
    });
    const end=records.length-1;
    await fetchFrame(reduce.matches?end:0);
    stage.dataset.cornerSet=name;stage.dataset.cornerCount=String(records.length);
    ready=reduce.matches?0:1;resize();
    const order=[...Array(records.length).keys()].filter(i=>i!==(reduce.matches?end:0));
    if(!reduce.matches)order.unshift(order.pop());
    let cursor=0;
    const worker=async()=>{
      while(cursor<order.length&&!signal?.aborted){
        const i=order[cursor++];await fetchFrame(i);
        while(ready<records.length&&images[ready]?.complete&&images[ready].naturalWidth)ready++;
        stage.dataset.cornerReady=String(ready);
        if(!raf&&target>progress&&!reduce.matches){last=null;raf=frames.request(tick)}
      }
    };
    await Promise.all([worker(),worker(),worker(),worker()]);
    while(ready<records.length&&images[ready]?.complete&&images[ready].naturalWidth)ready++;
    stage.dataset.cornerReady=String(ready);shownKey='';paint();
  }

  meet(reduce.matches);
  const on=(target,type,handler,options)=>target.addEventListener(type,handler,{signal,...options});
  on(stage,'wheel',event=>{
    const forward=event.deltaY>0;
    if(!forward&&target<=0)return;   // at the start, the page scrolls on
    event.preventDefault();
    walk(clamp(event.deltaY/100,-3,3)*S.step.wheel);
  },{passive:false});
  on(stage,'keydown',event=>{
    if(event.target!==stage)return;
    const step={ArrowUp:1,ArrowRight:1,PageDown:3,' ':1,ArrowDown:-1,ArrowLeft:-1,PageUp:-3}[event.key];
    if(step){event.preventDefault();walk(step*S.step.key)}
    else if(event.key==='End'){event.preventDefault();walk(1)}
    else if(event.key==='Home'){event.preventDefault();walk(-1)}
  });
  let drag=null;
  on(canvas,'pointerdown',event=>{drag={id:event.pointerId,y:event.clientY};canvas.setPointerCapture?.(event.pointerId)});
  on(canvas,'pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const dy=drag.y-event.clientY;drag.y=event.clientY;
    if(dy)walk(dy*S.step.drag);
  });
  const release=event=>{if(drag?.id===event.pointerId)drag=null};
  on(canvas,'pointerup',release);on(canvas,'pointercancel',release);
  on($('skip'),'click',()=>{push=0;if(target>=1&&progress>=.999)return;target=1;if(reduce.matches){progress=1;paint()}else if(!raf){last=null;raf=frames.request(tick)}});
  on(next,'click',turn);
  on(info,'click',()=>{const open=legend.hidden;legend.hidden=!open;info.setAttribute('aria-expanded',String(open))});
  on(root,'keydown',event=>{if(event.key==='Escape'&&!legend.hidden){legend.hidden=true;info.setAttribute('aria-expanded','false');info.focus()}});
  on(reduce,'change',()=>{if(reduce.matches){progress=target=1;shownKey='';paint()}});
  const observer=new ResizeObserver(resize);observer.observe(stage);
  signal?.addEventListener('abort',()=>{observer.disconnect();if(raf)frames.cancel(raf)},{once:true});
  load().catch(error=>{if(!signal?.aborted)fail(error)});
}
