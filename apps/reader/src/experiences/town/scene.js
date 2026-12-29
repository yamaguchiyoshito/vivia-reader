// 町, the scene only: the town across the water at night (DESIGN.md, 町). The model places the
// houses; this module paints them once for a size and puts one button on each lit window.
// Only the lights lying on the water move: they sway, swell and sink, and now and then a
// dash catches the light. A window never blinks.
// By day a city is its lines; at night no outline is drawn and the lights imply the houses.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {streakAt,brightestStretch,rng} from './model.js?v=town2';

const rgb=(c,a=1)=>'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+a+')';
const scale=(c,f)=>c.map(v=>Math.max(0,Math.min(255,v*f)));
// Cream, a little to the warm side of the paper. Gold is kept for candidates and is not used.
const WARM=[250,240,214],COOL=[232,240,224],GLOW=[214,206,168],DEEP=[8,15,12];

function ridgePath(g,line,step,bottom){
  g.beginPath();g.moveTo(0,bottom);
  line.forEach((y,i)=>g.lineTo(i*step,y));
  g.lineTo((line.length-1)*step,bottom);g.closePath();
}
function drawHouse(g,h){
  const {x,y,w,s}=h,base=[9+9*h.depth,16+13*h.depth,13+11*h.depth];
  const wall=rgb(scale(base,h.tone*.8)),roof=rgb(scale(base,h.tone*1.45+.08)),side=rgb(scale(base,h.tone*1.12));
  const poly=(fill,points)=>{g.fillStyle=fill;g.beginPath();points.forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));g.closePath();g.fill()};
  if(h.form==='side'){
    g.fillStyle=wall;g.fillRect(x-w/2,y-h.h,w,h.h);
    poly(roof,[[x-w/2-1.5*s,y-h.h],[x+w/2+1.5*s,y-h.h],[x+w/2-2.5*s+h.skew,y-h.h-h.roof],[x-w/2+2.5*s+h.skew,y-h.h-h.roof]]);
  }else if(h.form==='gable'){
    const gw=w*.7,rf=h.roof*1.25,edge=x+(h.deep>0?gw/2:-gw/2);
    poly(wall,[[x-gw/2,y],[x-gw/2,y-h.h],[x,y-h.h-rf],[x+gw/2,y-h.h],[x+gw/2,y]]);
    poly(roof,[[edge,y-h.h],[x,y-h.h-rf],[x+h.deep,y-h.h-rf-s],[edge+h.deep,y-h.h-s]]);
    poly(h.deep>0?side:rgb(scale(base,h.tone*.62)),[[edge,y-h.h],[edge+h.deep,y-h.h-s],[edge+h.deep,y-s],[edge,y]]);
  }else{
    g.fillStyle=wall;g.fillRect(x-w/2,y-h.h,w,h.h);
    poly(roof,[[x-w/2-1.5*s,y-h.h],[x+w/2+1.5*s,y-h.h],[x+w/2-3*s,y-h.h-h.roof*.8],[x-w/2+3*s,y-h.h-h.roof*.8]]);
    const lw=w*h.wing,lx=x+h.wingSide*(w/2+lw/2-1),top=y-h.h*.55;
    g.fillStyle=rgb(scale(base,h.tone*.7));g.fillRect(lx-lw/2,top,lw,h.h*.55);
    poly(side,[[lx-lw/2-s,top],[lx+lw/2+s,top],[lx+lw/2,top-3*s],[lx-lw/2,top-3*s]]);
  }
}
function drawTree(g,t){
  g.fillStyle=rgb([6+5*t.depth,11+8*t.depth,9+6*t.depth]);
  g.beginPath();g.moveTo(t.x-t.foot,t.y);
  const c=t.crown;
  for(let i=0;i<c.length;i++){
    const [px,py]=c[i],[nx,ny]=c[Math.min(c.length-1,i+1)];
    g.quadraticCurveTo(t.x+px,t.y+py,t.x+(px+nx)/2,t.y+(py+ny)/2);
  }
  g.lineTo(t.x+t.foot,t.y);g.closePath();g.fill();
}
// A light as light: a soft round fall-off, added to what is under it. No square edge.
function glow(g,x,y,radius,alpha,colour=GLOW){
  const fall=g.createRadialGradient(x,y,0,x,y,radius);
  fall.addColorStop(0,rgb(colour,alpha));fall.addColorStop(.35,rgb(colour,alpha*.42));fall.addColorStop(1,rgb(colour,0));
  g.fillStyle=fall;g.fillRect(x-radius,y-radius,radius*2,radius*2);
}
function drawLamp(g,lit){
  const {x,y,w,h,power,house}=lit,s=house.s,win=house.window;
  const colour=WARM.map((v,i)=>v+(COOL[i]-v)*win.warm*.8);
  g.globalCompositeOperation='lighter';
  glow(g,x,y,7*s+w,power*.5);glow(g,x,y,30*s,power*.2);glow(g,x,y,95*s,power*.07);
  if(lit.lamp.level===1&&win.spill)glow(g,x,y+h+3*s,6*s+w*.6,power*.12);
  g.globalCompositeOperation='source-over';
  if(win.soft){   // behind a curtain: the window itself has no edge
    g.save();g.translate(x,y);g.scale(1,h/w*1.25);glow(g,0,0,w*.9,power*.95,colour);g.restore();
  }else{
    g.fillStyle=rgb(colour,.55+.45*power);g.fillRect(x-w/2,y-h/2,w,h);
    if(win.wide){g.fillStyle=rgb(DEEP,.5);g.fillRect(x-.4*s,y-h/2,.8*s,h)}
  }
}

// The whole scene for one size, drawn once. The streaks on the water are drawn over it (drawStreaks).
function sceneImage(L,lit,width,doc){
  const {W,H,water,step}=L.frame,k=width/W,canvas=doc.createElement('canvas');
  canvas.width=width;canvas.height=Math.round(H*k);
  const g=canvas.getContext('2d');g.setTransform(k,0,0,k,0,0);
  // Sky: dark above, with the light that is left lying along the ridge.
  const sky=g.createLinearGradient(0,0,0,water);
  sky.addColorStop(0,'#1c2d27');sky.addColorStop(.3,'#2f463c');sky.addColorStop(.62,'#567361');sky.addColorStop(1,'#7f9c84');
  g.fillStyle=sky;g.fillRect(0,0,W,water);
  g.globalCompositeOperation='lighter';
  g.save();g.translate(W*.76,water-H*.04);g.scale(1,.42);glow(g,0,0,W*.5,.2,[150,170,128]);g.restore();
  g.globalCompositeOperation='source-over';
  const r=rng(77);
  for(let i=0;i<7;i++){   // long thin cloud, darker than the light behind it
    const cx=r()*W,cy=water*(.06+.4*r()),rx=W*(.16+.2*r());
    g.save();g.translate(cx,cy);g.scale(1,.05+.04*r());glow(g,0,0,rx,.26,[14,24,20]);g.restore();
  }
  ridgePath(g,L.far,step,water);g.fillStyle='#2c4036';g.fill();
  const haze=g.createLinearGradient(0,water-H*.1,0,water);
  haze.addColorStop(0,'rgba(108,138,116,0)');haze.addColorStop(1,'rgba(108,138,116,.2)');
  g.fillStyle=haze;g.fillRect(0,water-H*.1,W,H*.1);
  ridgePath(g,L.near,step,water);g.fillStyle='#0d1612';g.fill();
  for(const item of L.items)item.kind==='tree'?drawTree(g,item):drawHouse(g,item);
  // Water: the dark town above, turned over and softened by drawing it small and large again.
  // It is taken before the lights are lit, so that each light reaches the water only as a broken streak.
  const depth=H-water,small=doc.createElement('canvas');
  small.width=Math.max(1,Math.round(width/10));small.height=Math.max(1,Math.round(depth*k/10));
  const sg=small.getContext('2d');
  sg.translate(0,small.height);sg.scale(1,-1);
  sg.drawImage(canvas,0,Math.round((water-depth)*k),width,Math.round(depth*k),0,0,small.width,small.height);
  // The lights after the houses, so a nearer roof does not put one out.
  for(const one of lit)drawLamp(g,one);
  // Once more, smaller still, so that the turned-over ridge has no hard edge in the water.
  const soft=doc.createElement('canvas');soft.width=Math.max(1,Math.round(small.width/3));soft.height=Math.max(1,Math.round(small.height/3));
  const fg=soft.getContext('2d');fg.imageSmoothingQuality='high';fg.drawImage(small,0,0,soft.width,soft.height);
  sg.setTransform(1,0,0,1,0,0);sg.imageSmoothingQuality='high';sg.drawImage(soft,0,0,small.width,small.height);
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  g.drawImage(small,0,water,W,depth);
  const deep=g.createLinearGradient(0,water,0,H);
  deep.addColorStop(0,rgb(DEEP,.3));deep.addColorStop(1,rgb(DEEP,.72));
  g.fillStyle=deep;g.fillRect(0,water,W,depth);
  const w=rng(301);
  for(let i=0,count=Math.round(1300*W/1440);i<count;i++){   // ripples, as short lifts and falls of tone
    const d=Math.pow(w(),1.6),y=water+depth*d,x=w()*W,len=(10+60*w())*(.4+d*1.6);
    g.fillStyle=w()<.5?'rgba(150,180,160,'+(.02+.05*w())+')':'rgba(0,0,0,'+(.05+.12*w())+')';
    g.fillRect(x,y,len,.6+d);
  }
  g.globalCompositeOperation='lighter';
  for(const one of lit){g.save();g.translate(one.x,water);g.scale(1,3.2);glow(g,0,0,26*one.house.s,one.power*.06);g.restore()}
  g.globalCompositeOperation='source-over';
  g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,water-.75,W,1.5);
  const edge=g.createRadialGradient(W/2,H*.55,H*.35,W/2,H*.55,Math.hypot(W/2,H*.6));
  edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,0,0,.3)');
  g.fillStyle=edge;g.fillRect(0,0,W,H);
  return canvas;
}

// The streaks at the water's time t (seconds; null is the resting water). The canvas covers
// the water only; top is where the water begins, in town units.
function drawStreaks(g,dashes,k,t,top){
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,g.canvas.width,g.canvas.height);g.setTransform(k,0,0,k,0,-top*k);
  g.fillStyle='rgb(236,228,200)';
  for(const d of dashes){
    const now=streakAt(d,t);
    g.globalAlpha=now.alpha;g.fillRect(now.x,d.y,now.w,d.h);
  }
  g.globalAlpha=1;
}
// The water is drawn smaller on a machine that cannot keep up (tune).
const QUALITY=[1,.66,.5,.33];

// The scene: everything drawn on the two canvases, and nothing else. It is told which light is
// chosen and says when its layout changed; the head, the sheet and the legend are not its business.
export function townScene({wrap,stage,scroll,plate,canvas,waterCanvas,host},{L,lit,dashes},{signal,lifecycle,doc,onCompose}){
  const view=doc.defaultView,{W,H,water:shore}=L.frame;
  stage.style.setProperty('--water-top',(shore/H*100)+'%');
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('town',signal,()=>lifecycle?.active!==false);
  let narrow=null,chosen=null,scene=null,raf=0,previous=0,clock=0,drawn=false,quality=0,slow=[],sized=0;
  function paint(){
    const box=plate.getBoundingClientRect();if(!box.width)return;
    const ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),height=Math.round(width*H/W);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;sized=0}
    fitWater();
    if(scene?.width!==width)scene=sceneImage(L,lit,width,doc);
    const g=canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);g.drawImage(scene,0,0);
    const one=lit.find(l=>l.house.id===chosen);
    if(one){
      g.setTransform(width/W,0,0,width/W,0,0);g.globalCompositeOperation='lighter';
      glow(g,one.x,one.y,44*one.house.s,.3);g.globalCompositeOperation='source-over';
    }
    if(!drawn)water();
  }
  function fitWater(){
    const width=Math.max(1,Math.round(canvas.width*QUALITY[quality])),height=Math.max(1,Math.round(width*(H-shore)/W));
    if(sized===width)return;
    sized=width;waterCanvas.width=width;waterCanvas.height=height;drawn=false;
    stage.dataset.townWater=String(QUALITY[quality]);
  }
  const waterContext=waterCanvas.getContext('2d',{willReadFrequently:true});
  function water(){
    const moving=clock>0&&!reduce.matches,began=view.performance.now();
    drawStreaks(waterContext,dashes,waterCanvas.width/W,moving?clock:null,shore);
    drawn=true;waterCanvas.dataset.clock=clock.toFixed(2);
    if(moving)tune(view.performance.now()-began);
  }
  function tune(ms){
    stage.dataset.townCost=ms.toFixed(1);
    if(quality>=QUALITY.length-1)return;
    if(ms>60){quality++;slow=[];fitWater();return}
    slow.push(ms);if(slow.length<4)return;
    const middle=[...slow].sort((a,b)=>a-b)[2];slow=[];
    if(middle>14){quality++;fitWater()}
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&dashes.length>0&&!host.closest('[hidden]');
  function rest(){if(reduce.matches&&clock){clock=0;water()}}
  function frame(time){
    if(!canMove()){raf=0;previous=0;rest();return}
    if(previous&&time-previous>=1000/30-1){clock+=Math.min(.1,(time-previous)/1000);previous=time;water()}
    else if(!previous)previous=time;
    raf=frames.request(frame);
  }
  function run(){
    frames.cancel(raf);raf=previous=0;
    rest();
    if(canMove())raf=frames.request(frame);
  }
  function place(){
    const box=stage.getBoundingClientRect(),span=box.height?W*box.width/(box.height*W/H):W;
    scroll.scrollLeft=narrow?brightestStretch(L,lit,Math.min(W,span))*box.height/H:0;
  }
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow);place()}
    paint();
    onCompose({narrow,width:stage.getBoundingClientRect().width});
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',run,{signal});
  doc.addEventListener('visibilitychange',run,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>run());
  return {choose(id){chosen=id;paint()}};
}
