// 沖 (prototype): the built-up town seen from offshore (DESIGN.md, 沖). The model builds the
// town, render.js paints it once, and this module sets it on the sea at the distance that the
// time since the last page gives. On opening, the town moves from the distance it had when
// it was last seen (the first time, from the horizon) and stops; after that only the water moves.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {buildTown,offingState,FAR_HOURS} from './model.js?v=offing1';
import {renderTown,reflectTown} from './render.js?v=offing1';

const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const MIST='220,228,212',HORIZON=.56,KEY='vivia-offing-far';
const smooth=t=>t*t*(3-2*t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// The water's surface as it lies under the eye: smooth noise on the plane of the sea, seen
// in perspective, so that the swell is wide near the viewer and close-set toward the horizon.
// Two fields slide past each other. The result is one tone lifted or lowered a little; no edge.
const SW=320,SH=132,TABLE=128;
function seaSurface(doc){
  const r=rng(301),table=Float32Array.from({length:TABLE*TABLE},()=>r()),c=doc.createElement('canvas');c.width=SW;c.height=SH;
  const g=c.getContext('2d'),image=g.createImageData(SW,SH),data=image.data;
  const at=(u,v)=>{   // value noise, repeating every TABLE cells
    const ui=Math.floor(u),vi=Math.floor(v),tu=smooth(u-ui),tv=smooth(v-vi),x0=ui&127,x1=ui+1&127,y0=(vi&127)*TABLE,y1=(vi+1&127)*TABLE;
    return (table[y0+x0]*(1-tu)+table[y0+x1]*tu)*(1-tv)+(table[y1+x0]*(1-tu)+table[y1+x1]*tu)*tv;
  };
  // Where each pixel lies on the sea: row 0 is the horizon.
  const far=new Float32Array(SH),wide=new Float32Array(SH),fade=new Float32Array(SH);
  for(let y=0;y<SH;y++){const t=(y+.5)/SH,z=1/(t*.94+.06);far[y]=z*5.2;wide[y]=z*1.15;fade[y]=Math.min(1,t*3+.08)}
  return {canvas:c,draw(clock){
    const d1=clock*.11,d2=-clock*.07;
    for(let y=0,o=0;y<SH;y++){
      const v=far[y],w=wide[y],k=fade[y];
      for(let x=0;x<SW;x++,o+=4){
        const u=(x/SW-.5)*w*9;
        const n=(at(u+d1+40,v*1.9)+at(u*.55+d2+90,v*.9+17)+.5*at(u*2.1-d1*1.6+7,v*3.6+50))/2.5-.5;   // about -.3 to .3
        if(n>0){data[o]=241;data[o+1]=238;data[o+2]=229;data[o+3]=255*Math.min(1,n*1.25)*k}
        else{data[o]=70;data[o+1]=97;data[o+2]=76;data[o+3]=255*Math.min(1,-n*.85)*k}
      }
    }
    g.putImageData(image,0,0);
  }};
}
function rng(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}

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
  let state=offingState(books,now()),narrow=false,town=null,mirror=null,shown=1,from=1,began=0,span=0,settled=false;
  let raf=0,previous=0,clock=0,tinted=null,tintFar=-1,back=null,swell=null,swellAt=-1;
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
    // The reflection is not a second town: it is drawn small and large again so the detail
    // goes, then laid over itself downward so it runs, and it thins out toward the viewer.
    const whole=put(turned),small=doc.createElement('canvas'),run=doc.createElement('canvas');
    small.width=Math.max(1,Math.round(whole.width/7));small.height=Math.max(1,Math.round(whole.height/3));
    const sg=small.getContext('2d');sg.imageSmoothingQuality='high';sg.drawImage(whole,0,0,small.width,small.height);
    run.width=whole.width;run.height=Math.round(whole.height*1.35);
    const g=run.getContext('2d'),reach=whole.height*.3,steps=14;
    g.imageSmoothingQuality='high';
    for(let i=0;i<steps;i++){g.globalAlpha=i?.16:1;g.drawImage(small,0,reach*i/steps,whole.width,whole.height)}
    g.globalAlpha=1;
    const fade=g.createLinearGradient(0,0,0,run.height);
    fade.addColorStop(0,'rgba(0,0,0,.3)');fade.addColorStop(.55,'rgba(0,0,0,.72)');fade.addColorStop(1,'rgba(0,0,0,1)');
    g.globalCompositeOperation='destination-out';g.fillStyle=fade;g.fillRect(0,0,run.width,run.height);
    mirror={image:run,top:turned.top};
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
  // The town and its reflection at the shown distance, paled toward the mist: feet and all.
  function tint(scale,far){
    const w=Math.max(1,Math.round(town.width*scale)),h=Math.max(1,Math.round(town.height*scale)),mh=Math.max(1,Math.round(mirror.image.height*scale));
    const make=(image,height,alpha)=>{const c=doc.createElement('canvas');c.width=w;c.height=height;const g=c.getContext('2d');
      g.imageSmoothingQuality='high';g.globalAlpha=alpha;g.drawImage(image,0,0,w,height);g.globalAlpha=1;
      g.globalCompositeOperation='source-atop';g.fillStyle='rgba('+MIST+','+(.78*Math.pow(far,1.25))+')';g.fillRect(0,0,w,height);return c};
    tinted={town:make(town,h,1),mirror:make(mirror.image,mh,.8),scale};tintFar=far;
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
    g.fillStyle=band(.7);g.fillRect(0,hz-H*.09,W,H*.16);
    // The water's surface, under the town and its reflection. No line of light is drawn.
    if(!swell)swell=seaSurface(doc);
    if(swellAt!==clock){swell.draw(clock);swellAt=clock}
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(swell.canvas,0,hz,W,H-hz);
    if(town){
      const scale=Math.min(W*(narrow?1.5:.8)/town.width/(1+2.6*far),H*.84/town.height);
      if(Math.abs(far-tintFar)>.0015||!tinted)tint(scale,far);
      const tw=tinted.town.width,th=tinted.town.height,foot=hz+H*.26*Math.pow(1-far,1.3),x=Math.round((W-tw)/2),top=foot-th;
      // The reflection, in thin rows that lean a little with the water's clock.
      const m=tinted.mirror,my=top+mirror.top*tinted.scale,row=Math.max(2,Math.round(ratio*1.5)),sway=tw*.007;
      for(let y=0;y<m.height;y+=row){
        const d=y/m.height,dx=Math.sin(clock*.9+y/row*.55)*sway*(.25+d)+Math.sin(clock*.37+y/row*.13)*sway*.8*d;
        g.drawImage(m,0,y,tw,Math.min(row,m.height-y),x+dx,my+y,tw,Math.min(row,m.height-y));
      }
      g.drawImage(tinted.town,x,top);
    }
    // Over the town the haze lies only as far as the town is away, so a near town is not cut by it.
    if(far>.02){g.fillStyle=band(.75*Math.pow(far,1.6));g.fillRect(0,hz-H*.09,W,H*.16)}
    stage.dataset.clock=clock.toFixed(2);stage.dataset.shown=shown.toFixed(3);stage.dataset.settled=String(settled);
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&!host.closest('[hidden]');
  function place(time){   // where the town is on its way in
    if(settled||!town)return;
    if(!began)began=time;
    const t=span?clamp((time-began)/span,0,1):1;
    shown=from+(state.far-from)*smooth(t);
    if(t>=1){shown=state.far;settled=true}
  }
  function frame(time){
    if(!canMove()){raf=0;previous=0;rest();return}
    if(!previous)previous=time;
    else if(time-previous>=1000/30-1){clock+=Math.min(.1,(time-previous)/1000);previous=time;place(time);paint()}
    raf=frames.request(frame);
  }
  // Reduced motion, or a view that is not shown: the town is where it stops and the water is still.
  function rest(){if(town&&(!settled||clock)&&reduce.matches){shown=state.far;settled=true;clock=0;paint()}}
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
    span=reduce.matches||way<.02?0:(3+9*way)*1000;shown=span?from:state.far;settled=!span;
    try{view.localStorage.setItem(KEY,state.far.toFixed(4))}catch{}
    run();
  },30);
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf);view.clearInterval(tick);view.clearTimeout(later)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>run());
}
