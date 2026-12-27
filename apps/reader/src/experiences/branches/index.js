// 冬の枝: the words that pages link to but nobody has written yet, as the tips of bare
// winter branches. Choosing a tip lets the rest of the wood draw back toward the mist, so that
// one limb stays from the root to the tip; looking up from under it shows the open sky the
// word would fill: a tree stands there for each page that points at it, so a word reached for
// once has a wide sky and one limb, and a word reached for often is closed in.
// The trees are scenery and stand for nothing; no dot, ring or drawn line marks a word.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {decodeShape,pathFromRoot,camera,project,wordTips,nearest,ringLimbs,emptiness,pointingPages,VIEW,TIMING,RECEDE,ease} from './model.js?v=branches1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

// One family: the vivia greens with paper and ink. No colour stands for a material.
const INK=[24,38,32],PAPER='#EEF0E6';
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

const css=`
:host{display:block}
.branches{box-sizing:border-box;width:100%;max-width:1440px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui)}
.branches *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.branches-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.branches-head h2,.branches-list{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.branches-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.branches .branches-down{margin-left:auto;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--vv-subtle);cursor:pointer}
.branches .branches-down[hidden]{display:grid;visibility:hidden}
.branches .branches-down:hover{background:var(--vv-field)}
.branches-down svg,.branches-tag svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.branches-stage{position:relative;width:100%;aspect-ratio:var(--aspect,1440/900);border-radius:6px;overflow:hidden;background:${PAPER};cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.branches-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.branches-tag{position:absolute;display:flex;align-items:center;gap:10px;min-height:44px;max-width:min(300px,calc(100% - 16px));padding:6px 8px 6px 12px;border:0;border-radius:8px;background:rgba(240,241,232,.92);color:#46614C;font:12px/1.6 var(--vv-sans,system-ui);font-variant-numeric:tabular-nums;text-align:left;text-decoration:none;cursor:pointer;transition:opacity .3s}
.branches-tag b{display:block;font:600 14px/1.5 var(--vv-serif,serif);color:#263D30;overflow-wrap:anywhere}
.branches-tag svg{flex:none;color:#46614C}
.branches-word{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;max-width:min(260px,62%);text-align:center;font:12px/1.7 var(--vv-sans,system-ui);color:#46614C;pointer-events:none;transition:opacity .3s}
.branches-word b{display:block;font:600 19px/1.5 var(--vv-serif,serif);letter-spacing:.04em;color:#263D30;overflow-wrap:anywhere}
.branches.narrow .branches-word b{font-size:16px}
.branches-tag[hidden],.branches-word[hidden]{display:none}
.branches-note{margin:10px 0 0;min-height:1.6em;font-size:12px;color:var(--vv-subtle)}
.branches-tag:focus-visible,.branches .branches-down:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
@media(prefers-reduced-motion:reduce){.branches-tag,.branches-word{transition:none}}
@media(forced-colors:active){.branches-tag{border:1px solid ButtonText}.branches-tag:focus-visible{outline-color:Highlight}}
`;
const UP='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16V4M5 9l5-5 5 5"/></svg>',DOWN='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M5 11l5 5 5-5"/></svg>';

// words: unwrittenWords(railway). shapes: data/branch-shapes.json.
export function mountBranches(panel,{words,shapes},{signal}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-branches';host.setAttribute('aria-label','冬梢');
  const root=host.attachShadow({mode:'open'});panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const wrap=el('section','branches'),head=el('header','branches-head'),say=el('p'),down=el('button','branches-down'),stage=el('div','branches-stage'),canvas=el('canvas');
  const tag=el('button','branches-tag'),word=el('p','branches-word'),leaf=el('a','branches-tag'),note=el('p','branches-note'),wordList=el('ul','branches-list'),pageList=el('ul','branches-list');
  down.type='button';down.innerHTML=DOWN;down.setAttribute('aria-label','木立へ戻る');down.title='木立へ戻る';down.hidden=true;
  tag.type='button';tag.hidden=true;leaf.hidden=true;leaf.target='_blank';leaf.rel='noopener';word.hidden=true;
  canvas.setAttribute('aria-hidden','true');note.setAttribute('aria-live','polite');wordList.setAttribute('aria-label','まだ書かれていない言葉');pageList.setAttribute('aria-label','この言葉を指しているページ');pageList.hidden=true;
  head.append(el('h2','','冬梢'),say,down);stage.append(canvas,wordList,pageList,word,tag,leaf);wrap.append(head,stage,note);root.replaceChildren(el('style','',css),wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,label:'冬梢',doc});

  const grove=decodeShape(shapes.grove),sky=decodeShape(shapes.sky),pages=pointingPages(words);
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
  const count=entry=>entry.pages.length+'ページが指しています';
  function tell(){
    const entry=chosen>=0?words[chosen]:null;
    if(mode==='sky'&&entry){
      say.textContent=entry.pages.length===1?'1ページの枝先が、この空に届いています':entry.pages.length+'ページの枝先が、この空を囲んでいます';
      word.replaceChildren(el('b','',entry.word),'まだ書かれていません');
      note.textContent=limb>=0?'':'木が立っている数は、この言葉を指しているページの数です。枝を選ぶと、題名を表示します。';
      pageList.replaceChildren(...entry.pages.map((page,k)=>{const item=el('li'),button=el('button','',page.title);button.type='button';button.dataset.limb=String(k);button.setAttribute('aria-pressed',String(k===limb));item.append(button);return item}));
      if(limb>=0){const page=entry.pages[limb];leaf.href=sourceURL(page.title);leaf.replaceChildren(el('b','',page.title));leaf.setAttribute('aria-label',page.title+'（原文を開く）')}
    }else{
      say.textContent=!words.length?'まだ書かれていない言葉はありません':narrow?'まだ書かれていない言葉 '+words.length:words.length+'の言葉が、枝先でまだ書かれていません';
      note.textContent=!words.length?'':entry?'':'枝先を選ぶと、その言葉を指すページの数を表示します。高い枝先ほど、多くのページが指している言葉です。木の姿は景色で、記事を表していません。';
      if(entry){const text=el('span');text.append(el('b','',entry.word),count(entry));tag.replaceChildren(text);tag.insertAdjacentHTML('beforeend',UP);tag.setAttribute('aria-label',entry.word+'、'+count(entry)+'。この言葉の下から見上げる')}
    }
    down.hidden=mode!=='sky';wordList.hidden=mode==='sky';pageList.hidden=mode!=='sky';
    for(const button of wordList.querySelectorAll('button'))button.setAttribute('aria-pressed',String(Number(button.dataset.word)===chosen));
  }
  // quick: while a finger moves over the tips, each limb and its word are there at once
  function choose(k,quick=false){if(k===chosen)return;chosen=k;chosenAt=now()-(quick?TIMING.reveal+TIMING.tag:0);limb=-1;tell();schedule()}
  function chooseLimb(k){if(k===limb)return;limb=k;limbAt=now();tell();schedule()}
  function turn(to){
    if(mode===to||(to==='sky'&&chosen<0))return;
    skyView();turnFrom=mode;mode=to;turnAt=now();limb=-1;tell();schedule();
    view.setTimeout(()=>{if(!signal?.aborted)(to==='sky'?down:tag).focus({preventScroll:true})},(reduced()?TIMING.reduced:TIMING.lookUp)+60);
  }
  wordList.replaceChildren(...words.map((entry,k)=>{const item=el('li'),button=el('button','',entry.word+'、'+count(entry));button.type='button';button.dataset.word=String(k);item.append(button);return item}));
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
  return {pages};
}
