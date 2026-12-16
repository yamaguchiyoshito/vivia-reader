// Three independently advected noise fields; deterministic time and no state changes to article text.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';

export const FOG_DURATION=Object.freeze({focus:900,context:800,retreat:650,clear:1000,newCover:500,newReveal:700});
export const FOG_LAYERS=Object.freeze([
  Object.freeze({speed:0.5,period:45,seed:171,alpha:.42,scale:3}),
  Object.freeze({speed:1.4,period:31,seed:367,alpha:.57,scale:4}),
  Object.freeze({speed:2.8,period:20,seed:571,alpha:.61,scale:6})
]);
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>v*v*(3-2*v);
const mix=(a,b,t)=>a+(b-a)*t;
const wrap=(i,n)=>(i%n+n)%n;
function hash(x,y,seed){
  let v=Math.imul(x+111,0x9e3779b1)^Math.imul(y+37,0x85ebca6b)^Math.imul(seed+23,0x27d4eb2d);
  v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b);
  return ((v^(v>>>16))>>>0)/4294967295;
}
export function tileNoise(x,y,scale,seed){
  const sx=x*scale,sy=y*scale,ix=Math.floor(sx),iy=Math.floor(sy),u=smooth(sx-ix),v=smooth(sy-iy);
  const sample=(a,b)=>hash(wrap(a,scale),wrap(b,scale),seed);
  return mix(mix(sample(ix,iy),sample(ix+1,iy),u),mix(sample(ix,iy+1),sample(ix+1,iy+1),u),v);
}
export function fogLayerState(layer,seconds){
  const age=Math.max(0,seconds),index=Math.floor(age/layer.period);
  return {index,blend:smooth(age/layer.period-index),
    offsetX:layer.speed*age/1440,offsetY:.035*layer.speed*age/1440+.012*Math.sin(age/37+layer.seed)};
}
// CSS cubic-bezier(0.22,1,0.36,1) sampled with binary search of the x coordinate.
export function fogEase(progress){
  const t=clamp(progress);if(t===0||t===1)return t;
  let lo=0,hi=1,u=.5;
  for(let i=0;i<12;i++){u=(lo+hi)/2;const x=3*(1-u)**2*u*.22+3*(1-u)*u*u*.36+u**3;if(x<t)lo=u;else hi=u}
  return 1-(1-u)**3;
}
const startValues={focus:0,before:0,after:0,clear:0,cover:0};
export function createFogTween(){
  let from={...startValues},target={...from},start=0,duration=0;
  function sample(ms){
    const t=duration?fogEase((ms-start)/duration):1;
    return Object.fromEntries(Object.keys(startValues).map(k=>[k,mix(from[k],target[k],t)]));
  }
  return {sample,transition(next,ms,msDuration){from=sample(ms);target={...target,...next};start=ms;duration=msDuration},
    settle(){from={...target};duration=0},get target(){return {...target}}};
}

function texture(doc,layer,index){
  const canvas=doc.createElement('canvas');canvas.width=192;canvas.height=108;
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
    const u=x/canvas.width,v=y/canvas.height,seed=layer.seed+index*131;
    const noise=.69*tileNoise(u,v,layer.scale,seed)+.23*tileNoise(u,v,layer.scale*2,seed+7)+.08*tileNoise(u,v,layer.scale*4,seed+13);
    const i=(y*canvas.width+x)*4;
    data.data[i]=185;data.data[i+1]=200;data.data[i+2]=174;data.data[i+3]=Math.round(255*(.025+.29*smooth(noise)));
  }
  ctx.putImageData(data,0,0);return canvas;
}
function paintTiled(ctx,image,w,h,offsetX,offsetY,alpha){
  const dx=wrap(offsetX*w,w),dy=wrap(offsetY*h,h);ctx.globalAlpha=alpha;
  for(let x=dx-w;x<w;x+=w)for(let y=dy-h;y<h;y+=h)ctx.drawImage(image,x,y,w,h);
}
function erase(ctx,x,y,rx,ry,amount){
  if(amount<=.001)return;
  ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.globalCompositeOperation='destination-out';
  const mask=ctx.createRadialGradient(0,0,0,0,0,1);
  mask.addColorStop(0,'rgba(0,0,0,'+amount+')');mask.addColorStop(.52,'rgba(0,0,0,'+amount*.8+')');mask.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=mask;ctx.globalAlpha=1;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
export function createFogRenderer(canvas,field,signal){
  const ctx=canvas.getContext('2d'),tween=createFogTween();
  if(!ctx)throw Error('霧の描画を開始できませんでした。');
  const motion=matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('fog',signal);
  let inView=false,paused=false,pending=0,last=null,elapsed=0,lastPaint=-Infinity,paintCount=0;
  const textures=FOG_LAYERS.map(layer=>({layer,index:-1,first:null,second:null}));
  const motionAllowed=()=>!paused&&!motion.matches;
  const running=()=>!signal.aborted&&inView&&!document.hidden&&motionAllowed();
  function paint(){
    const w=canvas.width,h=canvas.height;if(!w||!h)return;
    const scene=tween.sample(elapsed),seconds=elapsed/1000;
    ctx.clearRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
    for(const state of textures){
      const a=fogLayerState(state.layer,seconds);
      if(state.index!==a.index){
        state.first=state.index+1===a.index&&state.second?state.second:texture(canvas.ownerDocument,state.layer,a.index);
        state.second=texture(canvas.ownerDocument,state.layer,a.index+1);state.index=a.index;
      }
      const alpha=state.layer.alpha*(1-scene.clear*.77);
      paintTiled(ctx,state.first,w,h,a.offsetX,a.offsetY,alpha*(1-a.blend));
      paintTiled(ctx,state.second,w,h,a.offsetX,a.offsetY,alpha*a.blend);
    }
    ctx.globalAlpha=1;
    // Soft, directional clearing; exposed HTML lies above the fog so reading contrast is invariant.
    erase(ctx,w*.5,h*.5,w*.42,h*.39,scene.focus*.78);
    erase(ctx,w*.5,h*(.5-.29*scene.before),w*.38,h*(.19+.19*scene.before),scene.before*.87);
    erase(ctx,w*.5,h*(.5+.29*scene.after),w*.38,h*(.19+.19*scene.after),scene.after*.87);
    if(scene.cover>0){
      ctx.fillStyle='rgba(185,200,174,'+scene.cover*.18+')';ctx.fillRect(0,0,w,h);
    }
    canvas.dataset.fogFrame=String(++paintCount);
    canvas.dataset.fogTime=String(Math.round(elapsed));
  }
  function loop(now){
    pending=0;if(!running()){last=null;return}
    if(last!==null)elapsed+=Math.max(0,Math.min(now-last,100));last=now;
    if(now-lastPaint>=32){paint();lastPaint=now}
    pending=frames.request(loop);
  }
  function sync(){
    if(!running()){if(pending)frames.cancel(pending);pending=0;last=null;if(!motionAllowed())tween.settle();if(inView&&!document.hidden)paint();return}
    if(!pending)pending=frames.request(loop);
  }
  function resize(){
    // A soft material does not need device-pixel resolution.
    const w=field.clientWidth,h=field.clientHeight;if(!w||!h)return;
    canvas.width=Math.min(640,Math.max(1,Math.round(w*.55)));
    canvas.height=Math.min(480,Math.max(1,Math.round(h*.55)));paint();
  }
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(field);
  const intersection=new IntersectionObserver(entries=>{inView=entries.some(e=>e.isIntersecting);sync()});intersection.observe(field);
  document.addEventListener('visibilitychange',sync,{signal});
  motion.addEventListener('change',sync,{signal});
  signal.addEventListener('abort',()=>{resizeObserver.disconnect();intersection.disconnect();frames.cancelAll();last=null},{once:true});
  resize();
  return {
    get motionAllowed(){return motionAllowed()},
    transition(next,duration){tween.transition(next,elapsed,motionAllowed()?duration:0);paint();sync()},
    pause(value){paused=value;sync()},get paused(){return paused}
  };
}
