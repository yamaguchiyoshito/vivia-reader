// 沖 (prototype): the built-up town seen from offshore (DESIGN.md, 沖). The model builds the
// town, render.js paints it once, and this module sets it on the sea at the distance that the
// time since the last page gives. On opening, the town moves from the distance it had when
// it was last seen (the first time, from the horizon) and stops; after that only the water moves.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {buildTown,offingState,FAR_HOURS} from './model.js?v=offing1';
import {renderTown,reflectTown} from './render.js?v=offing1';
import {createSea} from './sea.js?v=offing1';

const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const MIST='220,228,212',HORIZON=.56,KEY='vivia-offing-far';
const smooth=t=>t*t*(3-2*t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

const css=`
:host{display:block}
.offing{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.offing *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.offing-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.offing-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.offing-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.offing-info{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.offing-info svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.offing-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.offing-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#DCE4D4}
.offing.narrow .offing-stage{aspect-ratio:3/4}
.offing-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.offing-legend[hidden]{display:none}
.offing-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.offing-legend dt{font-weight:600;white-space:nowrap}
.offing-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.offing-info:focus-visible{outline-color:Highlight}}
`;

// {books,rail,landscape}: the shelf, and the link index and the map when they could be read.
export function mountOffing(panel,{books,rail,landscape},{signal,lifecycle,now=()=>Date.now()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-offing';host.setAttribute('aria-label','沖');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','offing'),head=el('header','offing-head'),line=el('p'),info=el('button','offing-info');
  const stage=el('div','offing-stage'),canvas=el('canvas'),legend=el('dl','offing-legend');
  canvas.setAttribute('aria-hidden','true');
  info.type='button';info.innerHTML=INFO;info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');
  legend.hidden=true;legend.setAttribute('aria-label','凡例');
  legend.replaceChildren(...[
    ['遠さ','最後にページを書いてからの時間です。書くと近づき、書かないと霞んで水平線へ遠ざかります。'+FAR_HOURS/24+'日で水平線に着き、その先は同じ遠さです。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。'],
    ['外階段','リンクでつながる二つのページのあいだに掛かります。'],
    ['景色','岩、海、屋根、窓、色は景色で、データではありません。開くと、前に見たときの遠さから、いまの遠さへ動きます。はじめては水平線から寄ってきます。']
  ].flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  stage.append(canvas,legend);head.append(el('h2','','沖'),line,info);wrap.append(head,stage);root.replaceChildren(style,wrap);

  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('offing',signal,()=>lifecycle?.active!==false);
  let state=offingState(books,now()),narrow=false,town=null,shown=1,from=1,began=0,span=0,settled=false;
  let raf=0,previous=0,clock=0,tinted=null,tintFar=-1,back=null,sea=null,seaCanvas=null,small=null,shoreRow=null,seaAt=-1,edge=null,stir=0,heading=1,before=1;
  const say=()=>{line.textContent=state.text;stage.dataset.far=state.far.toFixed(3)};
  say();

  // The town, painted once: its picture and the same picture turned over for the water.
  function build(){
    const box=stage.getBoundingClientRect(),ratio=Math.min(2,view.devicePixelRatio||1);
    const width=clamp(Math.round(box.width*ratio*(narrow?1.5:.8)),700,1800);
    const picture=renderTown(buildTown(books,rail,landscape).quads,Math.round(width*1.15),{shadowSize:width>1300?2048:1400});
    if(!picture.width)return;
    const turned=reflectTown(picture),put=p=>{const c=doc.createElement('canvas');c.width=p.width;c.height=Math.max(1,p.height);
      if(p.height)c.getContext('2d').putImageData(new view.ImageData(p.data,p.width,p.height),0,0);return c};
    town=put(picture);
    edge=turned.shore;
    tintFar=-1;
  }
  // Sky and sea for one size, drawn once.
  function backdrop(width,height){
    const c=doc.createElement('canvas');c.width=width;c.height=height;
    const g=c.getContext('2d'),hz=height*HORIZON,sky=g.createLinearGradient(0,0,0,hz),sea=g.createLinearGradient(0,hz,0,height);
    sky.addColorStop(0,'#C3CBB9');sky.addColorStop(.7,'#E6EADD');sky.addColorStop(1,'#F1EEE5');
    sea.addColorStop(0,'#D9E0D1');sea.addColorStop(.35,'#B9C8AE');sea.addColorStop(1,'#84977B');
    g.fillStyle=sky;g.fillRect(0,0,width,hz);g.fillStyle=sea;g.fillRect(0,hz,width,height-hz);
    return c;
  }
  // The town at the shown distance, paled toward the mist: feet and all.
  function tint(scale,far){
    const w=Math.max(1,Math.round(town.width*scale)),h=Math.max(1,Math.round(town.height*scale));
    const c=doc.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
    g.imageSmoothingQuality='high';g.drawImage(town,0,0,w,h);
    g.globalCompositeOperation='source-atop';g.fillStyle='rgba('+MIST+','+(.78*Math.pow(far,1.25))+')';g.fillRect(0,0,w,h);
    tinted={town:c,scale};tintFar=far;
  }
  function paint(){
    const box=stage.getBoundingClientRect();if(!box.width)return;
    const ratio=Math.min(2,view.devicePixelRatio||1),W=Math.round(box.width*ratio),H=Math.round(box.height*ratio);
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;back=null;tintFar=-1}
    if(!back)back=backdrop(W,H);
    const g=canvas.getContext('2d'),hz=H*HORIZON,far=shown;
    g.setTransform(1,0,0,1,0,0);g.drawImage(back,0,0);
    // The haze lying on the horizon, behind the town.
    const band=alpha=>{const fall=g.createLinearGradient(0,hz-H*.09,0,hz+H*.07);
      fall.addColorStop(0,'rgba('+MIST+',0)');fall.addColorStop(.55,'rgba('+MIST+','+alpha+')');fall.addColorStop(1,'rgba('+MIST+',0)');return fall};
    // The sea is worked out small and drawn large; the town it mirrors is handed to it at the same size.
    const sw=narrow?280:560,sh=Math.round(sw*(H-hz)/W*(narrow?.62:1)),across=(W/sw)/((H-hz)/sh);
    if(!sea||sea.width!==sw||sea.height!==sh){
      sea=createSea(sw,sh,across);seaCanvas=doc.createElement('canvas');seaCanvas.width=sw;seaCanvas.height=sh;
      const full=Math.round(sh/(1-HORIZON));small=doc.createElement('canvas');small.width=sw;small.height=full;shoreRow=new Float32Array(sw);seaAt=-1;
    }
    let spot=null;
    if(town){
      const scale=Math.min(W*(narrow?1.5:.8)/town.width/(1+2.6*far),H*.84/town.height);
      if(Math.abs(far-tintFar)>.0015||!tinted)tint(scale,far);
      const tw=tinted.town.width,th=tinted.town.height,foot=hz+H*.26*Math.pow(1-far,1.3);
      // While the water is stirred the town rides it a little.
      spot={x:Math.round((W-tw)/2),top:foot-th+Math.sin(clock*.85)*stir*stir*th*.012,tw,th};
    }
    const key=clock+':'+(spot?spot.top.toFixed(1)+':'+spot.tw:'');
    if(seaAt!==key){
      let mirrored=null;
      if(spot){
        const sg=small.getContext('2d',{willReadFrequently:true}),ky=small.height/H,kx=sw/W;
        sg.clearRect(0,0,sw,small.height);sg.imageSmoothingQuality='high';
        sg.drawImage(tinted.town,spot.x*kx,spot.top*ky,spot.tw*kx,spot.th*ky);
        for(let i=0;i<sw;i++){const lx=((i+.5)/kx-spot.x)/tinted.scale;shoreRow[i]=lx>=0&&lx<edge.length?(spot.top+edge[Math.floor(lx)]*tinted.scale)*ky:-1}
        mirrored={data:sg.getImageData(0,0,sw,small.height).data,width:sw,height:small.height,horizon:small.height-sh,
          size:clamp(spot.th*ky/(small.height*.5),.12,1),seen:1-.8*Math.pow(far,1.25),
          stir,heading,centre:(spot.x+spot.tw/2)*kx,half:spot.tw*kx/2,foot:(spot.top+spot.th*.93)*ky};
      }
      sea.draw(clock,mirrored,shoreRow);
      seaCanvas.getContext('2d').putImageData(new view.ImageData(sea.data,sw,sh),0,0);seaAt=key;
    }
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(seaCanvas,0,hz,W,H-hz);
    // The haze lying on the horizon, behind the town.
    g.fillStyle=band(.7);g.fillRect(0,hz-H*.09,W,H*.16);
    if(spot)g.drawImage(tinted.town,spot.x,spot.top);
    // Over the town the haze lies only as far as the town is away, so a near town is not cut by it.
    if(far>.02){g.fillStyle=band(.75*Math.pow(far,1.6));g.fillRect(0,hz-H*.09,W,H*.16)}
    stage.dataset.stir=stir.toFixed(3);stage.dataset.clock=clock.toFixed(2);stage.dataset.shown=shown.toFixed(3);stage.dataset.settled=String(settled);
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&!host.closest('[hidden]');
  function place(time){   // where the town is on its way in
    if(settled||!town)return;
    if(!began)began=time;
    const t=span?clamp((time-began)/span,0,1):1;
    shown=from+(state.far-from)*smooth(t);
    if(t>=1){shown=state.far;settled=true}
  }
  // How hard the town is stirring the water: it rises with the town's speed and dies away
  // slowly after it stops, so the waves it made go on past it and settle.
  function churn(dt){
    const speed=Math.abs(shown-before)/Math.max(dt,1e-3);
    if(shown!==before)heading=shown<before?1:-1;
    before=shown;
    const want=clamp(speed*14,0,1);
    stir+=(want-stir)*Math.min(1,dt/(want>stir?.9:4.5));
    if(stir<.004&&!want)stir=0;
  }
  function frame(time){
    if(!canMove()){raf=0;previous=0;rest();return}
    if(!previous)previous=time;
    else if(time-previous>=1000/30-1){const dt=Math.min(.1,(time-previous)/1000);clock+=dt;previous=time;place(time);churn(dt);paint()}
    raf=frames.request(frame);
  }
  // Reduced motion, or a view that is not shown: the town is where it stops and the water is still.
  function rest(){if(town&&(!settled||clock)&&reduce.matches){shown=before=state.far;settled=true;clock=0;stir=0;paint()}}
  function run(){
    frames.cancel(raf);raf=previous=0;
    rest();
    if(canMove())raf=frames.request(frame);else paint();
  }
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    paint();
  }
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open))};
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape'&&!legend.hidden){showLegend(false);info.focus()}},{signal});
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',run,{signal});
  doc.addEventListener('visibilitychange',run,{signal});
  // The distance is read again each minute: the town goes off as slowly as the time passes.
  const tick=view.setInterval(()=>{state=offingState(books,now());say();if(settled){shown=state.far;if(!raf)paint()}},60000);
  // Painting the town takes a moment, so the sea is shown first.
  const later=view.setTimeout(()=>{
    if(signal?.aborted)return;
    build();
    // From where it was when last seen; the first time, from the horizon. A distance that has
    // not changed enough to see is not acted out.
    let seen=NaN;try{seen=Number(view.localStorage.getItem(KEY)??NaN)}catch{}
    from=seen>=0&&seen<=1?seen:1;
    const way=Math.abs(from-state.far);
    span=reduce.matches||way<.02?0:(3+9*way)*1000;shown=before=span?from:state.far;settled=!span;
    try{view.localStorage.setItem(KEY,state.far.toFixed(4))}catch{}
    run();
  },30);
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf);view.clearInterval(tick);view.clearTimeout(later)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>run());
}
