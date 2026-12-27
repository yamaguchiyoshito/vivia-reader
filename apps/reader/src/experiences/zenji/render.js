// 全字: the surface (one pixel a character) and the bending of its edge. Canvas only.
import {toneAt,poured,pagesMade,POUR,GLOW} from './model.js?v=zenji2';

// The work's own colours: blueprint blue. They are not the Reader's and do not change by day or night.
export const PALETTE={ground:[7,18,38],title:[126,168,208],body:[27,70,126],later:[255,255,255],fresh:[150,190,226]};
const packed=([r,g,b])=>(255<<24|b<<16|g<<8|r)>>>0;
const BASE=[PALETTE.ground,PALETTE.title,PALETTE.body,PALETTE.later];
export const groundCSS='rgb('+PALETTE.ground+')';
function mixed(tone,glow){
  const a=BASE[tone],b=PALETTE.fresh,k=glow*.55;
  return packed([Math.round(a[0]+(b[0]-a[0])*k),Math.round(a[1]+(b[1]-a[1])*k),Math.round(a[2]+(b[2]-a[2])*k)]);
}

export function createSurface(doc,model,grid){
  const canvas=doc.createElement('canvas');canvas.width=grid.cols;canvas.height=grid.rows;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(grid.cols,grid.rows),px=new Uint32Array(image.data.buffer);
  const flat=BASE.map(packed),out=new Int32Array(model.pages.length),limit=grid.cols*grid.rows;
  let made=0,full=0,written=0,front=0,runs=[],low=limit,high=-1;
  const touch=(from,to)=>{if(from<low)low=from;if(to>high)high=to};
  function paint(i,from,to,glow){
    const page=model.pages[i],at=model.start[i];
    if(glow<=0){for(let k=from;k<to&&at+k<limit;k++)px[at+k]=flat[toneAt(page,k)]}
    else{const tones=[0,mixed(1,glow),mixed(2,glow),mixed(3,glow)];for(let k=from;k<to&&at+k<limit;k++)px[at+k]=tones[toneAt(page,k)]}
    touch(at+from,at+to);
  }
  function flush(){
    if(high<0)return;
    const top=Math.floor(low/grid.cols),bottom=Math.min(grid.rows,Math.floor(Math.min(high,limit-1)/grid.cols)+1);
    ctx.putImageData(image,0,0,0,top,grid.cols,bottom-top);low=limit;high=-1;
  }
  // Everything written by `time`, laid at once and at rest.
  function jump(time,speed){
    px.fill(flat[0]);out.fill(0);runs=[];made=pagesMade(model,time);full=0;written=0;front=0;
    for(let i=0;i<made;i++){
      const n=poured(model.pages[i],time,speed);out[i]=n;paint(i,0,n,0);written+=n;
      if(n===model.pages[i].chars&&full===i)full=i+1;
      if(n)front=Math.max(front,model.start[i]+n);
    }
    low=0;high=limit;flush();
    return {written,front,struck:[]};
  }
  // On from the last call: the characters that came out since, lit, and the lit ones fading.
  // `clock` is seconds of the screen. Returns the pages made since as `struck`.
  function advance(time,speed,clock){
    const before=made;made=pagesMade(model,time);
    for(let i=full;i<made;i++){
      const n=poured(model.pages[i],time,speed);
      if(n>out[i]){paint(i,out[i],n,1);runs.push({i,from:out[i],to:n,t:clock});written+=n-out[i];out[i]=n;front=Math.max(front,model.start[i]+n)}
      if(n===model.pages[i].chars&&full===i)full=i+1;
    }
    let keep=0;
    for(const run of runs){
      const glow=1-(clock-run.t)/GLOW;
      if(glow<=0)paint(run.i,run.from,run.to,0);else{if(clock>run.t)paint(run.i,run.from,run.to,glow*glow);runs[keep++]=run}
    }
    runs.length=keep;flush();
    const struck=[];for(let i=before;i<made;i++)struck.push(i);
    return {written,front,struck};
  }
  return {canvas,grid,jump,advance,get lit(){return runs.length},get written(){return written},get front(){return front}};
}

// The band above the edge is redrawn in upright slices, each stretched by the height of the sea
// at its place: the edge moves the whole height, the middle of the band a part of an earlier
// height, the top not at all. So what is deeper follows later and less.
export const BAND=150,SLICE=4,REACH=14,LAG=.3;
export function drawSurface(ctx,surface,{width,height,ratio,sea=null,late=null,reach=REACH}){
  const {grid,canvas}=surface,scale=width/grid.cols;
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=groundCSS;ctx.fillRect(0,0,width,height);
  ctx.imageSmoothingEnabled=scale<1;ctx.imageSmoothingQuality='high';
  ctx.drawImage(canvas,0,0,grid.cols,grid.rows,0,0,width,grid.rows*scale);
  if(!sea)return;
  // The band is cut on whole rows and columns of the surface, so that it meets the rest without a seam.
  const rowsOut=Math.min(grid.rows,Math.floor(Math.max(0,surface.front-1)/grid.cols)+1),half=Math.min(Math.round(BAND/2/scale),rowsOut>>1);
  if(half*scale<reach+4)return;
  const top=(rowsOut-half*2)*scale,mid=(rowsOut-half)*scale,part=half*scale,points=sea.points,h=sea.h,back=late??h,step=Math.max(1,Math.round(SLICE/scale));
  // Only where the edge may draw back is cleared; the rest of the band is drawn over what is there.
  ctx.fillRect(0,rowsOut*scale-reach-1,width,reach*2+2);
  for(let sx=0;sx<grid.cols;sx+=step){
    const sw=Math.min(step,grid.cols-sx),x=sx*scale,w=sw*scale,p=Math.min(points-1,(x+w/2)/width*points),i=Math.floor(p),f=p-i,j=Math.min(points-1,i+1);
    const d=reach*Math.tanh(h[i]+(h[j]-h[i])*f),e=reach*.36*Math.tanh(back[i]+(back[j]-back[i])*f);
    ctx.drawImage(canvas,sx,rowsOut-half*2,sw,half,x,top,w+.5,part+e);
    ctx.drawImage(canvas,sx,rowsOut-half,sw,half,x,mid+e,w+.5,part+d-e);
  }
}

// Where the days fall along the band under the surface, and how far the writing has come.
export function drawBand(ctx,model,part,width,height,ratio,dark){
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);
  const ink=dark?'232,238,232':'38,61,48',span=Math.max(1,model.last-model.first),bins=Math.max(8,Math.floor(width/3)),count=new Float64Array(bins);
  model.pages.forEach(page=>{count[Math.min(bins-1,Math.floor((page.created-model.first)/span*bins))]+=page.chars});
  let most=1;for(const n of count)most=Math.max(most,n);
  for(let b=0;b<bins;b++){
    if(!count[b])continue;
    const x=b/bins*width,on=(b+.5)/bins<=part;
    ctx.fillStyle='rgba('+ink+','+((on?.3:.1)+(on?.55:.2)*Math.sqrt(count[b]/most)).toFixed(3)+')';
    ctx.fillRect(x,2,Math.max(1,width/bins-.6),height-4);
  }
}
