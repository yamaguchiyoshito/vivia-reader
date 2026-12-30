// 角: the alley itself. The frames, the sentence set on the lit wall, the reader's walk and the
// turn into another alley. It draws into the elements ./index.js made, and shows and fills the
// link over the sentence, the icon for the next alley, the spoken line and the note itself.
import {frameScheduler} from '../../runtime/animation/frames.js';
import {sourceURL} from '../../data/articles.js';
import {CORNER_SPEC as S,voices,setting,rng,nextMeeting,clamp,frameAt,cover,wallTransform,wallShown} from './model.js';

// Marks that lie down or move to the corner of their cell in a vertical column.
const TURNED=new Set([...'ー〜～…‥（）()「」『』［］[]—-']),CORNERED=new Set([...'。、．，']);
const INK='rgb(52,44,30)',PPM=240;

export function cornerScene({host,root,stage,canvas,link,said,note,next,skip},data,{signal,lifecycle,random=Math.random,base=document.baseURI}={}){
  const frames=frameScheduler.client('corner',signal,()=>lifecycle?.active!==false);
  const list=voices(data?.shelf??data??[]),met=new Set(),draw=rng(Math.floor(random()*2**32));
  const g=canvas.getContext('2d');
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
  on(skip,'click',()=>{push=0;if(target>=1&&progress>=.999)return;target=1;if(reduce.matches){progress=1;paint()}else if(!raf){last=null;raf=frames.request(tick)}});
  on(next,'click',turn);
  on(reduce,'change',()=>{if(reduce.matches){progress=target=1;shownKey='';paint()}});
  const observer=new ResizeObserver(resize);observer.observe(stage);
  signal?.addEventListener('abort',()=>{observer.disconnect();if(raf)frames.cancel(raf)},{once:true});
  load().catch(error=>{if(!signal?.aborted)fail(error)});
}
