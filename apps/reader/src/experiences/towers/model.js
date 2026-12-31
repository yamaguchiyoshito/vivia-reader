// 塔 (prototype, DESIGN.md 塔): the words this library named, as towers over a mist.
// Pure and safe to import from Node: the naming rule, the stored index, the placing of the
// towers and the view geometry. Nothing here touches the document.
export const NAMED_VERSION=1;
// Terms shorter than this are too common to look for in other pages.
export const MIN_TERM=4;

// Cosense compares titles without case, spaces or underscores; terms are compared the same way.
export const termKey=text=>String(text??'').replace(/[\s_]/g,'').toLowerCase();

// The name: in corner brackets, in a Cosense link or emphasis, or in asterisks, with an optional
// reading in parentheses after it or inside it.
const NAME='(?:「([^」]{2,40})」|\\[\\*+ \\[?([^\\[\\]]{2,60})\\]?\\]|\\[([^\\[\\]]{2,40})\\]|\\*\\*「?([^*」]{2,60})」?\\*\\*)\\s*(?:[（(][^）)]*[）)])?\\s*';
// The writer's own wish to name something is enough on its own.
const WISH='(?:と呼びたい|と名[づ付]けたい|と呼ぶことを提案したい)';
// A plain "is called" is taken only when the sentence points at what it names (これを…, 仮に…).
const PLAIN='(?:と呼ぶ(?=。|$|ことができる|ことにする)|と定義する(?=。|$)|と名[づ付]ける(?=。|$))';
const wish=new RegExp(NAME+WISH,'g'),plain=new RegExp(NAME+PLAIN,'g');
const lead=/これを|この[^、。]{0,14}を|その[^、。]{0,14}を|私は|仮に|本稿では|この記事では|総称して|一般化し/;
// Somebody else's name for it, a passive, or an example is not this library's naming.
const other=/著者|筆者は|彼は|彼女は|氏は|と呼ばれ|と名[づ付]けられ|と呼んだ|名[づ付]けている|例えば|たとえば/;
const marks=/\[\*+ |\*\*|[\[\]]/g;
const reading=/[（(]\s*([A-Za-z][A-Za-z0-9 ,.'’–\-]{2,80}?)\s*[）)]/;

function tidy(line){return line.replace(marks,'').replace(/^[\s>\-]+/,'').trim()}
// The sentence that holds the name, without Cosense marks, at most 140 characters.
function sentenceOf(line,term){
  const clean=tidy(line),found=clean.split(/(?<=。)/).find(part=>part.includes(term))??clean;
  return found.length>140?found.slice(0,139)+'…':found;
}
// lines: the body lines of one page as strings, the title line first. Returns the words the page
// names, in order, each once: {term, en, sentence}.
export function namedIn(lines){
  const out=[],seen=new Set();
  if(!Array.isArray(lines))return out;
  lines.slice(1).forEach(raw=>{
    const line=String(raw??'');
    if(/^\s*(?:>|code:|table:)/.test(line)||other.test(line))return;
    for(const [pattern,needsLead] of [[wish,false],[plain,true]]){
      pattern.lastIndex=0;
      for(let m;(m=pattern.exec(line));){
        if(needsLead&&!lead.test(line.slice(0,m.index)))continue;
        const full=m.slice(1).find(Boolean),term=full.replace(/[（(].*$/,'').replace(/^[\s\[\]*]+|[\s\[\]*]+$/g,'');
        const key=termKey(term);
        if(key.length<3||seen.has(key))continue;
        seen.add(key);
        out.push({term,en:(m[0].match(reading)??full.match(reading))?.[1]?.trim()??'',sentence:sentenceOf(line,term)});
      }
    }
  });
  return out;
}

// pages: [{id, title, created, lines:[string]}], every public page with its body.
// A word belongs to the page that named it first. `uses` are the other pages, made later, whose
// body holds the word; they are found by text, so they are a reading of the record, not a link.
export function buildNamedWords(pages,asOf){
  const sorted=[...pages].sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
  const words=[],seen=new Set();
  for(const page of sorted)for(const word of namedIn(page.lines)){
    const key=termKey(word.term);
    if(seen.has(key))continue;
    seen.add(key);words.push({...word,page:page.id,key,created:page.created});
  }
  const bodies=sorted.map(page=>({id:page.id,created:page.created,text:termKey(page.lines.join('\n'))}));
  return {schemaVersion:NAMED_VERSION,asOf,words:words.map(({key,created,...word})=>({...word,
    uses:key.length<MIN_TERM?[]:bodies.filter(body=>body.id!==word.page&&body.created>created&&body.text.includes(key)).map(body=>body.id)}))};
}
const id24=/^[a-f0-9]{24}$/;
export function validNamedWords(x){
  return !!x&&typeof x==='object'&&x.schemaVersion===NAMED_VERSION&&Number.isFinite(x.asOf)&&Array.isArray(x.words)&&x.words.every(word=>
    word&&typeof word.term==='string'&&word.term.length>0&&typeof word.en==='string'&&typeof word.sentence==='string'&&
    id24.test(word.page)&&Array.isArray(word.uses)&&word.uses.every(id=>id24.test(id)));
}

// The stored words joined to the shelf: titles and times of the naming page and of each later
// page. A word whose naming page is gone is left out; a use whose page is gone is dropped.
// bridge: a word whose naming page also uses another named word stands joined to it.
export function cityModel(data,shelf){
  const books=new Map((Array.isArray(shelf)?shelf:[]).map(book=>[book.id,book]));
  const words=(validNamedWords(data)?data.words:[]).filter(word=>books.has(word.page)).map(word=>({
    term:word.term,en:word.en,sentence:word.sentence,page:word.page,title:books.get(word.page).title,created:books.get(word.page).created,
    uses:word.uses.filter(id=>books.has(id)).map(id=>({id,title:books.get(id).title,created:books.get(id).created})).sort((a,b)=>a.created-b.created)}))
    .sort((a,b)=>b.created-a.created||a.term.localeCompare(b.term));
  const owner=new Map(words.map((word,i)=>[word.page,i])),bridges=[];
  words.forEach((word,i)=>word.uses.forEach(use=>{
    const j=owner.get(use.id);
    if(j!==undefined&&j!==i&&!bridges.some(([a,b])=>(a===i&&b===j)||(a===j&&b===i)))bridges.push([i,j]);
  }));
  return {words,bridges,used:words.filter(word=>word.uses.length).length,asOf:validNamedWords(data)?data.asOf:null};
}

export function rng(seed){
  let a=seed>>>0;
  return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
// Four rows of towers along a void: two near the middle (inner) and two behind them.
const ROWS=[[-1,0],[1,0],[-1,1],[1,1]];
// Where each word stands. Only two things are data: a word that later pages used stands on an
// inner row (its lit rooms face the void), and two joined words face each other. The shape, the
// height and the order of the towers are scenery: an unused word is given the tallest crown.
export function cityLayout(model,seed=4){
  const {words,bridges}=model,count=words.length,random=rng(seed),between=(a,b)=>a+(b-a)*random();
  const slotOf=new Map(),taken=new Set(),place=(word,slot)=>{slotOf.set(word,slot);taken.add(slot)};
  const facing=[];for(let k=4;k+1<count;k+=4)facing.push([k,k+1]);
  const pairs=[];
  for(const [a,b] of bridges){
    if(slotOf.has(a)||slotOf.has(b))continue;
    const pair=facing.find(([l,r])=>!taken.has(l)&&!taken.has(r));
    if(!pair)break;
    place(a,pair[0]);place(b,pair[1]);pairs.push([a,b]);
  }
  const inner=[];for(let k=1;k<count;k++)if(k%4<2)inner.push(k);
  for(let i=0;i<count;i++){
    if(slotOf.has(i)||!words[i].uses.length)continue;
    const slot=inner.find(k=>!taken.has(k));
    if(slot!==undefined)place(i,slot);
  }
  let next=0;
  for(let i=0;i<count;i++){
    if(slotOf.has(i))continue;
    while(taken.has(next))next++;
    place(i,next);
  }
  const bySlot=[...slotOf].sort((a,b)=>a[1]-b[1]),joined=new Set(pairs.flat());
  const depth=ROWS.map((_,r)=>330+90*r),towers=new Array(count);
  for(const [i,slot] of bySlot){
    const [side,row]=ROWS[slot%4],w=between(60,104),deep=between(56,96),z0=depth[slot%4];
    depth[slot%4]=z0+deep+between(60,150);
    // The void is wide and widens with depth: the open air between the towers is part of the picture.
    const gap=row===0?between(150,230)+z0*.07:between(380,640)+z0*.07;
    const silent=!words[i].uses.length,steps=silent?4+Math.floor(random()*3):2+Math.floor(random()*2);
    let top=joined.has(i)?between(95,120):silent?between(-50,130)+(row?110:0):between(30,110);
    const shape=[[top,0]],rise=between(55,95);
    for(let k=0;k<steps;k++){top+=rise*Math.pow(.9,k)*between(.8,1.2);shape.push([top,between(.12,.19)])}
    if(silent)shape.push([top+between(90,170),.32]);
    towers[i]={index:i,side,row,x0:side>0?gap:-gap-w,x1:side>0?gap+w:-gap,z0,z1:z0+deep,shape,tone:between(.94,1.1),seed:Math.floor(random()*2**30)};
  }
  // A corridor joins the two shafts a little under the lower of their tops.
  const corridors=pairs.map(([a,b])=>{
    const [l,r]=towers[a].x0<towers[b].x0?[towers[a],towers[b]]:[towers[b],towers[a]];
    return {pair:[a,b],x0:l.x1,x1:r.x0,z0:l.z0+20,z1:r.z0+20,y:Math.min(l.shape[0][0],r.shape[0][0])-24};
  });
  return {towers,corridors};
}

// The view: no tilt, so every vertical stays vertical. Lengths are in CSS pixels of the stage.
export function viewOf(width,height){
  const tall=height>width;
  return {W:width,H:height,tall,F:(tall?1.25:.72)*width,CX:width*(tall?.5:.48),CY:height*(tall?.7:.68)};
}
// Where the viewer stands to read one tower: in front of it, with the top of its shaft in the
// upper part of the stage, far enough to the side that its wall toward the void can be seen.
export function nearPose(tower,view){
  const d=view.tall?250:210,middle=(tower.x0+tower.x1)/2;
  const aside=(view.tall?.12:.34)*view.W*d/view.F*tower.side;       // a left tower sits left of the middle
  return {x:middle-aside,y:tower.shape[0][0]-d*(view.tall?.56:.44)*view.H/view.F,z:tower.z0-d};
}
// Mist: more with distance, and it lies in the void below. y is the height above the standing
// place at rest, z the distance from the viewer. 0 clear, 1 gone.
export function mist(y,z){
  const far=1-Math.exp(-Math.max(0,z)/1250),low=Math.pow(Math.max(0,Math.min(1,(-y-60)/560)),1.15);
  return Math.max(0,Math.min(1,far+low*(1-far)));
}
const day=new Intl.DateTimeFormat('ja-JP',{month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'});
export function namedOn(seconds){
  const parts=Object.fromEntries(day.formatToParts(new Date(seconds*1000)).map(part=>[part.type,part.value]));
  return parts.month+'月'+parts.day+'日に名づけた';
}
export const usedSince=word=>word.uses.length?'そのあと '+word.uses.length+' ページがこの言葉を使った':'そのあと、この言葉を使ったページはない';
// What the shelf says before the pack is added: with no named word there is nothing to build.
export const amount=model=>model.words.length?null:{state:'none',text:headline(model)};
export const headline=model=>model.words.length?'名づけた言葉は '+model.words.length+'。そのあと使われたのは '+model.used+'。':'名づけた言葉は、まだ見つかっていません。';
