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

export async function mountReader(body,pages,{signal,lifecycle,readPage,routeExcerpt,url,resume}) {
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
    const host=textNode('section','vivia-shidoku');
    host.setAttribute('aria-label','試読の紙面');body.replaceChildren(host);
    const root=host.attachShadow({mode:'open'});
    root.innerHTML='<style>'+style+'</style>'+markup;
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
const markup="<dialog id=\"expanded\" aria-label=\"試読の全画面表示\"></dialog><section class=\"reader\"><div class=\"desk\"><div class=\"viewport\" id=\"viewport\"><div class=\"track\" id=\"track\"></div></div><button class=\"edge\" id=\"edge\" tabindex=\"-1\" aria-hidden=\"true\" title=\"次の記事へ\"></button><button class=\"side side-prev\" id=\"side-prev\" type=\"button\" aria-label=\"前の記事へ\" title=\"前の記事へ\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9.5 5.5l6.5 6.5-6.5 6.5\"/></svg></button><button class=\"side side-next\" id=\"side-next\" type=\"button\" aria-label=\"次の記事へ\" title=\"次の記事へ\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M9.5 5.5l6.5 6.5-6.5 6.5\"/></svg></button></div>\n<div class=\"issue\" id=\"issue\" role=\"status\"></div><footer class=\"foot\"><button class=\"help\" id=\"help\" aria-haspopup=\"dialog\">操作方法</button><nav class=\"nav\" aria-label=\"記事を送る\"><button id=\"prev\">← 前へ</button><button id=\"shuffle\" type=\"button\" aria-label=\"別の記事をランダムに表示\" title=\"別の記事をランダムに表示\"><svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M3 6h3c4 0 8 12 12 12h3m-4-4 4 4-4 4M3 18h3c4 0 8-12 12-12h3m-4-4 4 4-4 4\"/></svg></button><button id=\"next\">次へ →</button></nav><button id=\"face\" type=\"button\"><span aria-hidden=\"true\">あ</span></button><button id=\"full\" type=\"button\"></button><div class=\"faces\" id=\"faces\" hidden><span id=\"face-name\" aria-hidden=\"true\"></span><button id=\"face-keep\" type=\"button\" aria-pressed=\"false\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M7.5 4.5h9v15l-4.5-3.6-4.5 3.6z\"/></svg></button></div></footer>\n</section>\n<div class=\"sr\" aria-live=\"polite\" id=\"notice\"></div>\n<dialog id=\"guide\"><h2>試読の操作</h2><p>一節を押すと、題名と前後の文章が現れます。もう一度押すと、一節だけに戻ります。</p><p>紙を左に送ると次の記事へ、右に送ると前の記事へ。途中で手を戻して離すと、元の紙面に戻ります。</p><p>トラックパッドの横スクロール、左右の矢印キー、紙面の左右の「<」「>」、画面下の「前へ」「次へ」でも送れます。中央の矢印アイコンで別の記事をランダムに表示します。</p><p>右下の「あ」を押すたびに、本文の書体が次へ替わります。十で一巡します。替えたあとに名前の横に出るしおりの印を押すと、次からその書体で開きます。</p><form method=\"dialog\"><button>閉じる</button></form></dialog>\n";
const style=`
*{box-sizing:border-box}
:host{--paper:#F5F5ED;--ink:#263D30;--green:#354C3D;--muted:#46614C;--line:#849889;--serif:"Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif CJK JP",serif;--sans:"Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif;color-scheme:light}
:host{margin:0;color:var(--ink);background:var(--paper);font:16px var(--sans)}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:2px solid var(--green);outline-offset:4px}
.reader{height:100vh;height:100dvh;min-height:240px;display:grid;grid-template-rows:62px minmax(0,1fr) 63px;overflow:hidden}
.mast,.foot{display:flex;align-items:center;padding-inline:clamp(20px,5vw,80px)}
.mast{background:#fff;border-bottom:1px solid var(--line);gap:18px;z-index:3}
.brand{font:600 31px/1 Georgia,"Times New Roman",serif;letter-spacing:-.075em;color:var(--green)}
.tab{font:600 15px/1 var(--serif);letter-spacing:.12em;border-left:1px solid var(--line);padding-left:18px}
.help{margin-left:auto;border:0;background:transparent;color:var(--muted);font-size:14px;padding:10px 0 10px 10px;text-underline-offset:5px}
.help:hover,.foot button:hover{text-decoration:underline}
.desk{position:relative;overflow:hidden;background:#E9EEE3}
.viewport{position:absolute;inset:0 12px 0 0;overflow:hidden;touch-action:pan-y pinch-zoom;overscroll-behavior-x:contain}
.track{height:100%;width:100%;display:flex;transform:translate3d(-100%,0,0);will-change:transform}
.sheet{height:100%;flex:0 0 100%;min-width:0;background:var(--paper);border-right:1px solid var(--line);overflow:hidden}
.scroll{height:100%;overflow-y:auto;overflow-x:hidden;scrollbar-width:none;overscroll-behavior-y:contain}
.scroll::-webkit-scrollbar{display:none}
.page{width:min(510px,calc(100% - 88px));margin:auto;font-family:var(--serif);line-break:strict;overflow-wrap:anywhere}
.lead{height:var(--anchor);display:flex;flex-direction:column;justify-content:flex-end;visibility:hidden;overflow:hidden}
.sheet.open .lead{height:auto;min-height:var(--anchor);visibility:visible;overflow:visible}
.lead-inner{padding:28px 0 25px}
h1{font:600 24px/1.55 var(--serif);color:var(--green);margin:0 0 15px;letter-spacing:.025em}
.context{font:400 16px/1.85 var(--serif);letter-spacing:.018em}
.context p{margin:0}
.context p+p{margin-top:.45em}
.excerpt{position:relative}
.quote{position:relative;display:block;border:0;padding:0;background:none;text-align:left;width:100%;font:400 22px/42px var(--serif);letter-spacing:.015em;user-select:none;-webkit-user-select:none;touch-action:pan-y pinch-zoom}
.quote-line{display:block}
.excerpt::before{content:"";position:absolute;top:6px;bottom:6px;left:-17px;width:2px;background:var(--green);opacity:0;transition:opacity 240ms}
.open .excerpt::before{opacity:1}
.tail{display:none;padding:27px 0 56px}
.open .tail{display:block}
.open .entering{animation:appear 240ms ease-out both}
@keyframes appear{from{opacity:0}to{opacity:1}}
.edge{touch-action:pan-y pinch-zoom;position:absolute;inset:0 0 0 auto;width:34px;background:transparent;border:0;padding:0;z-index:1}
.edge::after{content:"";position:absolute;right:0;top:0;bottom:0;width:12px;background:linear-gradient(to right,#dcdcd3 0,#eae9e1 2px,#f8f7f1 6px,#faf9f4 100%);transition:width 180ms ease-out}
.edge:hover::after,.edge:focus-visible::after{width:20px}
.edge:focus-visible{outline-offset:-4px}
.dragging,.dragging *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}
.foot{border-top:1px solid var(--line);justify-content:space-between;background:var(--paper)}
.counter{font:15px/1.3 Georgia,"Times New Roman",serif;letter-spacing:.1em;font-variant-numeric:tabular-nums;color:#586258}
.counter .sep{color:#9b9f95;padding:0 .42em}
.nav{display:flex;align-items:center;gap:10px}
.foot button{min-height:42px;min-width:48px;font-size:14px;border:0;background:none;color:var(--green);padding:6px 8px;text-underline-offset:5px}
dialog{background:var(--paper);color:var(--ink);max-width:min(90vw,390px);border:1px solid var(--line);padding:28px;border-radius:2px}
dialog::backdrop{background:#18251d38}
dialog h2{font:600 20px var(--serif);color:var(--green);margin:0 0 14px}
dialog p{font-size:15px;line-height:1.85;margin:9px 0}
dialog button{font-size:14px;background:transparent;padding:6px 14px;border:1px solid var(--line);margin-top:10px}
.sr{position:absolute;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:620px){.reader{grid-template-rows:51px minmax(0,1fr) calc(53px + env(safe-area-inset-bottom))}.foot{padding-bottom:env(safe-area-inset-bottom)}.page{width:calc(100% - 56px)}.quote{font-size:clamp(18px,5.4vw,22px);line-height:1.85}.mast{gap:13px}.brand{font-size:28px}.tab{padding-left:13px}.lead-inner{padding-block:18px 21px}h1{font-size:21px;margin-bottom:12px}.excerpt::before{left:-13px}.tail{padding-top:22px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}

.reader{position:relative;height:clamp(340px,72vh,770px);height:clamp(340px,72dvh,770px);min-height:0;grid-template-rows:minmax(0,1fr) auto}
.foot{min-height:48px;padding:2px clamp(15px,3vw,42px);border-bottom:1px solid var(--line);gap:7px}
.foot .help{margin:0 auto 0 0}
.paper-title{display:none}
.open .paper-title{display:block;position:sticky;top:0;z-index:1;background:var(--paper);padding:16px 0 10px;margin:0;font:600 24px/1.5 var(--serif)}
.paper-title a{color:var(--green);text-decoration:none}
.paper-title a:hover{text-decoration:underline;text-underline-offset:.18em}
.open .lead{min-height:max(0px,calc(var(--anchor) - var(--title-h)))}
.open .tail{min-height:calc(var(--paper-height) - var(--anchor))}
.lead-inner{padding:8px 0 24px}
.quote{color:var(--ink)}
.blank{margin:0;text-align:center;padding-top:var(--anchor);font:15px var(--sans);color:var(--muted)}
button:disabled{opacity:.4;cursor:default}
.issue:empty{display:none}.issue{margin:0;padding:5px 12px;font:14px var(--sans);color:var(--ink)}
.issue button{margin-left:8px;font:inherit;color:var(--green);background:none;border:0;text-decoration:underline}
@media(max-width:620px){.reader{height:clamp(310px,68dvh,640px)}.open .paper-title{font-size:20px}}

/* Quiet Instruments — contemplative profile */
:host{
  --serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif);
  --sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);
  color:var(--ink);
}
.reader{height:clamp(340px,calc(100dvh - var(--vv-viewport-offset,148px)),860px);grid-template-rows:minmax(0,1fr) auto auto;background:var(--paper)}
.desk{background:var(--paper)}
.sheet{border-right:0}
.viewport{inset:0 12px 0 0}
.page{width:min(var(--vds-interface-profiles-contemplative-measure,600px),calc(100% - 96px));line-break:strict;text-align:start}
.quote{font:400 var(--vds-interface-profiles-contemplative-passage,20px)/1.95 var(--serif);letter-spacing:.02em}
.context{font:400 var(--vds-interface-profiles-contemplative-body,17px)/1.95 var(--serif);letter-spacing:.02em}
.context p+p{margin-top:12px}
.open .paper-title{font:400 22px/1.6 var(--serif);padding:24px 0 16px}
.quote:hover{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px}
.foot{background:var(--paper);min-height:64px;border:0;padding:8px 24px;position:relative;justify-content:center;gap:8px}
.foot .help{position:absolute;left:24px;margin:0;font-size:13px;color:var(--muted)}
.foot button{min-height:44px;font:500 14px/1.4 var(--sans)}
.nav{gap:8px}
.nav button{border:0;border-radius:var(--vds-interface-radius-tab,999px);padding:8px 16px;background:#DCE4D4;color:var(--ink);white-space:nowrap}
.nav button:not(:disabled):hover{background:var(--green);color:#fff;text-decoration:none}
#shuffle{min-width:44px;width:44px;height:44px;padding:0;display:grid;place-items:center;border-radius:50%}
#shuffle[aria-busy=true] svg{opacity:.5}
.edge::after{background:linear-gradient(to right,#84988955,#DCE4D4 3px,#F5F5ED);width:8px}
.edge:hover::after,.edge:focus-visible::after{width:12px}
.open .excerpt::before{left:-24px}
dialog{border-radius:var(--vds-interface-radius-panel,16px);border:0;padding:24px;font-family:var(--sans)}
dialog h2{font:500 20px/1.4 var(--sans)}
dialog button{min-height:44px;border-radius:var(--vds-interface-radius-input,8px);border-color:var(--muted)}
@media(max-width:620px){
  .reader{height:clamp(340px,calc(100dvh - var(--vv-viewport-offset,170px)),720px)}
  .page{width:calc(100% - 56px)}
  .quote{font-size:var(--vds-interface-profiles-contemplative-mobilePassage,18px)}
  .context{font-size:var(--vds-interface-profiles-contemplative-mobileBody,16px)}
  .open .paper-title{font-size:20px}
  .open .excerpt::before{left:-12px}
  .foot{padding:8px 12px;justify-content:space-between}
  .foot .help{position:static;font-size:12px;padding:0;min-width:0}
  .nav{gap:4px}.nav button{padding-inline:10px}
}


/* Shared reading surface: no remount or position change when illumination changes. */
:host{--paper:var(--vv-paper);--ink:var(--vv-ink);--green:var(--vv-action);--muted:var(--vv-muted);--line:var(--vv-rule);color-scheme:inherit}
.mast{background:var(--vv-raised)}
.counter{color:var(--vv-muted)}.counter .sep{color:var(--vv-control)}
.nav button{background:var(--vv-sage);color:var(--vv-ink)}
.nav button:not(:disabled):hover{background:var(--vv-action);color:var(--vv-on-active)}
.edge::after{background:linear-gradient(to right,var(--vv-rule),var(--vv-sage) 3px,var(--vv-paper))}
/* Full screen: native first, a viewport dialog where it is unavailable. */
#full{position:absolute;right:24px;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border-radius:50%;color:var(--muted)}
#full:hover{background:var(--vv-sage)}
@media(max-width:620px){#full{position:static;flex:none}}
#full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
#expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--paper);overflow:hidden;overscroll-behavior:contain}
/* Side chevrons: the same turn as dragging the paper, offered at both edges. */
.side{position:absolute;top:50%;z-index:2;width:44px;height:44px;margin-top:-22px;padding:0;border:0;border-radius:50%;background:none;color:var(--muted);display:grid;place-items:center;touch-action:pan-y pinch-zoom}
.side-prev{left:clamp(8px,2.2vw,32px)}
.side-next{right:clamp(8px,2.2vw,32px)}
.side svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.side-prev svg{transform:scaleX(-1)}
.side:not(:disabled):hover{background:var(--vv-sage);color:var(--ink)}
.side:disabled{opacity:.25}
@media(max-width:620px){
  .side{width:28px;height:64px;margin-top:-32px;border-radius:8px}
  .side-prev{left:0}.side-next{right:0}
  .side svg{width:20px;height:20px}
}
/* Typeface: the reader sends the paper to the next face with one icon. No list, no card. */
:host{--mincho:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif)}
#face{position:absolute;right:76px;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border-radius:50%;color:var(--muted);font:400 18px/1 var(--serif)}
#face:hover{background:var(--vv-sage);color:var(--ink);text-decoration:none}
#face[aria-busy=true]{opacity:.55}
.foot .faces{position:absolute;right:122px;top:50%;transform:translateY(-50%);display:flex;align-items:center;gap:2px;font-size:15px;line-height:1.4;color:var(--muted);white-space:nowrap}
.foot .faces[hidden]{display:none}
.foot #face-keep{width:44px;min-width:44px;height:44px;min-height:44px;padding:0;display:grid;place-items:center;border-radius:50%;color:var(--muted)}
.foot #face-keep:hover{background:var(--vv-sage);color:var(--ink);text-decoration:none}
#face-keep svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linejoin:round}
#face-keep[aria-pressed=true]{color:var(--green)}
#face-keep[aria-pressed=true] svg{fill:currentColor}
@media(max-width:620px){#face{position:static;flex:none}.foot .faces{right:12px;top:auto;bottom:calc(100% + 6px);transform:none;padding:0 2px 0 14px;background:var(--paper);border:1px solid var(--line);border-radius:999px}}
#expanded::backdrop{background:var(--paper)}
.reader.big{box-sizing:border-box;width:100%;height:100%;max-height:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
:focus-visible{outline-color:var(--vv-focus)}

`;
