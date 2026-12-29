// 相転, the scene only (DESIGN.md, 相転). Flakes on dark ground; light is a wave that leaves a
// page, follows the links, reaches as far as the island reaches and dies. Inside a ring it stays.
// No line is drawn: a link is seen only while light is on it, as a stain without an edge.
// This module owns the clock and what the reader's hand did (the day, the chosen page, the held
// page); what stands around the picture is drawn by ./index.js from the one value it reports.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {PHASE_SPEC,phaseDay,phaseLayout,layoutBox,steps,flash,flake,hash01,dayLabel,sentence,reachOf} from './model.js';

const GROUND=[13,23,18],QUIET=[0xB9,0xC8,0xAE],IVORY=[0xF1,0xEE,0xE5],STAIN=[200,212,192];
const {front:CW,wet:WET,island:ISLAND}=PHASE_SPEC;
const HOLD_AFTER=260,NEAR=24;

// A soft field at low resolution: discs are laid in, then blurred until they have no edge.
function field(w,h){
  const a=new Float32Array(w*h),b=new Float32Array(w*h);
  function disc(x,y,r,v){
    const x0=Math.max(0,Math.floor(x-r-1)),x1=Math.min(w-1,Math.ceil(x+r+1)),y0=Math.max(0,Math.floor(y-r-1)),y1=Math.min(h-1,Math.ceil(y+r+1));
    for(let py=y0;py<=y1;py++)for(let px=x0,k=py*w+x0;px<=x1;px++,k++){
      const c=r+.5-Math.hypot(px-x,py-y);
      if(c>0){const val=c<1?v*c:v;if(val>a[k])a[k]=val}
    }
  }
  function pass(src,dst,r,n,stride,lines,jump){
    const span=2*r+1;
    for(let l=0;l<lines;l++){
      const o=l*jump;let sum=0;
      for(let i=-r;i<=r;i++)sum+=src[o+Math.min(n-1,Math.max(0,i))*stride];
      for(let i=0;i<n;i++){
        dst[o+i*stride]=sum/span;
        sum+=src[o+Math.min(n-1,i+r+1)*stride]-src[o+Math.max(0,i-r)*stride];
      }
    }
  }
  // Two box passes each way: soft enough that no disc keeps an edge.
  function blur(r){for(let k=0;k<2;k++){pass(a,b,r,w,1,h,w);pass(b,a,r,h,w,w,1)}}
  return {a,disc,blur,clear(){a.fill(0)}};
}

export function phaseScene(els,{index,found},{signal,lifecycle,doc,onView,startDay}){
  const {wrap,stage,canvas}=els,view=doc.defaultView,reduce=view.matchMedia('(prefers-reduced-motion: reduce)');
  const frames=frameScheduler.client('phase',signal,()=>lifecycle?.active!==false);
  const pages=index.pages,m=pages.length,ids=pages.map(page=>page.id);
  const layout=phaseLayout(index,found);
  const wet=new Float32Array(m),keep=new Float32Array(m),light=new Float32Array(m),wob=new Float32Array(m),level=new Float32Array(m);
  const born=new Float32Array(m).fill(-1),seen=new Uint8Array(m),px=new Float32Array(m),py=new Float32Array(m);
  const breath=ids.map(id=>hash01(id+':kp')),still=ids.map(()=>null);
  let ready=false,narrow=false,W=0,H=0,sc=1,q=3,soft=null,lake=null,image=null,low=null,mid=null,grain=null,R=3;
  let at=Math.max(0,Math.min(found.days.length-1,startDay??found.days.length-1)),day=null,edges=[],starts=new Map();
  let clock=0,previous=0,raf=0,chosen=-1,held=-1,grip=0,userWaves=[],press=null,holdTimer=0,told=null;

  // ---- the day -------------------------------------------------------------------------------
  function setDay(next,{quiet=false}={}){
    const before=day;
    at=Math.max(0,Math.min(found.days.length-1,next));
    day=phaseDay(index,found.days[at].day,held);
    edges=[];
    for(const link of index.links){
      if(link.day>day.day)break;
      const ring=day.ring.of[link.a]>=0&&day.ring.of[link.a]===day.ring.of[link.b];
      edges.push({a:link.a,b:link.b,ring,lit:day.size[link.a]>=ISLAND,period:1.7+1.3*hash01(ids[link.a]+':'+link.b),phase:hash01(ids[link.b]+':'+link.a)});
    }
    // A wave keeps its beat while its island is what it was; a changed island starts again soon.
    const kept=new Map();
    for(const wave of day.waves){
      const members=day.land.list[day.land.of[wave.source]].length,old=starts.get(wave.source);
      const touched=held>=0&&day.land.of[held]===day.land.of[wave.source]||before?.held>=0&&day.land.of[before.held]===day.land.of[wave.source];
      wave.t0=old&&old.members===members&&!touched?old.t0:clock+(before?(touched?.5:.4+1.2*hash01(ids[wave.source]+':re')):wave.start);
      kept.set(wave.source,{t0:wave.t0,members});
    }
    starts=kept;
    for(let i=0;i<m;i++){
      const here=day.near[i].length>0;
      if(here&&!seen[i])born[i]=before&&!quiet?clock+.2+.7*hash01(ids[i]+':born'):-1;
      seen[i]=here?1:0;
      if(!here){wet[i]=keep[i]=light[i]=0}
    }
    userWaves=userWaves.filter(wave=>wave.day===day.day&&wave.held===held);
    if(chosen>=0&&!seen[chosen])chosen=-1;
    if(reduce.matches)settle();
    tell();wake();
  }
  // Without motion the picture shows where light has been and where it stays.
  function settle(){
    const lost=new Set(day.lost);
    for(let i=0;i<m;i++){
      const lit=seen[i]&&day.size[i]>=ISLAND&&!lost.has(i)&&i!==held;
      wet[i]=lit?1:0;keep[i]=lit&&day.ring.of[i]>=0?1:0;light[i]=0;wob[i]=0;born[i]=-1;
    }
    grip=held>=0?1:0;
  }

  // ---- size ----------------------------------------------------------------------------------
  function fit(){
    const size=stage.getBoundingClientRect();if(!size.width||!size.height)return false;
    W=size.width;H=size.height;
    const X=narrow?layout.Y:layout.X,Y=narrow?layout.X:layout.Y,padX=narrow?18:44,padTop=narrow?70:44,padBottom=narrow?24:30;
    // Almost all flakes decide the size; the few far ones are brought in to the edge.
    const box=layoutBox(layout.X,layout.Y,.95),[x0,x1,y0,y1]=narrow?[box.y0,box.y1,box.x0,box.x1]:[box.x0,box.x1,box.y0,box.y1];
    sc=Math.min((W-2*padX)/(x1-x0||1),(H-padTop-padBottom)/(y1-y0||1));
    for(let i=0;i<m;i++){
      px[i]=Math.max(10,Math.min(W-10,(X[i]-(x0+x1)/2)*sc+W/2));
      py[i]=Math.max(10,Math.min(H-10,(Y[i]-(y0+y1)/2)*sc+(H+padTop-padBottom)/2));
    }
    const ratio=Math.min(2,view.devicePixelRatio||1);
    canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
    // The stain is computed small: its smallest disc is about three cells across.
    q=Math.max(2,sc*.46/3);R=sc*.46/q;
    const lw=Math.max(8,Math.round(W/q)),lh=Math.max(8,Math.round(H/q));
    soft=field(lw,lh);lake=field(lw,lh);
    low=doc.createElement('canvas');low.width=lw;low.height=lh;image=low.getContext('2d').createImageData(lw,lh);
    // Two fixed textures: a slow unevenness and a grain. They mean nothing.
    const noise=(cell,seed)=>{
      const gw=Math.ceil(lw/cell)+2,gh=Math.ceil(lh/cell)+2,g=new Float32Array(gw*gh),out=new Float32Array(lw*lh);
      for(let i=0;i<g.length;i++)g[i]=hash01(seed+i);
      for(let y=0;y<lh;y++)for(let x=0;x<lw;x++){
        const fx=x/cell,fy=y/cell,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,k=iy*gw+ix;
        out[y*lw+x]=(g[k]*(1-tx)+g[k+1]*tx)*(1-ty)+(g[k+gw]*(1-tx)+g[k+gw+1]*tx)*ty;
      }
      return out;
    };
    mid=noise(Math.max(2,14/q),'mid');grain=noise(1,'grain');
    still.fill(null);
    return true;
  }

  // ---- one step of time ----------------------------------------------------------------------
  const fronts=[];
  function advance(dt){
    clock+=dt;
    const fade=Math.exp(-dt/PHASE_SPEC.fall);
    for(let i=0;i<m;i++){light[i]*=fade;wob[i]=0}
    fronts.length=0;
    const pass=(wave,since,repeat)=>{
      const {far,from}=wave;
      for(let i=0;i<m;i++){
        const d=far[i];
        if(d<0||born[i]>clock)continue;
        let t=since-CW*d*d,next=t;
        if(repeat){if(t>=0){t%=wave.period;next=t-wave.period}}
        if(t>=0){
          const v=flash(t);
          if(v>light[i])light[i]=v;
          if(t<4)wob[i]+=.45*Math.exp(-t/.9)*Math.cos(t*2*Math.PI*1.5);
          if(t<.5)wet[i]=1;
        }
        // The front on its way from the page before to this one.
        if(d>0&&next<0){
          const span=CW*(2*d-1),k=1+next/span;
          if(k>0&&k<1&&born[from[i]]<=clock)fronts.push(from[i],i,k);
        }
      }
    };
    for(const wave of day.waves)pass(wave,clock-wave.t0,true);
    userWaves=userWaves.filter(wave=>clock-wave.t0<CW*wave.most**2+5);
    for(const wave of userWaves)pass(wave,clock-wave.t0,false);
    const lost=day.lost.length?new Set(day.lost):null,ease=Math.min(1,dt/.9),dry=Math.min(1,dt/1.2);
    for(let i=0;i<m;i++){
      if(!seen[i])continue;
      const gone=lost?.has(i)||i===held;
      if(gone)wet[i]-=wet[i]*dry;
      const inRing=day.ring.of[i]>=0&&wet[i]>.5&&!gone;
      keep[i]+=((inRing?1:0)-keep[i])*ease;
    }
    grip+=((held>=0?1:0)-grip)*Math.min(1,dt/.18);
  }

  // ---- the picture ---------------------------------------------------------------------------
  const mix=(a,b,k)=>'rgb('+Math.round(a[0]+(b[0]-a[0])*k)+','+Math.round(a[1]+(b[1]-a[1])*k)+','+Math.round(a[2]+(b[2]-a[2])*k)+')';
  const CURVE=Float32Array.from({length:257},(_,i)=>Math.pow(Math.min(1,i/256*1.25),1.6)*.5);
  function shape(g,i,radius,tilt){
    let f;
    if(tilt<.004&&radius===still[i]?.radius)f=still[i];
    else{f=flake(ids[i],radius,tilt);f.radius=radius;if(tilt<.004)still[i]=f}
    const c=f.corners,x=px[i],y=py[i];
    g.beginPath();g.moveTo(x+c[0][0],y+c[0][1]);g.lineTo(x+c[1][0],y+c[1][1]);g.lineTo(x+c[2][0],y+c[2][1]);g.lineTo(x+c[3][0],y+c[3][1]);g.closePath();
    return f.face;
  }
  function paint(){
    if(!ready||!W)return;
    const g=canvas.getContext('2d'),ratio=canvas.width/W,moving=!reduce.matches;
    g.setTransform(ratio,0,0,ratio,0,0);g.globalAlpha=1;
    g.fillStyle=mix(GROUND,GROUND,0);g.fillRect(0,0,W,H);
    soft.clear();lake.clear();const began=view.performance.now();
    let lit=0,kept=0;
    for(let i=0;i<m;i++){
      level[i]=0;
      if(!seen[i]||born[i]>clock)continue;
      const small=day.size[i]<ISLAND,hold=i===held?grip:0;
      const base=WET*wet[i]+.62*keep[i]*(moving?.82+.18*Math.sin(2*Math.PI*(clock/3.1+breath[i])):1);
      const lv=Math.max(light[i],base)*(1-hold);
      level[i]=lv;if(light[i]>.3)lit++;if(keep[i]>.5)kept++;
      if(!small&&lv>.02)soft.disc(px[i]/q,py[i]/q,R,.2+.8*lv);
      const age=clock-born[i],grow=born[i]>0&&age<3?Math.min(1.2,1-Math.exp(-age*4)*Math.cos(age*6)):1;
      const radius=sc*(small?.22:.29)*grow*(1+.14*light[i])*(1-.25*hold);
      const face=shape(g,i,grow===1&&light[i]<.004&&!hold?sc*(small?.22:.29):radius,.5*light[i]+.25*wob[i]);
      const lum=(.16+.14*face)*(small?.5:1)+lv*(.25+.75*face);
      g.globalAlpha=Math.min(1,lum);g.fillStyle=mix(QUIET,IVORY,Math.min(1,lv*1.3));g.fill();
    }
    g.globalAlpha=1;
    for(const e of edges){
      const la=level[e.a],lb=level[e.b];
      if(born[e.a]>clock||born[e.b]>clock)continue;
      const v=Math.min(la,lb);
      if(e.lit&&v>.05)for(const k of [.25,.5,.75])soft.disc((px[e.a]+(px[e.b]-px[e.a])*k)/q,(py[e.a]+(py[e.b]-py[e.a])*k)/q,R*.8,.15+.7*v);
      const kv=Math.min(keep[e.a],keep[e.b]);
      if(e.ring&&kv>.03&&e.a!==held&&e.b!==held){
        for(const k of [0,.33,.66,1])lake.disc((px[e.a]+(px[e.b]-px[e.a])*k)/q,(py[e.a]+(py[e.b]-py[e.a])*k)/q,R*.75,.45*kv);
        if(moving){
          // Inside a ring a light keeps going from page to page.
          const ph=(clock/e.period+e.phase)%1,k=ph*ph*(3-2*ph);
          lake.disc((px[e.a]+(px[e.b]-px[e.a])*k)/q,(py[e.a]+(py[e.b]-py[e.a])*k)/q,R*.55,kv*(.45+.55*Math.sin(Math.PI*ph)));
        }
      }
    }
    for(let n=0;n<fronts.length;n+=3){
      const a=fronts[n],b=fronts[n+1],t=fronts[n+2],k=t*t*(3-2*t);
      soft.disc((px[a]+(px[b]-px[a])*k)/q,(py[a]+(py[b]-py[a])*k)/q,R*.75,.85);
    }
    const r1=Math.max(1,Math.round((Math.sqrt(6*(.95*R)**2+1)-1)/2)),r2=Math.max(1,Math.round((Math.sqrt(6*(.8*R)**2+1)-1)/2));
    soft.blur(r1);lake.blur(r2);
    const out=image.data,s=soft.a,l=lake.a;
    for(let k=0,o=0;k<s.length;k++,o+=4){
      const st=Math.min(1,s[k]*(.78+.5*mid[k])),al=CURVE[Math.round(st*256)]*(.88+.24*grain[k]);
      const la=Math.min(1,l[k]*1.6)*.55*(.9+.2*grain[k]),alpha=1-(1-al)*(1-la);
      if(alpha<.004){out[o+3]=0;continue}
      const ws=al*(1-la)/alpha,wl=la/alpha;
      out[o]=STAIN[0]*ws+IVORY[0]*wl;out[o+1]=STAIN[1]*ws+IVORY[1]*wl;out[o+2]=STAIN[2]*ws+IVORY[2]*wl;out[o+3]=alpha*255;
    }
    low.getContext('2d').putImageData(image,0,0);
    g.imageSmoothingEnabled=true;g.drawImage(low,0,0,W,H);
    // The held page: the light around it is taken away, and the page itself stays plain to see.
    if(held>=0&&grip>.01){
      const x=px[held],y=py[held],r=Math.max(20,sc*1.3),hole=g.createRadialGradient(x,y,0,x,y,r);
      hole.addColorStop(0,'rgba(13,23,18,'+(.85*grip)+')');hole.addColorStop(.55,'rgba(13,23,18,'+(.6*grip)+')');hole.addColorStop(1,'rgba(13,23,18,0)');
      g.fillStyle=hole;g.fillRect(x-r,y-r,2*r,2*r);
      shape(g,held,sc*.26,.2);g.globalAlpha=grip;g.fillStyle=mix(IVORY,IVORY,0);g.fill();g.globalAlpha=1;
    }
    if(chosen>=0&&chosen!==held&&seen[chosen]){shape(g,chosen,sc*.34,.3);g.fillStyle=mix(IVORY,IVORY,0);g.fill()}
    Object.assign(stage.dataset,{phaseLit:String(lit),phaseKept:String(kept),phaseClock:clock.toFixed(2),phaseCost:(view.performance.now()-began).toFixed(1)});
  }

  // ---- the clock -----------------------------------------------------------------------------
  const canMove=()=>ready&&!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&!wrap.getRootNode().host?.closest('[hidden]');
  function frame(time){
    raf=0;
    if(!canMove()){previous=0;return}
    // About thirty pictures a second: the light is slow, and the stain is computed by hand.
    if(!previous){previous=time;paint()}
    else if(time-previous>=1000/30-2){advance(Math.min(.1,(time-previous)/1000));previous=time;paint()}
    raf=frames.request(frame);
  }
  function wake(){
    if(!ready)return;
    if(reduce.matches){settle();paint();return}
    if(!raf&&canMove()){previous=0;raf=frames.request(frame)}
    else if(!raf)paint();
  }

  // ---- what is reported ----------------------------------------------------------------------
  function tell(){
    const numbers=found.days[at],one=i=>({i,id:ids[i],title:pages[i].title});
    const next={ready,narrow,at,label:dayLabel(numbers.day),largest:numbers.largest,ring:numbers.ring,pages:numbers.pages,says:sentence(found,at),
      chosen:chosen>=0?{...one(chosen),...reachOf(index,numbers.day,chosen)}:null,
      held:held>=0?{...one(held),lost:day.lost.length}:null,
      // The pages of the lit islands, island by island, each island in the order it was written.
      // The order does not depend on the held page: a button that has the keyboard is not moved.
      marks:ready?day.land.list.filter(members=>members.length>=ISLAND).flatMap(members=>
        [...members].sort((a,b)=>a-b).map(i=>({...one(i),left:px[i]/W*100,top:py[i]/H*100}))):[]};
    Object.assign(stage.dataset,{phaseDay:String(numbers.day),phaseHeld:held>=0?ids[held]:'',phaseLost:String(day?.lost.length??0),phaseChosen:chosen>=0?ids[chosen]:''});
    const key=JSON.stringify([next.ready,next.narrow,next.at,next.chosen?.i,next.held?.i,W,H]);
    if(key===told)return;
    told=key;onView(next);
  }

  // ---- the hand ------------------------------------------------------------------------------
  function nearest(x,y){
    let best=-1,d=NEAR*NEAR;
    for(let i=0;i<m;i++){
      if(!seen[i])continue;
      const dd=(px[i]-x)**2+(py[i]-y)**2;
      if(dd<d){d=dd;best=i}
    }
    return best;
  }
  function choose(i){
    chosen=i>=0&&seen[i]?i:-1;
    if(chosen>=0&&!reduce.matches){
      // Light is put in at the chosen page and goes as far as that page reaches.
      const reach=steps(day.near,chosen,held);
      userWaves.push({far:reach.far,from:reach.from,most:reach.most,t0:clock,day:day.day,held});
      if(userWaves.length>4)userWaves.shift();
    }
    tell();wake();
  }
  function hold(i){
    const next=i>=0&&seen[i]?i:-1;
    if(next===held)return;
    held=next;setDay(at);
  }
  function point(event){const box=stage.getBoundingClientRect();return [event.clientX-box.left,event.clientY-box.top]}
  function endPress(){view.clearTimeout(holdTimer);holdTimer=0;press=null}
  canvas.addEventListener('pointerdown',event=>{
    if(!ready||event.button>0)return;
    const [x,y]=point(event),i=nearest(x,y);
    press={id:event.pointerId,x,y,i};
    if(i>=0)holdTimer=view.setTimeout(()=>{holdTimer=0;if(press?.i===i){press.held=true;hold(i)}},HOLD_AFTER);
  },{signal});
  canvas.addEventListener('pointermove',event=>{
    if(!press||event.pointerId!==press.id||press.held)return;
    const [x,y]=point(event);
    if(Math.hypot(x-press.x,y-press.y)>10)endPress();
  },{signal});
  canvas.addEventListener('pointerup',event=>{
    if(!press||event.pointerId!==press.id)return;
    const {i,held:was}=press;endPress();
    if(was)hold(-1);else choose(i===chosen?-1:i);
  },{signal});
  for(const type of ['pointercancel','pointerleave'])canvas.addEventListener(type,()=>{const was=press?.held;endPress();if(was)hold(-1)},{signal});
  canvas.addEventListener('contextmenu',event=>event.preventDefault(),{signal});

  // ---- start ---------------------------------------------------------------------------------
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    if(!ready)return;
    if(fit()){told=null;tell();wake();if(!raf)paint()}
  }
  // The places take about a second to find. Until they are found only the ground is shown, and
  // the finished picture appears once (VDS-WLD-261): the work is done in pieces between frames.
  function work(){
    if(signal?.aborted)return;
    const until=view.performance.now()+10;
    let done=false;
    while(!done&&view.performance.now()<until)done=layout.turns(12);
    if(!done){view.setTimeout(work,0);return}
    ready=true;wrap.classList.add('ready');stage.dataset.phaseReady='true';
    fit();setDay(at,{quiet:true});tell();wake();
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{wake()},{signal});
  doc.addEventListener('visibilitychange',wake,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf);endPress()},{once:true});
  stage.dataset.phaseReady='false';
  compose();tell();
  (lifecycle?.onActivate??(begin=>begin(signal)))(()=>{previous=0;wake()});
  work();
  return {
    setDay(i){if(ready&&i!==at)setDay(i)},
    choose(i){if(ready)choose(i)},
    hold(i){if(ready)hold(i)},
    // For checks: move the clock by hand and draw.
    advance(seconds){if(!ready)return;for(let t=0;t<seconds;t+=1/30)advance(Math.min(1/30,seconds-t));paint()}
  };
}
