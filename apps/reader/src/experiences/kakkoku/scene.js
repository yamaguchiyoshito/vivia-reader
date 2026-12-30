// 各刻, the scene only (DESIGN.md, 各刻). Every lit page is a thin fragment that turns on three
// axes and strays around its own place; how fast is the page's own interval. The few with the
// longest intervals stand near, large, dim and slow; the short ones are far, small and quick.
// Behind everything is dust that is no page. The picture is made on the GPU (./gl.js); without
// WebGL2 each layer is drawn small on a 2D canvas and scaled up. This module owns the clock and what the hand did; ./index.js draws the rest.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {createPainter} from './gl.js';
import {KAKKOKU_SPEC,beats,level,shard,motion,pose,sheetLine,hash01} from './model.js';

const GROUND='#0e1713',GROUND_RGB=[14,23,19],LOW=[125,150,126],HIGH=[241,238,229];
const RIM=.3;                                  // how much of a fragment's light is left at its edge (GPU)
const {scale:SCALE,wander:WANDER,gain:GAIN,dust:DUST}=KAKKOKU_SPEC;
const DEPTH=[.45,.3,.2],RES=[1/6,.6,.5];      // how much nearer and farther it comes; how finely a layer is drawn
const SLOW=.18,NEAR=26;                        // a chosen fragment moves this much as fast; how near a press must be
const tone=a=>{const k=Math.min(1,a*1.9);return 'rgba('+Math.round(LOW[0]+(HIGH[0]-LOW[0])*k)+','+Math.round(LOW[1]+(HIGH[1]-LOW[1])*k)+','+Math.round(LOW[2]+(HIGH[2]-LOW[2])*k)+','+Math.min(1,a).toFixed(3)+')'};

export function kakkokuScene(els,model,{signal,lifecycle,doc,onView}){
  const {wrap,stage,canvas,marks}=els,view=doc.defaultView,reduce=view.matchMedia('(prefers-reduced-motion: reduce)');
  const frames=frameScheduler.client('kakkoku',signal,()=>lifecycle?.active!==false);
  const lit=model.lit,n=lit.length,dark=model.pages.filter(page=>page.layer<0);
  const parts=lit.map(page=>({page,shape:shard(page),move:motion(page),cycle:beats(page),lag:0,x:0,y:0,r:0,a:0}));
  const slot=new Map(lit.map((page,k)=>[page.i,k])),order=[2,1,0].flatMap(layer=>parts.filter(part=>part.page.layer===layer));
  const dust=Array.from({length:DUST},(_,i)=>({x:(i*.61803398875)%1,y:(i*.7548776662)%1,v:(i*.569840291)%1,p:(i*.3819660113)%1}));
  const layers=RES.map(()=>doc.createElement('canvas')),glow=doc.createElement('canvas'),at={};
  // The GPU picture, where there is a GPU. For checks: ?kakkoku=2d never asks for it, ?kakkoku=gl
  // takes WebGL2 even when the browser would run it without a GPU.
  const asked=/[?&]kakkoku=(2d|gl)\b/.exec(view.location.search)?.[1];
  const painter=asked==='2d'?null:createPainter(canvas,{ground:GROUND_RGB,low:LOW,high:HIGH,anyway:asked==='gl'});
  const corners=part=>part.shape.length/2*3;
  const sharp={vertices:new Float32Array((parts.reduce((sum,part)=>sum+corners(part),0)+DUST*3)*3),count:0};
  const near={vertices:new Float32Array(parts.filter(part=>part.page.layer===0).reduce((sum,part)=>sum+corners(part),0)*3),count:0};
  stage.dataset.kakkokuPicture=painter?'webgl':'2d';
  let W=0,H=0,dpr=1,sc=1,narrow=false,clock=0,previous=0,raf=0,running=true,chosen=-1,pointed=-1,ease=0,told=null,tick=0,buttons=null;

  function fit(){
    const box=stage.getBoundingClientRect(),w=Math.round(box.width),h=Math.round(box.height);
    if(!w||!h||(w===W&&h===H))return false;
    W=w;H=h;dpr=Math.min(2,view.devicePixelRatio||1);sc=Math.min(1.2,Math.max(.5,W/1440));
    canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
    layers.forEach((layer,k)=>{layer.width=Math.max(1,Math.round(W*RES[k]));layer.height=Math.max(1,Math.round(H*RES[k]))});
    glow.width=Math.max(1,Math.round(W/4));glow.height=Math.max(1,Math.round(H/4));
    return true;
  }
  function advance(dt){
    clock+=dt;
    const held=chosen>=0?slot.get(chosen):pointed>=0?slot.get(pointed):undefined;
    if(held!==undefined)parts[held].lag+=dt*(1-SLOW);
    ease+=((chosen>=0?1:0)-ease)*Math.min(1,dt*5);
  }
  function path(g,part,k,inner){
    const s=part.shape,m=k*inner;
    g.beginPath();
    for(let j=0;j<s.length;j+=2){
      const x=part.x+(s[j]*at.xx+s[j+1]*at.xy)*m,y=part.y+(s[j]*at.yx+s[j+1]*at.yy)*m;
      if(j)g.lineTo(x,y);else g.moveTo(x,y);
    }
    g.closePath();
  }
  // A fragment as a fan: full light at its middle, falling evenly to the rim.
  function fan(into,part,k,a){
    const s=part.shape,v=into.vertices,n=s.length;
    let o=into.count*3,px=part.x+(s[n-2]*at.xx+s[n-1]*at.xy)*k,py=part.y+(s[n-2]*at.yx+s[n-1]*at.yy)*k;
    for(let j=0;j<n;j+=2){
      const x=part.x+(s[j]*at.xx+s[j+1]*at.xy)*k,y=part.y+(s[j]*at.yx+s[j+1]*at.yy)*k;
      v[o++]=part.x;v[o++]=part.y;v[o++]=a;v[o++]=px;v[o++]=py;v[o++]=a*RIM;v[o++]=x;v[o++]=y;v[o++]=a*RIM;
      px=x;py=y;
    }
    into.count=o/3;
  }
  function paintGpu(began){
    const picked=chosen>=0?slot.get(chosen):undefined,fade=1-.6*ease;
    let shown=0;sharp.count=near.count=0;
    // Dust first: no page. It only says that there is depth behind the pages.
    const v=sharp.vertices;let o=0;
    for(let i=0;i<DUST;i++){
      const d=dust[i],w=.25+.5*d.v,amp=(18+30*d.p)*sc,x=d.x*W+amp*Math.sin(w*clock+i),y=d.y*H+amp*Math.cos(.8*w*clock+2.1*i);
      const r=(.8+1.1*d.p)*Math.max(.7,sc),turn=w*clock*3+i,flat=Math.abs(Math.cos(w*clock*2+i));
      const a=(.1+.22*d.v)*(.55+.45*Math.sin(clock*(.5+d.v)+i*1.7))*fade;
      for(let j=0;j<3;j++){const th=turn+j*2.1;v[o++]=x+r*Math.cos(th);v[o++]=y+r*Math.sin(th)*flat;v[o++]=a}
    }
    sharp.count=o/3;
    for(const part of order){
      const page=part.page,layer=page.layer,mine=picked!==undefined&&parts[picked]===part;
      pose(part.move,clock-part.lag,at);
      const amp=WANDER[layer]*sc,k=SCALE[layer]*sc*1.25*(1+DEPTH[layer]*at.z);
      part.x=page.place[0]*W+amp*at.dx;part.y=page.place[1]*H+amp*at.dy;part.r=k*9;
      let a=level(page,clock,part.cycle)*at.facing*GAIN[layer];
      if(mine)a+=(1.1-a)*ease;else a*=1-.7*ease;
      part.a=a;
      if(a<.012)continue;
      shown++;
      // The chosen fragment is drawn sharp wherever it stands.
      fan(layer===0&&!(mine&&ease>.5)?near:sharp,part,k,a*1.5);
    }
    if(!painter.draw(sharp,near,W,H))return;
    if(++tick%6===1||!moving())place();
    Object.assign(stage.dataset,{kakkokuClock:clock.toFixed(2),kakkokuShown:String(shown),kakkokuCost:(view.performance.now()-began).toFixed(1)});
  }
  function paint(){
    if(!W)return;
    if(painter)return paintGpu(view.performance.now());
    const began=view.performance.now(),g=canvas.getContext('2d'),ctx=layers.map((layer,k)=>{const c=layer.getContext('2d');c.setTransform(RES[k],0,0,RES[k],0,0);c.clearRect(0,0,W,H);return c});
    const picked=chosen>=0?slot.get(chosen):undefined;
    let shown=0;
    for(const part of order){
      const page=part.page,layer=page.layer,mine=picked!==undefined&&parts[picked]===part;
      pose(part.move,clock-part.lag,at);
      const amp=WANDER[layer]*sc,k=SCALE[layer]*sc*1.25*(1+DEPTH[layer]*at.z);
      part.x=page.place[0]*W+amp*at.dx;part.y=page.place[1]*H+amp*at.dy;part.r=k*9;
      let a=level(page,clock,part.cycle)*at.facing*GAIN[layer];
      if(mine)a+=(1.1-a)*ease;else a*=1-.7*ease;
      part.a=a;
      if(a<.012)continue;
      shown++;
      // The chosen fragment is drawn sharp wherever it stands.
      const c=ctx[mine&&ease>.5?1:layer];
      // Four fills, each inside the last, so the light falls off toward the edge without a step.
      for(let j=0;j<4;j++){path(c,part,k,1-.16*j);c.fillStyle=tone(a*(.34+.22*j));c.fill()}
    }
    g.setTransform(dpr,0,0,dpr,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;g.fillStyle=GROUND;g.fillRect(0,0,W,H);
    g.globalCompositeOperation='lighter';
    // Dust: no page. It only says that there is depth behind the pages.
    const fade=1-.6*ease;
    for(let i=0;i<DUST;i++){
      const d=dust[i],w=.25+.5*d.v,amp=(18+30*d.p)*sc,x=d.x*W+amp*Math.sin(w*clock+i),y=d.y*H+amp*Math.cos(.8*w*clock+2.1*i);
      const r=(.8+1.1*d.p)*Math.max(.7,sc),turn=w*clock*3+i,flat=Math.abs(Math.cos(w*clock*2+i));
      g.beginPath();
      for(let j=0;j<3;j++){const th=turn+j*2.1,px=x+r*Math.cos(th),py=y+r*Math.sin(th)*flat;if(j)g.lineTo(px,py);else g.moveTo(px,py)}
      g.closePath();g.fillStyle=tone((.1+.22*d.v)*(.55+.45*Math.sin(clock*(.5+d.v)+i*1.7))*fade);g.fill();
    }
    g.imageSmoothingEnabled=true;
    g.drawImage(layers[2],0,0,W,H);
    g.drawImage(layers[1],0,0,W,H);
    // The light that spills past an edge: the middle layer once more, drawn small and scaled up.
    const small=glow.getContext('2d');small.clearRect(0,0,glow.width,glow.height);small.drawImage(layers[1],0,0,glow.width,glow.height);small.drawImage(layers[2],0,0,glow.width,glow.height);
    g.globalAlpha=1;g.drawImage(glow,0,0,W,H);g.globalAlpha=.5;g.drawImage(glow,0,0,W,H);
    g.globalAlpha=1;g.drawImage(layers[0],0,0,W,H);
    g.globalCompositeOperation='source-over';
    if(++tick%6===1||!moving())place();
    Object.assign(stage.dataset,{kakkokuClock:clock.toFixed(2),kakkokuShown:String(shown),kakkokuCost:(view.performance.now()-began).toFixed(1)});
  }
  // The buttons follow their fragments, a few times a second.
  function place(){
    buttons??=marks?new Map([...marks.querySelectorAll('button[data-i]')].map(button=>[Number(button.dataset.i),button])):null;
    if(!buttons?.size){buttons=null;return}
    for(const part of parts){const button=buttons.get(part.page.i);if(button){button.style.left=(part.x/W*100).toFixed(2)+'%';button.style.top=(part.y/H*100).toFixed(2)+'%'}}
  }

  // ---- the clock -----------------------------------------------------------------------------
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!doc.hidden&&!wrap.getRootNode().host?.closest('[hidden]');
  const moving=()=>running&&!reduce.matches&&canMove();
  function frame(time){
    raf=0;
    if(!moving()){previous=0;return}
    if(previous)advance(Math.min(.1,(time-previous)/1000));
    previous=time;paint();
    raf=frames.request(frame);
  }
  function wake(){
    if(moving()){if(!raf){previous=0;raf=frames.request(frame)}}
    else{if(chosen>=0||ease>0)ease=chosen>=0?1:0;paint()}
  }

  // ---- what is reported ----------------------------------------------------------------------
  function tell(){
    const page=chosen>=0?model.pages[chosen]:null;
    const next={narrow,running:running&&!reduce.matches,still:reduce.matches,
      chosen:page?{i:page.i,id:page.id,title:page.title,line:sheetLine(page),lit:page.layer>=0}:null};
    Object.assign(stage.dataset,{kakkokuChosen:page?page.id:'',kakkokuRunning:String(next.running)});
    const key=JSON.stringify([next.narrow,next.running,next.still,chosen]);
    if(key===told)return;
    told=key;onView(next);
  }

  // ---- the hand ------------------------------------------------------------------------------
  function nearest(x,y){
    let best=-1,d=Infinity;
    for(const part of parts){
      if(part.a<.012)continue;
      const reach=Math.max(NEAR,part.r),dd=(part.x-x)**2+(part.y-y)**2;
      if(dd<reach*reach&&dd<d){d=dd;best=part.page.i}
    }
    if(best>=0)return best;
    // The dark can be pressed too: a page that sleeps is still at its place.
    d=NEAR*NEAR;
    for(const page of dark){const dd=(page.place[0]*W-x)**2+(page.place[1]*H-y)**2;if(dd<d){d=dd;best=page.i}}
    return best;
  }
  function choose(i){chosen=i>=0&&i<model.pages.length?i:-1;tell();wake()}
  function point(i){pointed=slot.has(i)?i:-1}
  function toggle(){running=!running;tell();wake()}
  canvas.addEventListener('click',event=>{
    const box=stage.getBoundingClientRect(),i=nearest(event.clientX-box.left,event.clientY-box.top);
    choose(i===chosen?-1:i);
  },{signal});

  // ---- start ---------------------------------------------------------------------------------
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    if(fit()){tell();if(!raf)paint();wake()}
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{tell();wake()},{signal});
  doc.addEventListener('visibilitychange',wake,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf);painter?.release()},{once:true});
  compose();tell();paint();
  wrap.classList.add('ready');stage.dataset.kakkokuReady='true';stage.dataset.kakkokuLit=String(n);
  (lifecycle?.onActivate??(begin=>begin(signal)))(()=>{previous=0;wake()});
  return {
    choose,point,toggle,
    // For checks: move the clock by hand and draw.
    advance(seconds){for(let t=0;t<seconds;t+=1/30)advance(Math.min(1/30,seconds-t));paint();place()}
  };
}
