// 冬梢: the wood, the gaze, and what is chosen. index.js draws the page around the picture.
// What follows the picture frame by frame (where the word's tag and the page's tag stand, and
// whether they are seen) is written straight into the elements; what the page says is told to React.
import {sourceURL} from '../../data/articles.js';
import {decodeShape,pathFromRoot,camera,project,wordTips,nearest,ringLimbs,emptiness,VIEW,TIMING,RECEDE,ease} from './model.js';

// One family: the vivia greens with paper and ink. No colour stands for a material.
const INK=[24,38,32];
export const PAPER='#EEF0E6';
const tone=(mix,t)=>'rgb('+INK.map((v,i)=>Math.round(v+(mix[i]-v)*Math.min(.97,t))).join(',')+')';
const EAT=.55; // the bright sky eats about half a pixel off every dark edge
const fogAt=(d,view)=>1-Math.exp(-d/view.fog);

// A curve through the nodes of one axis; a side branch leaves its parent straight.
function controls(C,sx,sy,a,p,i,b){
  const ax=a>=0?sx[a]:2*sx[p]-sx[i],ay=a>=0?sy[a]:2*sy[p]-sy[i],bx=b>=0?sx[b]:2*sx[i]-sx[p],by=b>=0?sy[b]:2*sy[i]-sy[p];
  C[0]=sx[p]+(sx[i]-ax)/6;C[1]=sy[p]+(sy[i]-ay)/6;C[2]=sx[i]-(bx-sx[p])/6;C[3]=sy[i]-(by-sy[p])/6;
}
// A limb or trunk is one curved face, not a line with a width.
function face(g,C,sx,sy,p,i,rp,ri,chain){
  let x0=sx[p],y0=sy[p],r0=rp;
  for(let k=1;k<=4;k++){
    const u=k/4,v=1-u,x1=v*v*v*sx[p]+3*v*v*u*C[0]+3*v*u*u*C[2]+u*u*u*sx[i],y1=v*v*v*sy[p]+3*v*v*u*C[1]+3*v*u*u*C[3]+u*u*u*sy[i],r1=chain?rp+(ri-rp)*u:ri+(rp-ri)*v*v*v;
    let ux=x1-x0,uy=y1-y0;const m=Math.hypot(ux,uy)||1;ux/=m;uy/=m;
    g.beginPath();g.moveTo(x0-uy*r0,y0+ux*r0);g.lineTo(x1-uy*r1,y1+ux*r1);g.lineTo(x1+uy*r1,y1-ux*r1);g.lineTo(x0+uy*r0,y0-ux*r0);g.fill();
    g.beginPath();g.arc(x1,y1,r1,0,7);g.fill();x0=x1;y0=y1;r0=r1}
}
// All the wood of one view, far to near. recede(tree): how far that tree draws back toward the sky.
export function paintWood(g,shape,proj,W,H,view,recede=null){
  const {sx,sy,sz,f}=proj,{n,p,r,t,main}=shape,slabs=56,lines=new Map(),haze=new Map(),thick=[],C=new Float32Array(4);
  let zmin=1e9,zmax=0;const t0=new Float32Array(shape.trees).fill(1e9),t1=new Float32Array(shape.trees);
  for(let i=0;i<n;i++)if(sz[i]>.5){zmin=Math.min(zmin,sz[i]);zmax=Math.max(zmax,sz[i]);const k=t[i];if(shape.y[i]>shape.bases[k]*.7){t0[k]=Math.min(t0[k],sz[i]);t1[k]=Math.max(t1[k],sz[i])}}
  const lz0=Math.log(zmin),lz1=Math.log(zmax+1),deep=i=>Math.max(0,Math.min(1,(sz[i]-t0[t[i]])/(t1[t[i]]-t0[t[i]]+1e-6)))*view.deep;
  for(let i=0;i<n;i++){
    const q=p[i];if(q<0||sz[i]<.5||sz[q]<.5)continue;
    if((sx[i]<-60&&sx[q]<-60)||(sx[i]>W+60&&sx[q]>W+60)||(sy[i]<-60&&sy[q]<-60)||(sy[i]>H+60&&sy[q]>H+60))continue;
    const d=sz[i],w0=2*r[i]*f/d,fog=fogAt(d,view);
    if(w0>3.2){thick.push(i);continue}
    // thin wood dissolves toward the sky: by distance, by thinness, and by depth inside its own crown
    const w=Math.max(.4,w0-EAT),thin=Math.pow(Math.max(0,1-w0/3.2),1.3)*.8;let s=fog+thin*(1-fog);s+=deep(i)*(1-s);if(recede)s+=recede(t[i])*(1-s);
    const far=w0<1.15&&fog>.3,slab=far?0:Math.floor((Math.log(d)-lz0)/(lz1-lz0)*slabs),key=slab*100000+Math.round(Math.log2(w)*6+40)*100+Math.round(s*24),into=far?haze:lines;
    let b=into.get(key);if(!b)into.set(key,b={slab,w,s,nodes:[]});b.nodes.push(i)}
  const stroke=(b,width,alpha)=>{
    g.strokeStyle=tone(view.mix,b.s);g.globalAlpha=alpha;g.lineWidth=width;g.beginPath();
    for(const i of b.nodes){const q=p[i],chain=main[q]===i;controls(C,sx,sy,chain?p[q]:-1,q,i,main[i]);g.moveTo(sx[q],sy[q]);g.bezierCurveTo(C[0],C[1],C[2],C[3],sx[i],sy[i])}
    g.stroke()};
  g.lineCap='round';g.lineJoin='round';
  // the outermost twigs of far trees are a tone before they are lines
  for(const b of haze.values()){stroke(b,Math.max(b.w,.9)*2.4,.26);stroke(b,Math.max(b.w,.9),.5)}
  for(const b of [...lines.values()].sort((a,b)=>b.slab-a.slab))stroke(b,b.w,1);
  g.globalAlpha=1;
  thick.sort((a,b)=>sz[b]-sz[a]);
  for(const i of thick){
    const q=p[i],chain=main[q]===i;let fog=fogAt(sz[i],view);fog+=deep(i)*.6*(1-fog);if(recede)fog+=recede(t[i])*(1-fog);
    const ri=Math.max(.3,r[i]*f/sz[i]-EAT*.5),rq=r[q]*f/sz[q]-EAT*.5,rp=chain?Math.max(ri,rq):Math.max(ri,Math.min(rq,ri*1.5));
    controls(C,sx,sy,chain?p[q]:-1,q,i,main[i]);g.fillStyle=tone(view.mix,fog);face(g,C,sx,sy,q,i,rp,ri,chain)}
}
// One limb, from the root as far as `upto` (0..1) of the way to its tip. It keeps the width and
// the ink it always had; `hint` only deepens the thin end a little, for a limb a page stands on.
export function paintLimb(g,shape,proj,view,path,upto=1,hint=false){
  const {sx,sy,sz,f}=proj,{r}=shape,C=new Float32Array(4),last=Math.round((path.length-1)*upto);
  g.lineCap='round';g.lineJoin='round';
  for(let k=1;k<=last;k++){
    const q=path[k-1],i=path[k];if(sz[i]<.5||sz[q]<.5)continue;
    const w0=2*r[i]*f/sz[i],fog=fogAt(sz[i],view);controls(C,sx,sy,k>1?path[k-2]:-1,q,i,k+1<path.length?path[k+1]:-1);
    if(w0>3.2){if(hint)continue;const ri=Math.max(.3,r[i]*f/sz[i]-EAT*.5),rp=Math.max(ri,r[q]*f/sz[q]-EAT*.5);g.fillStyle=tone(view.mix,fog);face(g,C,sx,sy,q,i,rp,ri,true);continue}
    const thin=Math.pow(Math.max(0,1-w0/3.2),1.3)*.8,w=Math.max(.4,w0-EAT);
    g.strokeStyle=tone(view.mix,hint?(fog+thin*(1-fog))*.4:fog+thin*.25*(1-fog));g.lineWidth=hint?Math.max(w*1.2,.8):w;
    g.beginPath();g.moveTo(sx[q],sy[q]);g.bezierCurveTo(C[0],C[1],C[2],C[3],sx[i],sy[i]);g.stroke()}
}
function groundAndSky(g,W,H,view){
  if(view==='sky'){
    const s=g.createRadialGradient(W*.88,H*1.05,0,W*.88,H*1.05,Math.hypot(W,H)*1.05);
    s.addColorStop(0,'#F6F1E3');s.addColorStop(.35,'#F3F3EA');s.addColorStop(.7,'#E6EBE0');s.addColorStop(1,'#D3DDD2');g.fillStyle=s;g.fillRect(0,0,W,H);
    const c=g.createRadialGradient(W/2,H/2,0,W/2,H/2,Math.min(W,H)*.47);c.addColorStop(0,'rgba(250,249,242,.75)');c.addColorStop(1,'rgba(250,249,242,0)');g.fillStyle=c;g.fillRect(0,0,W,H);
  }else{
    const s=g.createLinearGradient(0,0,0,H);s.addColorStop(0,'#D3DDD2');s.addColorStop(.5,'#E6EBE0');s.addColorStop(.85,'#F4F2E7');s.addColorStop(1,'#F6F1E3');g.fillStyle=s;g.fillRect(0,0,W,H)}
}
function mist(g,W,H,from){
  const m=g.createLinearGradient(0,H*from,0,H);m.addColorStop(0,'rgba(243,241,229,0)');m.addColorStop(1,'rgba(243,241,229,.97)');g.fillStyle=m;g.fillRect(0,H*from-2,W,H*(1-from)+2);
}

export const count=entry=>entry.pages.length+'ページが指しています';

// words: unwrittenWords(railway). shapes: data/branch-shapes.json.
export function branchesScene({host,wrap,stage,canvas,wordList,word,tag,leaf,down},{words,shapes},{signal,doc,show}){
  const view=doc.defaultView;
  const grove=decodeShape(shapes.grove),sky=decodeShape(shapes.sky);
  const reduced=()=>view.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
  const layer=()=>doc.createElement('canvas');
  // What is on the stage. chosen: index into words; limb: index into the chosen word's pages.
  let W=0,H=0,ratio=1,narrow=false,mode='grove',chosen=-1,limb=-1,chosenAt=0,limbAt=0,turnAt=0,turnFrom='grove',frame=0;
  let G=null,S=null; // per view: the projection, the kept pictures, the tips or limbs that can be touched
  const now=()=>view.performance.now();
  function picture(shape,proj,name,recede){
    const c=layer();c.width=Math.round(W*ratio);c.height=Math.round(H*ratio);const g=c.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);
    paintWood(g,shape,proj,W,H,VIEW[name],recede);return c;
  }
  function layout(){
    const box=stage.getBoundingClientRect();if(!box.width)return false;
    narrow=wrap.getBoundingClientRect().width<620;wrap.classList.toggle('narrow',narrow);
    stage.style.setProperty('--aspect',narrow?'390/640':'1440/900');
    const width=stage.getBoundingClientRect().width,height=width*(narrow?640/390:900/1440);
    if(Math.abs(width-W)<.5&&G)return true;
    W=width;H=height;ratio=Math.min(2,view.devicePixelRatio||1);canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);
    const proj=project(grove,camera('grove',W,H),W,H),tips=wordTips(grove,proj,W,H,words.length);
    G={proj,tips,paths:new Map(),base:picture(grove,proj,'grove',null),back:new Map()};S=null;
    return true;
  }
  function skyView(){
    if(S)return S;const proj=project(sky,camera('sky',W,H),W,H);
    // On a narrow stage some of the ring's limbs end outside it: a page is put on one that is seen, while there are enough.
    const seen=sky.tips.map((tip,slot)=>slot).filter(slot=>{const tip=sky.tips[slot];return proj.sx[tip]>24&&proj.sx[tip]<W-24&&proj.sy[tip]>24&&proj.sy[tip]<H-24});
    const paths=sky.tips.map(tip=>pathFromRoot(sky,tip));
    // how much of each limb the stage holds: a word one or two pages point at gets the limbs that are seen best
    const held=paths.map(path=>{let sum=0;for(const i of path)if(proj.sx[i]>0&&proj.sx[i]<W&&proj.sy[i]>0&&proj.sy[i]<H)sum+=Math.min(6,2*sky.r[i]*proj.f/proj.sz[i]);return sum});
    return S={proj,seen,best:[...seen].sort((a,b)=>held[b]-held[a]),pictures:new Map(),paths};
  }
  const grovePath=k=>{let path=G.paths.get(k);if(!path)G.paths.set(k,path=pathFromRoot(grove,G.tips[k]));return path};
  // The rest of the wood draws back: the chosen tree most, the others a little, so the mist seems to come between.
  function groveBack(k){
    const tree=grove.t[G.tips[k]];let c=G.back.get(tree);
    if(!c)G.back.set(tree,c=picture(grove,G.proj,'grove',t=>t===tree?RECEDE:RECEDE*.45));return c;
  }
  const skyLimbs=()=>{if(chosen<0)return [];const pages=words[chosen].pages.length;
    return pages<=2&&S.best.length>=pages?S.best.slice(0,pages):pages<=S.seen.length?ringLimbs(pages,S.seen.length).map(k=>S.seen[k]):ringLimbs(pages,S.paths.length)};
  // The sky of a word: the trees its pages stand on are there; the others are a mist that thins
  // as fewer pages point at it. back: the same sky with everything drawn back, for a chosen limb.
  function skyPicture(back){
    const limbs=skyLimbs(),key=limbs.join()+(back?'b':'');let c=S.pictures.get(key);
    if(!c){const stand=new Set(limbs.map(slot=>sky.t[sky.tips[slot]])),away=emptiness(limbs.length,S.paths.length);
      S.pictures.set(key,c=picture(sky,S.proj,'sky',t=>{const base=stand.has(t)?0:away;return back?1-(1-base)*(1-RECEDE*.8):base}))}
    return c;
  }

  // sink: how far the trees have dropped out of sight; the sky behind them stays where it is
  function drawGrove(g,at,sink=0){
    groundAndSky(g,W,H,'grove');g.save();g.translate(0,sink);
    if(chosen>=0&&chosen<G.tips.length){
      const dt=reduced()?1e9:at-chosenAt,a=ease(dt/TIMING.recede);
      g.globalAlpha=1-a;g.drawImage(G.base,0,0,W,H);g.globalAlpha=a;g.drawImage(groveBack(chosen),0,0,W,H);g.globalAlpha=1;
      paintLimb(g,grove,G.proj,VIEW.grove,grovePath(chosen),ease(dt/TIMING.reveal));
    }else g.drawImage(G.base,0,0,W,H);
    mist(g,W,H,narrow?.78:.86);g.restore();
  }
  function drawSky(g,at){
    const view2=skyView();groundAndSky(g,W,H,'sky');
    const limbs=skyLimbs(),dt=limb<0?0:reduced()?1e9:at-limbAt,a=limb<0?0:ease(dt/TIMING.recede);
    if(a>0){g.globalAlpha=1-a;g.drawImage(skyPicture(false),0,0,W,H);g.globalAlpha=a;g.drawImage(skyPicture(true),0,0,W,H);g.globalAlpha=1}
    else g.drawImage(skyPicture(false),0,0,W,H);
    // the limbs the pages stand on: the same wood as the rest, a little deeper toward the tip
    limbs.forEach((slot,k)=>{if(k!==limb)paintLimb(g,sky,view2.proj,VIEW.sky,view2.paths[slot],1,true)});
    if(limb>=0)paintLimb(g,sky,view2.proj,VIEW.sky,view2.paths[limbs[limb]],ease(dt/TIMING.reveal));
  }
  function place(node,x,y){
    node.hidden=false;const w=node.offsetWidth||180,h=node.offsetHeight||44;
    node.style.left=Math.max(8,Math.min(W-w-8,x+14))+'px';node.style.top=Math.max(8,Math.min(H-h-8,y-h-6))+'px';
  }
  function paint(){
    frame=0;if(!G)return;
    const g=canvas.getContext('2d'),at=now();g.setTransform(ratio,0,0,ratio,0,0);g.globalAlpha=1;
    const span=reduced()?TIMING.reduced:TIMING.lookUp,turning=turnAt&&at-turnAt<span,u=turning?ease((at-turnAt)/span):1;
    if(turning){
      // one move of the gaze: the grove sinks out of sight as the head tilts back, and the sky closes in overhead
      const up=turnFrom==='grove'?u:1-u,slide=reduced()?0:1;g.fillStyle=PAPER;g.fillRect(0,0,W,H);
      g.save();g.globalAlpha=1-up;drawGrove(g,at,up*H*.9*slide);g.restore();
      g.save();g.globalAlpha=up;g.translate(W/2,H/2);g.scale(1+.12*(1-up)*slide,1+.12*(1-up)*slide);g.translate(-W/2,-H/2);drawSky(g,at);g.restore();
    }else if(mode==='sky')drawSky(g,at);else drawGrove(g,at);
    // words are set in the page, not in the picture
    const settled=!turning,entry=chosen>=0?words[chosen]:null;
    tag.hidden=true;leaf.hidden=true;word.hidden=!(settled&&mode==='sky'&&entry);
    let moving=turning;
    if(settled&&mode==='grove'&&entry&&chosen<G.tips.length){
      const dt=reduced()?1e9:at-chosenAt,tip=G.tips[chosen];place(tag,G.proj.sx[tip],G.proj.sy[tip]);
      tag.style.opacity=String(ease((dt-TIMING.reveal)/TIMING.tag));if(dt<TIMING.reveal+TIMING.tag)moving=true;
    }
    if(settled&&mode==='sky'&&limb>=0){
      const dt=reduced()?1e9:at-limbAt,path=S.paths[skyLimbs()[limb]],tip=path[path.length-1];place(leaf,S.proj.sx[tip],S.proj.sy[tip]);
      leaf.style.opacity=String(ease((dt-TIMING.reveal)/TIMING.tag));if(dt<TIMING.reveal+TIMING.tag)moving=true;
    }
    if(moving)frame=view.requestAnimationFrame(paint);
  }
  const schedule=()=>{if(!frame)frame=view.requestAnimationFrame(paint)};
  // What the page says, told to React. Each part is told only when it changes, so a part that is
  // out of sight keeps what it last held, as it always did.
  let told=0;
  function tell(){
    const entry=chosen>=0?words[chosen]:null,next={sky:mode==='sky',chosen};
    if(mode==='sky'&&entry){
      next.say=entry.pages.length===1?'1ページの枝先が、この空に届いています':entry.pages.length+'ページの枝先が、この空を囲んでいます';
      next.word=entry.word;
      next.note=limb>=0?'':'木が立っている数は、この言葉を指しているページの数です。枝を選ぶと、題名を表示します。';
      next.pages={n:++told,titles:entry.pages.map(page=>page.title),limb};
      if(limb>=0){const page=entry.pages[limb];next.leaf={title:page.title,href:sourceURL(page.title)}}
    }else{
      next.say=!words.length?'まだ書かれていない言葉はありません':narrow?'まだ書かれていない言葉 '+words.length:words.length+'の言葉が、枝先でまだ書かれていません';
      next.note=!words.length?'':entry?'':'枝先を選ぶと、その言葉を指すページの数を表示します。高い枝先ほど、多くのページが指している言葉です。木の姿は景色で、記事を表していません。';
      if(entry)next.tag={word:entry.word,count:count(entry)};
    }
    show(next);
  }
  // quick: while a finger moves over the tips, each limb and its word are there at once
  function choose(k,quick=false){if(k===chosen)return;chosen=k;chosenAt=now()-(quick?TIMING.reveal+TIMING.tag:0);limb=-1;tell();schedule()}
  function chooseLimb(k){if(k===limb)return;limb=k;limbAt=now();tell();schedule()}
  function turn(to){
    if(mode===to||(to==='sky'&&chosen<0))return;
    skyView();turnFrom=mode;mode=to;turnAt=now();limb=-1;tell();schedule();
    view.setTimeout(()=>{if(!signal?.aborted)(to==='sky'?down:tag).focus({preventScroll:true})},(reduced()?TIMING.reduced:TIMING.lookUp)+60);
  }
  // The stage itself is the control: a touch reaches the nearest tip or limb, well beyond its width.
  // A finger can stay down and move: the nearest tip follows it, and the one under it when it lifts is chosen.
  let press=null;
  const point=event=>{const box=stage.getBoundingClientRect();return [event.clientX-box.left,event.clientY-box.top]};
  stage.addEventListener('pointerdown',event=>{
    press=null;if(!event.isPrimary||mode!=='grove'||!G||event.target.closest('.branches-tag,button'))return;
    const [x,y]=point(event),k=nearest(G.tips,G.proj,x,y,narrow?36:48);press={changed:k>=0&&k!==chosen};if(press.changed)choose(k);
  },{signal});
  stage.addEventListener('pointermove',event=>{
    if(!press||!event.isPrimary||mode!=='grove'||!(event.buttons&1||event.pointerType==='touch'))return;
    const [x,y]=point(event),k=nearest(G.tips,G.proj,x,y,narrow?60:72);if(k>=0&&k!==chosen){press.changed=true;choose(k,true)}
  },{signal});
  stage.addEventListener('pointercancel',()=>{press=null},{signal});
  stage.addEventListener('click',event=>{
    const chose=press?.changed===true;press=null;
    if(event.target.closest('.branches-tag'))return;
    const listed=event.target.closest('button');
    if(listed?.dataset.word!==undefined){const k=Number(listed.dataset.word);if(k===chosen)turn('sky');else choose(k);return}
    if(listed?.dataset.limb!==undefined){chooseLimb(Number(listed.dataset.limb));return}
    if(!G||chose||(turnAt&&now()-turnAt<TIMING.lookUp))return;
    const box=stage.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top;
    if(mode==='grove'){const k=nearest(G.tips,G.proj,x,y,narrow?36:48);if(k>=0&&k===chosen)turn('sky');else choose(k)}
    else{
      let best=-1,bd=narrow?30:36;
      skyLimbs().forEach((slot,k)=>{for(const i of S.paths[slot]){const d=Math.hypot(S.proj.sx[i]-x,S.proj.sy[i]-y);if(d<bd){bd=d;best=k}}});
      chooseLimb(best);
    }
  },{signal});
  // focusing a word in the list shows where it is, for those who move by keyboard
  wordList.addEventListener('focusin',event=>{const button=event.target.closest('button');if(button&&mode==='grove')choose(Number(button.dataset.word))},{signal});
  tag.addEventListener('click',()=>turn('sky'),{signal});
  down.addEventListener('click',()=>turn('grove'),{signal});
  host.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(mode==='sky'){if(limb>=0)chooseLimb(-1);else turn('grove')}else if(chosen>=0)choose(-1);else return;
    event.preventDefault();
  },{signal});
  const observer=new view.ResizeObserver(()=>{if(layout()){tell();schedule()}});observer.observe(wrap);
  signal?.addEventListener('abort',()=>{observer.disconnect();if(frame)view.cancelAnimationFrame(frame)},{once:true});
  if(layout()){tell();paint()}
}
