import {rememberPassage} from '../../data/passages.js';
import {bindFullscreen} from '../../runtime/fullscreen/index.js';

function textNode(tag, cls, text) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text) element.textContent = text;
  return element;
}

function hash(value) {
  let h = 2166136261;
  for (const ch of value) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

// Also read by the front page, which shows the same passage before 試読 does.
export function readArticle(detail, routeExcerpt, seed, preferredText) {
  if (!Array.isArray(detail.lines)) throw Error('記事の本文を読み取れませんでした');
  const rows = [], candidates = [];
  let blockIndent = null;
  for (const line of detail.lines.slice(1)) {
    const raw = line.text || '', trimmed = raw.trim();
    if (!trimmed) continue;
    const indent = raw.length - raw.trimStart().length;
    if (blockIndent !== null && indent > blockIndent) continue;
    blockIndent = null;
    if (/^(code|table):/.test(trimmed)) { blockIndent = indent; continue; }
    const content = trimmed.replace(/^>+\s*/, '');
    if (!content) continue;
    const prose = content.replace(/\[[^\[\]]+\]|(?:^|\s)#[^\s]+|https?:\/\/\S+/gu, '').trim();
    if (!prose && !/^\[\[|^\[[*/_~-]+\s/.test(content)) continue;
    const label = routeExcerpt([{}, {text:content}], Infinity, 1).replace(/(?:^|\s)#[^\s]+/gu,' ').trim();
    if (!label || /^https?:\/\//i.test(label)) continue;
    const row = rows.push(label) - 1;
    if (/^(?:元のChatGPT会話|目次|参考文献|出典|参考リンク|関連リンク|関連ページ|リンク集)(?:$|[：:])/u.test(label) || label===detail.title) continue;
    for (const match of label.matchAll(/[^。！？!?]+(?:[。！？!?]+[」』”’）)]*|$)/gu)) {
      const words = match[0].trim();
      if (words.length < 6 || words.length > 220 || !/[\p{L}]/u.test(words) || /https?:\/\//i.test(words)) continue;
      const offset = label.indexOf(words,match.index);
      const weight = (/[。！？!?][」』”’）)]*$/u.test(words) ? 4 : 0) + (words.length>=14 && words.length<=88 ? 3 : 0) + (/^\[[*/_~-]+\s/.test(content) ? -3 : 0);
      candidates.push({row,offset,words,weight});
    }
  }
  if (!candidates.length) return null;
  let best = -Infinity, pick;
  for (const c of candidates) {
    const rank = c.weight + (c.row>0 && c.row<rows.length-1 ? 1 : 0) + (hash(seed+'|'+detail.title+'|'+c.row+'|'+c.offset)/4294967296)*2;
    if (rank>best) { best=rank;pick=c; }
  }
  if (preferredText) {
    const firstLine = preferredText.split('\n')[0];
    pick = candidates.find(c=>c.words===firstLine) || pick;
  }
  const {row,offset,words}=pick;
  const quote=[words], lead=rows[row].slice(0,offset).trim();
  let last=row;
  // Short parallel lines can be read as one passage. Keep their original order.
  if (!offset && words===rows[row] && words.length<=28 && /[。！？!?]$/u.test(words)) {
    while (quote.length<3 && rows[last+1]?.length<=30 && /[。！？!?]$/u.test(rows[last+1])) quote.push(rows[++last]);
  }
  const tail=rows[row].slice(offset+words.length).trim();
  return {title:detail.title,quote,before:[...rows.slice(0,row),lead].filter(Boolean),after:[tail,...rows.slice(last+1)].filter(Boolean)};
}

// frame() puts the paper's frame (reading/index.js) on the page and returns its host and shadow root.
export async function readerScene(body,pages,{signal,lifecycle,readPage,routeExcerpt,url,resume},frame) {
    const deck=pages.slice();
    for(let i=deck.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    const requested=resume ? deck.findIndex(p=>p.id===resume.id) : -1;
    const opening=requested>=0 ? requested : deck.findIndex(p=>p.title==='Dance for Two');
    if(opening>0)[deck[0],deck[opening]]=[deck[opening],deck[0]];
    const cache=new Map(), pending=new Map(), skipped=new Set(), seed=String(Math.random());
    async function read(i,workSignal) {
      workSignal.throwIfAborted();
      if (skipped.has(i)) return null;
      if (cache.has(i)) return cache.get(i);
      if (pending.get(i)?.signal!==workSignal) {
        const record={signal:workSignal};
        const task=(async()=>{
          const detail=await readPage(deck[i].id,workSignal);
          workSignal.throwIfAborted();
          const prior=resume?.id===deck[i].id ? resume.passage : null;
          const articleSeed=prior?.seed || seed;
          const article=readArticle(detail,routeExcerpt,articleSeed,prior?.text);
          if (!article) { skipped.add(i);return null; }
          article.id=deck[i].id;article.seed=articleSeed;
          article.position=i;cache.set(i,article);
          if (cache.size>12) cache.delete(cache.keys().next().value);
          return article;
        })().finally(()=>{if(pending.get(i)===record)pending.delete(i)});
        record.task=task;pending.set(i,record);
      }
      return pending.get(i).task;
    }
    async function seek(start,step,limit,workSignal=signal) {
      for (let count=0;count<limit;count++) {
        workSignal.throwIfAborted();
        const i=((start+step*count)%deck.length+deck.length)%deck.length;
        const article=await read(i,workSignal);
        if (article) return article;
      }
      return null;
    }
    async function randomArticle(current,workSignal=signal) {
      const choices=deck.map((_,i)=>i).filter(i=>i!==current.position&&!skipped.has(i));
      while(choices.length){
        workSignal.throwIfAborted();
        const j=Math.floor(Math.random()*choices.length);
        const i=choices[j];choices[j]=choices[choices.length-1];choices.pop();
        const article=await read(i,workSignal);
        if(article)return article;
      }
      return null;
    }
    const first=await seek(0,1,deck.length);
    signal.throwIfAborted();
    if (!first) { throw Error('一節を表示できる記事がありません。'); }
    const {host,root}=frame();
    // A saved face is put on before the paper is drawn; a slow font does not hold the paper back.
    await Promise.race([applyFace(host,savedFace()),new Promise(r=>setTimeout(r,1200))]);
    signal.throwIfAborted();
    mount(root,first,signal,(center,dir,workSignal)=>seek(center.position+dir,dir,deck.length-1,workSignal),url,randomArticle,lifecycle);
    if(resume?.id===first.id)root.querySelector('.sheet:not([inert]) .quote').click();
}

// Typeface of the paper. 明朝 and ゴシック are the device's own faces. The others are carried with
// the site (SIL OFL, assets/fonts) and are the same on every device. Each is cut into parts:
// l holds only the characters of its own name, for the card; a holds the kana and the characters
// the pages use today; b holds the rest of JIS level 1. Nothing is fetched before it is needed.
const FACE_KEY='vivia.reading.face';
const GOTHIC='"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic Medium","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",system-ui,sans-serif';
const FACES=[
 {id:'mincho',label:'明朝'},
 {id:'gothic',label:'ゴシック',stack:GOTHIC},
 {id:'kyokasho',label:'教科書',slug:'klee-one',family:'Klee One'},
 {id:'komincho',label:'古明朝',slug:'shippori-mincho',family:'Shippori Mincho'},
 {id:'hosomincho',label:'細明朝',slug:'hina-mincho',family:'Hina Mincho'},
 {id:'antique',label:'アンチック',slug:'zen-antique-soft',family:'Zen Antique Soft'},
 {id:'marugo',label:'丸ゴ',slug:'zen-maru-gothic',family:'Zen Maru Gothic',sans:true},
 {id:'kaisho',label:'楷書',slug:'yuji-syuku',family:'Yuji Syuku'},
 {id:'penji',label:'ペン字',slug:'zen-kurenaido',family:'Zen Kurenaido',sans:true},
 {id:'dot',label:'ドット',slug:'dotgothic16',family:'DotGothic16',sans:true},
];
const faceOf=id=>FACES.find(f=>f.id===id)??FACES[0];
const fontBase=()=>new URL('./assets/fonts/',document.baseURI);
const faceLoading=new Map();
function loadFace(face){
 if(!face.slug)return Promise.resolve();
 if(!faceLoading.has(face.id))faceLoading.set(face.id,(async()=>{
  const base=fontBase();
  const response=await fetch(new URL(face.slug+'.json',base));
  if(!response.ok)throw Error(face.slug+'.json '+response.status);
  const list=(await response.json()).faces.map(f=>new FontFace(face.family,'url("'+new URL(f.file,base).href+'") format("woff2")',{weight:'400',style:'normal',display:'swap',unicodeRange:f.range}));
  for(const f of list)document.fonts.add(f);
  // The first part holds the kana and the characters the pages use; the next loads when a page needs it.
  await list[0].load();
 })().catch(e=>{faceLoading.delete(face.id);throw e}));
 return faceLoading.get(face.id);
}
// The name shown beside the icon is drawn in its own face, from a part of about 2 KB.
const labelLoading=new Map();
function loadLabel(face){
 if(!face.slug)return Promise.resolve();
 if(!labelLoading.has(face.id)){
  const font=new FontFace(face.family+' Label','url("'+new URL(face.slug+'-l.woff2',fontBase()).href+'") format("woff2")',{display:'swap'});
  document.fonts.add(font);labelLoading.set(face.id,font.load().catch(()=>{}));
 }
 return labelLoading.get(face.id);
}
function faceStack(face,label=false){
 if(!face.slug)return face.stack??'var(--mincho)';
 return '"'+face.family+(label?' Label':'')+'",'+(label?'var(--sans)':face.sans?GOTHIC:'var(--mincho)');
}
function currentFace(host){return host.dataset.face||'mincho'}
function setFace(host,face){
 if(face.id==='mincho'){delete host.dataset.face;host.style.removeProperty('--serif')}
 else{host.dataset.face=face.id;host.style.setProperty('--serif',faceStack(face))}
}
async function applyReady(face){
 try{await loadFace(face);return true}catch(e){console.warn('typeface',e);return false}
}
async function applyFace(host,id){
 const face=faceOf(id);
 if(await applyReady(face))setFace(host,face);
}
function savedFace(){try{return localStorage.getItem(FACE_KEY)||'mincho'}catch{return 'mincho'}}

function mount(root,first,signal,findNeighbor,url,randomArticle,lifecycle){
const el=id=>root.getElementById(id);
const viewport=el('viewport'),track=el('track'),guide=el('guide');
const desk=viewport.parentElement;
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let center=first, neighbors=new Map(), generation=0, shuffling=false;
let offset=0,gesture=null,settling=false,suppressUntil=0,wheelActive=false,wheelLocked=false,wheelTimer=0;
const node=textNode;
const activeSignal=()=>lifecycle?.activationSignal??signal;
let refreshNeighbors=()=>{},cancelTransition=()=>{};
function paragraphs(items){const cont=node('div','context');for(const item of items)cont.append(node('p','',item));return cont;}
function makeSheet(article,active){
 const sheet=node('article','sheet');
 sheet.inert=!active;
 const scroller=node('div','scroll');
 const page=node('div','page');
 const lead=node('div','lead'),inner=node('div','lead-inner entering');
 const heading=node('h2','paper-title entering'), link=node('a','',article.title);
 link.href=url(article.title);link.target="_blank";link.rel="noopener noreferrer";heading.append(link);lead.append(inner);
 const excerpt=node('div','excerpt'),quote=node('button','quote');
 quote.type='button';quote.setAttribute('aria-expanded','false');quote.title='本文を開く';
 article.quote.forEach(line=>quote.append(node('span','quote-line',line)));
 excerpt.append(quote);
 const tail=node('div','tail entering');
 page.append(heading,lead,excerpt,tail);scroller.append(page);sheet.append(scroller);
 quote.addEventListener('click',()=>{
   if(settling||shuffling||gesture?.drag)return;
   if(!inner.childElementCount){inner.append(paragraphs(article.before));tail.append(paragraphs(article.after));}
   const oldY=quote.getBoundingClientRect().top;
   const opened=sheet.classList.toggle('open');
   quote.setAttribute('aria-expanded',String(opened));quote.title=opened?'一節だけに戻す':'本文を開く';
   if(opened){
     rememberPassage(article.id,article.seed,article.quote);
     sheet.style.setProperty('--title-h',heading.offsetHeight+'px');
     const delta=quote.getBoundingClientRect().top-oldY;
     scroller.scrollTop+=delta;
     el('notice').textContent=article.title+' を開きました';
   }else{scroller.scrollTop=0;el('notice').textContent='一節だけ表示しています';}
 });
 return sheet;
}
function place(px){offset=px;track.style.transform='translate3d(calc(-100% + '+px+'px),0,0)';}
function render(previous,fromDirection) {
 const token=++generation;neighbors=new Map();
 const empty=()=>{const s=node('article','sheet');s.inert=true;return s;};
 track.replaceChildren(empty(),makeSheet(center,true),empty());place(0);
 el('issue').replaceChildren();
 const failed=new Set();
 function warning(){
   const box=el('issue');box.replaceChildren();
   if(!failed.size)return;
   box.append('前後の記事を取得できませんでした。');
   const retry=node('button','','再試行');retry.onclick=()=>{const dirs=[...failed];failed.clear();warning();dirs.forEach(dir=>prepare(dir));};box.append(retry);
 }
 async function prepare(dir,known) {
   const workSignal=activeSignal();
   if(workSignal.aborted||neighbors.has(dir))return;
   const buttons=dir===1?[el('next'),el('side-next'),el('edge')]:[el('prev'),el('side-prev')];
   for(const b of buttons)b.disabled=true;
   try{
     const article=known||await findNeighbor(center,dir,workSignal);
     if(token!==generation||workSignal.aborted||signal.aborted||!article)return;
     neighbors.set(dir,article);
     track.children[dir+1].replaceWith(makeSheet(article,false));
     for(const b of buttons)b.disabled=false;
     if(failed.delete(dir))warning();
   }catch(err){if(token===generation&&!signal.aborted&&!workSignal.aborted){failed.add(dir);warning();}}
 }
 refreshNeighbors=()=>{for(const dir of [-1,1])if(!neighbors.has(dir))void prepare(dir)};
 prepare(-1,fromDirection===1?previous:null);prepare(1,fromDirection===-1?previous:null);
}
function finish(direction){
 if(settling||shuffling||signal.aborted)return;
 if(direction&&!neighbors.has(direction))direction=0;
 if(!direction && Math.abs(offset)<1){place(0);return;}
 const refocus=direction && track.contains(root.activeElement);
 settling=true;
 const target=-direction*viewport.clientWidth;
 const duration=reduced.matches?0:Math.min(360,Math.max(150,310*Math.abs(target-offset)/viewport.clientWidth));
 let finished=false;
 function done(){
   if(finished||signal.aborted)return;
   finished=true;clearTimeout(fallback);track.removeEventListener('transitionend',ended);cancelTransition=()=>{};
   track.style.transition='none';
   if(direction){
     const previous=center;center=neighbors.get(direction);render(previous,direction);
     if(refocus)track.children[1].querySelector('.quote').focus({preventScroll:true});
     el('notice').textContent='別の記事の一節を表示しました';
   }else place(0);
   settling=false;
 }
 function ended(e){if(e.target===track&&e.propertyName==='transform')done();}
 const fallback=setTimeout(done,duration+45);
 cancelTransition=()=>{
   finished=true;clearTimeout(fallback);track.removeEventListener('transitionend',ended);
   track.style.transition='none';place(0);settling=false;cancelTransition=()=>{};
 };
 track.addEventListener('transitionend',ended);
 track.style.transition=duration?'transform '+duration+'ms cubic-bezier(.2,.75,.23,1)':'none';
 track.getBoundingClientRect();place(target);
 if(!duration)done();
}
function navigate(step){if(!gesture&&!wheelActive&&!guide.open)finish(step);}
function sizeAnchor(){viewport.style.setProperty('--paper-height',viewport.clientHeight+'px');viewport.style.setProperty('--anchor',Math.round(viewport.clientHeight*.34)+'px');}
sizeAnchor();render();
el('next').onclick=el('side-next').onclick=el('edge').onclick=()=>navigate(1);
el('prev').onclick=el('side-prev').onclick=()=>navigate(-1);
el('shuffle').onclick=async()=>{
 if(shuffling||settling||gesture||wheelActive||guide.open||signal.aborted)return;
 const button=el('shuffle'),workSignal=activeSignal();
 if(workSignal.aborted)return;
 shuffling=true;button.disabled=true;button.setAttribute('aria-busy','true');
 el('notice').textContent='別の記事を探しています';
 
 try{
   const article=await randomArticle(center,workSignal);
   if(signal.aborted||workSignal.aborted)return;
   if(!article){el('notice').textContent='別の記事がありません';el('issue').append(node('span','',' 別の記事がありません。'));return;}
   center=article;track.style.transition='none';render();
   el('notice').textContent='別の記事の一節を表示しました';
 }catch(err){
   if(!signal.aborted&&!workSignal.aborted){el('notice').textContent='記事の取得に失敗しました';el('issue').append(node('span','',' 記事の取得に失敗しました。もう一度お試しください。'));}
 }finally{
   if(!workSignal.aborted){shuffling=false;button.disabled=false;button.removeAttribute('aria-busy')}
 }
};
el('help').onclick=()=>guide.showModal();
// Typeface. The choice changes the passage, the body and the title; the controls stay as they are.
const faceButton=el('face'),faceBox=el('faces'),faceName=el('face-name'),faceKeep=el('face-keep'),hostNode=root.host;
// Each press sends the paper to the next face, as a press of 「>」 sends it to the next article.
// Sending is for now only. The face the paper opens with is the one the reader marks with the
// ribbon beside the name; until one is marked it is 明朝.
let faceWanted=FACES.indexOf(faceOf(savedFace())),faceTimer=0;
function nameFace(face){
 faceButton.setAttribute('aria-label','書体を替える（いまは'+face.label+'）');faceButton.title='書体を替える';
}
function showKeep(face){
 const kept=face.id===savedFace();
 faceKeep.setAttribute('aria-pressed',String(kept));
 faceKeep.title=kept?'いつもこの書体で開きます':'いつもこの書体で開く';
 faceKeep.setAttribute('aria-label',kept?face.label+'。いつもこの書体で開きます':face.label+'を、いつも開く書体にする');
}
function hideFaceName(){
 // The name stays while the reader is on it, so that the ribbon can be pressed.
 if(faceBox.matches(':hover')||faceBox.contains(root.activeElement)){faceTimer=setTimeout(hideFaceName,1200);return}
 faceBox.hidden=true;
}
function showFaceName(face,ms=5000){
 faceName.textContent=face.label;faceName.style.fontFamily=faceStack(face,true);showKeep(face);faceBox.hidden=false;
 clearTimeout(faceTimer);faceTimer=setTimeout(hideFaceName,ms);
}
nameFace(FACES[faceWanted]);
signal.addEventListener('abort',()=>clearTimeout(faceTimer),{once:true});
faceKeep.onclick=()=>{
 const face=faceOf(currentFace(hostNode));
 try{localStorage.setItem(FACE_KEY,face.id)}catch{el('notice').textContent='この端末には書体を残せませんでした。';return}
 el('notice').textContent='これからは'+face.label+'で開きます。';
 showFaceName(face,2400);
};
faceButton.onclick=async()=>{
 const index=faceWanted=(faceWanted+1)%FACES.length,face=FACES[index];
 faceButton.setAttribute('aria-busy','true');
 const [ok]=await Promise.all([applyReady(face),loadLabel(face)]);
 if(signal.aborted||index!==faceWanted)return;
 faceButton.removeAttribute('aria-busy');
 if(!ok){faceWanted=FACES.indexOf(faceOf(currentFace(hostNode)));el('notice').textContent='書体を読み込めませんでした。';return}
 setFace(hostNode,face);
 nameFace(face);showFaceName(face);sizeAnchor();el('notice').textContent='書体は'+face.label+'。';
 // The face after this one is made ready, so that the next press does not wait.
 const next=FACES[(index+1)%FACES.length];loadFace(next).catch(()=>{});loadLabel(next);
};
// Full screen as in 波紋 and 波際: the mounted paper is moved, never rebuilt, so the article,
// its opened body and its scroll position stay. The guide travels with the paper so that it
// can open above it, and owns Escape while it is open.
const scene=root.querySelector('.reader'),expanded=el('expanded');
scene.append(guide);
bindFullscreen({scene,root,expanded,button:el('full'),signal,lifecycle,blocked:()=>guide.open,
 onChange:()=>sizeAnchor(),onError:()=>{el('notice').textContent='全画面表示を切り替えられませんでした。'}});
expanded.addEventListener('cancel',e=>{if(guide.open)e.preventDefault()},{signal});
root.addEventListener('keydown',e=>{
 if(guide.open||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat)return;
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();navigate(e.key==='ArrowRight'?1:-1);}
});
desk.addEventListener('click',e=>{
 if(performance.now()<suppressUntil&&e.detail){e.preventDefault();e.stopImmediatePropagation();}
},true);
desk.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||settling||shuffling||wheelActive||gesture)return;
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastTime:e.timeStamp,velocity:0,drag:false};
});
function move(e){
 const g=gesture;if(!g||e.pointerId!==g.id)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.drag){
   if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){gesture=null;return;}
   if(Math.abs(dx)<7||Math.abs(dx)<1.15*Math.abs(dy))return;
   g.drag=true;desk.setPointerCapture(g.id);desk.classList.add('dragging');track.style.transition='none';
 }
 if(e.cancelable)e.preventDefault();
 const dt=e.timeStamp-g.lastTime;
 if(dt>0)g.velocity=(e.clientX-g.lastX)/dt;
 g.lastX=e.clientX;g.lastTime=e.timeStamp;
 place(neighbors.has(-Math.sign(dx)) ? Math.max(-viewport.clientWidth,Math.min(viewport.clientWidth,dx)) : 0);
}
function endPointer(e,cancelled){
 const g=gesture;if(!g||e.pointerId!==g.id)return;
 gesture=null;
 if(!g.drag)return;
 desk.classList.remove('dragging');
 if(desk.hasPointerCapture(g.id))desk.releasePointerCapture(g.id);
 suppressUntil=performance.now()+180;
 const sufficientlyFar=Math.abs(offset)>=Math.min(110,viewport.clientWidth*.18);
 const flick=Math.abs(offset)>28&&e.timeStamp-g.lastTime<90&&Math.sign(offset)===Math.sign(g.velocity)&&Math.abs(g.velocity)>.55;
 finish(!cancelled&&(sufficientlyFar||flick)?-Math.sign(offset):0);
}
const onActivate=lifecycle?.onActivate??(start=>start(signal));
let activated=false;
onActivate(workSignal=>{
  const observer=new ResizeObserver(()=>{if(!workSignal.aborted)sizeAnchor()});observer.observe(viewport);
  window.addEventListener('pointermove',move,{passive:false,signal:workSignal});
  window.addEventListener('pointerup',e=>endPointer(e,false),{signal:workSignal});
  window.addEventListener('pointercancel',e=>endPointer(e,true),{signal:workSignal});
  workSignal.addEventListener('abort',()=>{
    observer.disconnect();clearTimeout(wheelTimer);wheelActive=wheelLocked=false;
    const pointer=gesture?.id;gesture=null;desk.classList.remove('dragging');
    if(pointer!=null&&desk.hasPointerCapture(pointer))desk.releasePointerCapture(pointer);
    cancelTransition();track.style.transition='none';place(0);
    shuffling=false;el('shuffle').disabled=false;el('shuffle').removeAttribute('aria-busy');
    if(guide.open)guide.close();
  },{once:true});
  if(activated){sizeAnchor();refreshNeighbors()}
  activated=true;
});
desk.addEventListener('lostpointercapture',e=>{if(e.target===desk)endPointer(e,true);},{signal});
function wheelEnd(){
 clearTimeout(wheelTimer);
 wheelTimer=setTimeout(()=>{
   if(wheelActive){wheelActive=false;finish(Math.abs(offset)>=Math.min(60,viewport.clientWidth*.11)?-Math.sign(offset):0);}
   wheelLocked=false;
 },160);
}
desk.addEventListener('wheel',e=>{
 if(e.ctrlKey||gesture||guide.open||shuffling)return;
 const dx=e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
 if(!dx||(!e.shiftKey&&Math.abs(dx)<Math.abs(e.deltaY)*1.15))return;
 e.preventDefault();
 if(wheelLocked||settling){wheelLocked=true;wheelEnd();return;}
 wheelActive=true;track.style.transition='none';
 const multiplier=e.deltaMode===1?16:e.deltaMode===2?viewport.clientWidth:1;
 if(!neighbors.has(Math.sign(dx))&&!offset){wheelActive=false;return;}
 const maximum=viewport.clientWidth;
 place(Math.max(-maximum,Math.min(maximum,offset-dx*multiplier)));
 if(Math.abs(offset)>=Math.min(145,maximum*.25)){
   wheelActive=false;wheelLocked=true;finish(-Math.sign(offset));
 }
 wheelEnd();
},{passive:false});

}
