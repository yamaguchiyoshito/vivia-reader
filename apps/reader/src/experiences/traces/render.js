import {W,H,shape,hash,rng,clamp,mix,noise2,field} from './model.js?v=traces1';
export function createRenderer(document){
// A material is rasterised from a glyph stencil, not from a photograph or reference artwork.
// Smooth inverse warping, porous alpha, capillary edges and pigment variation share a seeded local field.
const STAMP_SCALE=1.45,MAX_STAMP_BYTES=32*1024*1024;
const stamps=new Map();let stampBytes=0;
function grabStamp(m,term){
 const key=term+'|'+m.id+'|'+m.type+'|'+m.erosion;
 if(stamps.has(key)){const v=stamps.get(key);stamps.delete(key);stamps.set(key,v);return v}
 const value=makeStamp(m,term);stamps.set(key,value);stampBytes+=value.bytes;
 while(stampBytes>MAX_STAMP_BYTES&&stamps.size>1){const k=stamps.keys().next().value;stampBytes-=stamps.get(k).bytes;stamps.delete(k)}
 return value;
}
const meter=document.createElement('canvas');meter.width=8;meter.height=8;
const mc=meter.getContext('2d');
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'grapheme'}):null;
function glyphs(text){
 return segmenter?[...segmenter.segment(text)].map(g=>g.segment):Array.from(text)
}
function makeStamp(m,term){
 const P=STAMP_SCALE,fs=m.fs,seed=m.seed^hash(m.type),r=rng(seed^0x45ac9281);
 const chars=glyphs(term);
 const font='800 '+fs+'px "Yu Mincho","Noto Serif CJK JP","Hiragino Mincho ProN",serif';
 mc.font=font;
 const plans=chars.map(ch=>{
  const width=Math.max(fs*.21,mc.measureText(ch).width);
  const sx=.77+r()*.40,sy=.81+r()*.38,tilt=(r()-.5)*.22,shift=(r()-.5)*fs*.19;
  return {ch,width,sx,sy,tilt,shift,advance:width*sx*.94};
 });
 const rawWidth=plans.reduce((n,p)=>n+p.advance,0),pad=fs*.65+9;
 const naturalW=Math.max(18,rawWidth*m.stretch+pad*2),naturalH=Math.max(18,fs*m.squash*1.68+pad*1.8);
 // Bounded sprite surface; long motifs stay within a practical raster budget.
 const pxScale=Math.min(P,800/naturalW,380/naturalH);
 const width=Math.max(4,Math.ceil(naturalW*pxScale)),height=Math.max(4,Math.ceil(naturalH*pxScale));
 const stencil=document.createElement('canvas');stencil.width=width;stencil.height=height;
 const sc=stencil.getContext('2d',{willReadFrequently:true});
 sc.translate(width/2,height/2);sc.scale(pxScale,pxScale);sc.transform(m.stretch,0,m.slant,m.squash,0,0);
 sc.font=font;sc.fillStyle='#000';sc.textBaseline='middle';sc.textAlign='center';
 let pen=-rawWidth/2;
 for(const p of plans){sc.save();sc.translate(pen+p.advance/2,p.shift);sc.rotate(p.tilt);sc.scale(p.sx,p.sy);sc.fillText(p.ch,0,0);sc.restore();pen+=p.advance}
 const src=sc.getImageData(0,0,width,height).data,out=document.createElement('canvas');out.width=width;out.height=height;
 const oc=out.getContext('2d'),img=oc.createImageData(width,height),dst=img.data;
 const sample=(x,y)=>{
  if(x<0||y<0||x>=width-1||y>=height-1)return 0;
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,j=(iy*width+ix)*4+3;
  return mix(mix(src[j],src[j+4],fx),mix(src[j+width*4],src[j+width*4+4],fx),fy)/255;
 };
 const phase=r()*6.283,phase2=r()*6.283,wet=r(),dry=r(),er=m.erosion/6;
 const bend=fs*pxScale*(m.type==='flow'?.19:.115);
 const bleed=.55+wet*1.38, ink=m.pigment;
 const sinX=new Float32Array(width),sinY=new Float32Array(height);
 for(let x=0;x<width;x++)sinX[x]=Math.sin(x/(fs*pxScale*.56+2)+phase);
 for(let y=0;y<height;y++)sinY[y]=Math.sin(y/(fs*pxScale*.42+2)+phase2);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const nx=(x-width/2)/Math.max(1,width/2);
  const warpX=x+bend*.63*sinY[y]+(field(x/12,y/14,seed)-.5)*2.8;
  const warpY=y+bend*.44*sinX[x]+m.bow*fs*pxScale*(nx*nx-.45);
  let mask=sample(warpX,warpY);
  const grain=noise2(x,y,seed^0x3914a8cc);
  const edge=Math.max(sample(warpX-bleed,warpY),sample(warpX+bleed,warpY),sample(warpX,warpY-bleed),sample(warpX,warpY+bleed));
  if(mask<.005&&edge<.005)continue;
  const pool=field(x/10,y/8,seed^0x12743),fiber=field(x/19,y/2.15,seed^0x65432);
  const pore=field(x/3.4,y/3.4,seed^0x76531),fade=field(x/16,y/14,seed^0x45541);
  // Wet edge spread and dry fibrous dropout happen only inside or adjacent to the stencil.
  const spread=Math.max(0,edge-mask)*(.10+wet*.16)*(.35+.65*grain);
  let coverage=mask*(.70+.28*pool)*(.76+.24*grain);
  if(fiber<.30+dry*.14&&grain<.37+dry*.12)coverage*=.16+pool*.58;
  if(pore<.19&&grain<.56)coverage*=.23;
  if(er>0){
   const retained=.78+.22*pool;
   coverage*=mix(1,retained,er);
   if(fade<er*.55&&pore<.64)coverage*=Math.max(.045,1-er*.94);
   if(fiber<er*.48)coverage*=1-er*.76;
  }
  coverage=clamp(coverage+spread*(1-er*.78),0,1);
  const dark=pool*.12+Math.max(0,edge-mask)*.09;
  const shift=(fiber-.5)*14+(grain-.5)*7;
  const j=(y*width+x)*4;
  dst[j]=clamp(ink[0]*(1-dark)+shift+er*16,0,255);
  dst[j+1]=clamp(ink[1]*(1-dark)+shift*.65+er*13,0,255);
  dst[j+2]=clamp(ink[2]*(1-dark)+shift*.42+er*9,0,255);
  dst[j+3]=Math.round(255*coverage);
 }
 oc.putImageData(img,0,0);
 return {canvas:out,worldW:width/pxScale,worldH:height/pxScale,
   hitW:Math.min(width/pxScale,rawWidth*m.stretch+fs*.54),hitH:Math.min(height/pxScale,fs*m.squash*1.47),
   bytes:width*height*4};
}
function background(ctx){
 const img=ctx.createImageData(W,H),d=img.data;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const base=232+field(x/97,y/91,201)*10, cloud=(field(x/20,y/19,133)-.5)*6;
  const tooth=(noise2(x,y,735)-.5)*9, fibers=(field(x/17,y/1.6,92)-.5)*3.3;
  const vignette=-8*Math.pow(Math.hypot((x-W/2)/W,(y-H/2)/H),1.8);
  const v=base+cloud+tooth+fibers+vignette,j=(y*W+x)*4;
  d[j]=clamp(v+4,0,255);d[j+1]=clamp(v+1,0,255);d[j+2]=clamp(v-9,0,255);d[j+3]=255;
 }
 ctx.putImageData(img,0,0);
 const r=rng(99113);
 for(let i=0;i<7200;i++){
  const x=r()*W,y=r()*H;
  ctx.strokeStyle=i%3?'rgba(92,74,49,.035)':'rgba(255,255,255,.32)';
  ctx.lineWidth=.32+r()*.45;ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+r()*4,y+(r()-.5)*2,x+2+r()*8,y+(r()-.5)*1.9);ctx.stroke()
 }
}
const paper=document.createElement('canvas');paper.width=W;paper.height=H;background(paper.getContext('2d'));

function platePath(ctx,p){
 const r=rng(p.seed),a=p.pw/2,b=p.ph/2;
 ctx.beginPath();
 const corners=[[-a,-b],[a,-b],[a,b],[-a,b]];
 for(let edge=0;edge<4;edge++){
  const from=corners[edge],to=corners[(edge+1)%4];
  for(let i=0;i<18;i++){
   const k=i/18,x=mix(from[0],to[0],k),y=mix(from[1],to[1],k),j=(r()-.5)*4;
   const xx=x+(edge%2?j:0),yy=y+(edge%2?0:j);
   if(edge===0&&i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy)
  }
 }
 ctx.closePath();
}
function drawPlate(ctx,p){
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.translate(p.cx,p.cy);ctx.rotate(p.ar);
 platePath(ctx,p);ctx.fillStyle='rgba(92,77,55,.10)';ctx.save();ctx.translate(2.6,3.5);ctx.fill();ctx.restore();
 const g=ctx.createLinearGradient(-p.pw/2,-p.ph/2,p.pw/2,p.ph/2);
 const colors=[['rgba(246,233,208,.72)','rgba(211,211,193,.35)'],['rgba(222,232,218,.62)','rgba(149,185,166,.32)'],['rgba(246,211,186,.56)','rgba(227,206,172,.37)'],['rgba(221,226,237,.67)','rgba(183,195,211,.35)']];
 const co=colors[p.i%colors.length];g.addColorStop(0,co[0]);g.addColorStop(1,co[1]);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='rgba(97,88,67,.22)';ctx.lineWidth=.7;ctx.stroke();ctx.clip();
 const r=rng(p.seed^0x1e4c);ctx.lineWidth=.45;
 for(let i=0;i<1250;i++){const x=(r()-.5)*p.pw,y=(r()-.5)*p.ph;ctx.strokeStyle=i%3?'rgba(110,88,64,.055)':'rgba(255,255,255,.26)';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+1+r()*6,y+(r()-.5)*1.7);ctx.stroke()}
 ctx.restore();
}
const SCENE_SCALE=1.6,scenes=new Map();
async function sceneFor(mode,term,index,dates,visible,signal){
 const key=term+'|'+index,prior=scenes.get(mode);
 if(prior?.key===key)return prior;
 const art=document.createElement('canvas');art.width=Math.ceil(W*SCENE_SCALE);art.height=Math.ceil(H*SCENE_SCALE);
 const ctx=art.getContext('2d');ctx.scale(SCENE_SCALE,SCENE_SCALE);ctx.drawImage(paper,0,0);
 const marks=visible.map(b=>shape(b,mode,term,index,dates)),plates=new Set();
 let slice=performance.now();
 for(const m of marks){
  signal.throwIfAborted();
  if(m.plate&&!plates.has(m.plate.i)){plates.add(m.plate.i);drawPlate(ctx,m.plate)}
  const stamp=grabStamp(m,term);m.width=stamp.hitW;m.height=stamp.hitH;
  ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.rot);
  ctx.globalCompositeOperation='multiply';ctx.globalAlpha=m.alpha;
  ctx.drawImage(stamp.canvas,-stamp.worldW/2,-stamp.worldH/2,stamp.worldW,stamp.worldH);ctx.restore();
  if(performance.now()-slice>12){await new Promise(r=>setTimeout(r,0));signal.throwIfAborted();slice=performance.now()}
 }
 signal.throwIfAborted();
 const next={key,art,marks};scenes.set(mode,next);return next;
}
function transformFor(c){
 const s=Math.min(c.width/W,c.height/H);return {s,ox:(c.width-W*s)/2,oy:(c.height-H*s)/2}
}
function draw(c,scene,state){
 const rect=c.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
 const cw=Math.round(rect.width*dpr),ch=Math.round(rect.height*dpr);if(!cw||!ch)return;
 if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}
 const ctx=c.getContext('2d'),{s,ox,oy}=transformFor(c);
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#efebe0';ctx.fillRect(0,0,c.width,c.height);
 ctx.translate(ox,oy);ctx.scale(s,s);
 ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
 ctx.translate(W/2+state.panX,H/2+state.panY);ctx.scale(state.zoom,state.zoom);ctx.translate(-W/2,-H/2);
 if(scene)ctx.drawImage(scene.art,0,0,W,H);else ctx.drawImage(paper,0,0);
 if(state.selected&&scene){const m=scene.marks.find(m=>m.id===state.selected);if(m){
  ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.rot);
  ctx.strokeStyle='#fff9e9';ctx.lineWidth=3/state.zoom;ctx.strokeRect(-m.width/2-5,-m.height/2-4,m.width+10,m.height+8);
  ctx.strokeStyle='#a24e34';ctx.lineWidth=1.2/state.zoom;ctx.strokeRect(-m.width/2-5,-m.height/2-4,m.width+10,m.height+8);ctx.restore()
 }}
 ctx.restore();c.markData=scene?.marks??[];c._transform={s,ox,oy};
 if(scene&&!scene.marks.length){ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#777b71';ctx.font=(15*dpr)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('この時点の痕跡はありません',c.width/2,c.height/2)}
}
return {sceneFor,draw,clear(){scenes.clear();stamps.clear();stampBytes=0;}};
}
