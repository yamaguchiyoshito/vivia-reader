// 覆字 (#traces, DESIGN.md): the words this library writes most, set down once for every time they
// were written, in the order the pages were made. The writing runs in rows to the foot of the
// surface and begins again at the top, over what is there. Pure: no DOM.
//
// The order of the words comes from the record book (data/record-book.json, ../../data/record-book.js),
// which keeps, for each page, only which of the chosen words it writes and in what order: never a
// sentence or a body.
export const WORD_COUNT=16,DAY=86400;
const HAN='一-龥々';
const alone=new RegExp('(?<!['+HAN+'])['+HAN+']{2}(?!['+HAN+'])','gu');
export const normalize=text=>String(text??'').normalize('NFKC');
const occurrences=(text,word)=>{let n=0,i=-1;while((i=text.indexOf(word,i+1))>=0)n++;return n};

// A word is a candidate when it stands by itself as two kanji somewhere; it is ranked by every
// time it is written, also inside a longer word (認識 in 再認識). No list of words is kept by hand.
export function chooseWords(texts,count=WORD_COUNT){
  const seen=new Map();
  for(const text of texts)for(const [word] of text.matchAll(alone))seen.set(word,(seen.get(word)??0)+1);
  const pool=[...seen].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,count*4).map(([word])=>word);
  return pool.map(word=>[word,texts.reduce((n,text)=>n+occurrences(text,word),0)])
    .sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,count).map(([word])=>word);
}
const DIGITS='0123456789abcdefghijklmnopqrstuvwxyz';
// pages: [{id,text}] → the index. A page that writes none of the words is left out.
export function buildWordWrites(pages,asOf,count=WORD_COUNT){
  if(count<1||count>DIGITS.length)throw RangeError('word count');
  const texts=pages.map(page=>normalize(page.text)),words=chooseWords(texts,count);
  if(!words.length)return {schemaVersion:1,asOf,words:[],pages:[]};
  const find=new RegExp(words.join('|'),'gu'),index=new Map(words.map((word,i)=>[word,DIGITS[i]]));
  const out=[];
  pages.forEach((page,i)=>{
    const order=[...texts[i].matchAll(find)].map(([word])=>index.get(word)).join('');
    if(order)out.push([page.id,order]);
  });
  return {schemaVersion:1,asOf,words,pages:out};
}
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validWordWrites(x){
  if(!object(x)||x.schemaVersion!==1||!Number.isFinite(x.asOf)||!Array.isArray(x.words)||!Array.isArray(x.pages))return false;
  if(x.words.length>DIGITS.length||new Set(x.words).size!==x.words.length||x.words.some(word=>typeof word!=='string'||!word))return false;
  const allowed=new Set(DIGITS.slice(0,x.words.length)),ids=new Set();
  for(const page of x.pages){
    if(!Array.isArray(page)||page.length!==2||typeof page[0]!=='string'||typeof page[1]!=='string'||!page[1]||ids.has(page[0]))return false;
    ids.add(page[0]);
    for(const digit of page[1])if(!allowed.has(digit))return false;
  }
  return true;
}

const jstDay=seconds=>Math.floor((seconds+9*3600)/DAY);
export const dayLabel=day=>{const d=new Date(day*DAY*1000);return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0')};
// Joins the index with the shelf: the order is the order the pages were made, the day is the day
// (Asia/Tokyo) a page was made. A page no longer on the shelf is left out, not guessed.
export function writingModel(data,shelf,catalog=[]){
  const books=new Map(shelf.filter(book=>book&&typeof book.id==='string'&&Number.isFinite(book.created)&&book.created>0).map(book=>[book.id,book]));
  const pages=data.pages.filter(([id])=>books.has(id)).map(([id,order])=>{
    const book=books.get(id);
    return {id,title:book.title,created:book.created,day:jstDay(book.created),order:[...order].map(digit=>DIGITS.indexOf(digit))};
  }).sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
  const first=pages[0]?.day??0,last=pages.at(-1)?.day??0,days=last-first+1;
  // writes[i] = [word, page]; ends[d] = how many writes there are up to the end of day d.
  const word=[],page=[],ends=new Array(days).fill(0);
  pages.forEach((entry,p)=>{for(const w of entry.order){word.push(w);page.push(p)}ends[entry.day-first]=word.length});
  for(let d=1;d<days;d++)if(!ends[d])ends[d]=ends[d-1];
  return {words:data.words,pages,first,days,word,page,ends,total:word.length,asOf:data.asOf,reviewed:new Set(catalog.map(entry=>entry.id))};
}
// How often a word was written in each seven days from the first day, up to day `upto`.
export function weekly(model,w,upto=model.days-1){
  const weeks=new Array(Math.floor(upto/7)+1).fill(0);
  for(const entry of model.pages){const d=entry.day-model.first;if(d>upto)break;const n=entry.order.reduce((s,x)=>s+(x===w),0);weeks[Math.floor(d/7)]+=n}
  return weeks;
}
// Rising, steady or falling: a word's share of all the writing in the later half of the days
// against its share in the earlier half. Three values and no finer scale.
export const RISE=1.25,FALL=0.8;
export function trends(model,upto=model.days-1){
  const half=Math.floor(upto/2),early=new Array(model.words.length).fill(0),late=early.slice();
  let e=0,l=0;
  for(const entry of model.pages){
    const d=entry.day-model.first;if(d>upto)break;
    for(const w of entry.order){if(d<=half){early[w]++;e++}else{late[w]++;l++}}
  }
  return model.words.map((_,w)=>{
    if(!e||!l||!early[w])return late[w]&&e&&l?1:0;
    const ratio=(late[w]/l)/(early[w]/e);
    return ratio>RISE?1:ratio<FALL?-1:0;
  });
}
export const TREND_LABEL={'1':'増えている言葉','0':'変わらず書いている言葉','-1':'減っている言葉'};

export function rng(seed){return()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
export const moduleFor=width=>Math.round(Math.max(7,Math.min(9,width/150)));
// One continuous writing. Every write keeps its place whatever day is shown: a later day only
// writes further. x, row and wrap say where; ink says how full the brush was (dipped at each page).
export function layout(model,width,height,fs=moduleFor(width)){
  const rowH=fs*1.24,advance=fs*2.06,rows=Math.max(1,Math.floor(height/rowH)),r=rng(11);
  const n=model.total,x=new Float32Array(n),row=new Uint16Array(n),wrap=new Uint16Array(n),ink=new Float32Array(n),jitter=new Float32Array(n*6);
  let pen=fs*.4,line=0,turn=0,lastPage=-1,lastDay=null,brush=1,dip=10,inPage=0;
  for(let i=0;i<n;i++){
    const p=model.page[i];
    if(p!==lastPage){
      const day=model.pages[p].day;
      // A day ends with a breath: one word's width left empty, not a rule.
      pen+=lastDay!==null&&day!==lastDay?advance*.9:lastPage<0?0:advance*.3;
      lastPage=p;lastDay=day;brush=1;dip=8+Math.floor(r()*6);inPage=0;
    }else if(inPage%dip===0)brush=1;
    const w=advance*(.88+r()*.22);
    if(pen+w>width-fs*.2){pen=fs*.3+r()*fs*.5;line++;if(line>=rows){line=0;turn++}}
    x[i]=pen+w/2;row[i]=line;wrap[i]=turn;ink[i]=brush;
    for(let k=0;k<6;k++)jitter[i*6+k]=r();
    brush*=.82+r()*.06;pen+=w;inPage++;
  }
  // How many writes one pass over the surface holds, for the freshness of the newest pass.
  const passes=n?wrap[n-1]+(row[n-1]+1)/rows:0;
  return {width,height,fs,rowH,rows,x,row,wrap,ink,jitter,capacity:n&&passes?n/passes:1};
}
// Time as a position between days: `pos` 1 is the end of the first day, `model.days` the end of
// the last. Between two whole days the writing stands part of the way through the later one.
export function countAt(model,pos){
  const p=Math.max(0,Math.min(model.days,pos)),d=Math.min(model.days-1,Math.floor(p)),before=d?model.ends[d-1]:0;
  return before+(p-d)*((model.ends[d]??before)-before);
}
export function posOf(model,count){
  const n=Math.max(0,Math.min(model.total,count));let d=0;
  while(d<model.days-1&&model.ends[d]<n)d++;
  const before=d?model.ends[d-1]:0,span=model.ends[d]-before;
  return d+(span>0?(n-before)/span:1);
}
// The first write of every row of every pass, with the total at the end, so that a row can be
// handled as one piece.
export function rowStarts(place,total){
  const last=total?place.wrap[total-1]:0,table=new Int32Array((last+1)*place.rows+1).fill(-1);
  for(let i=0;i<total;i++){const k=place.wrap[i]*place.rows+place.row[i];if(table[k]<0)table[k]=i}
  table[table.length-1]=total;
  for(let k=table.length-2;k>=0;k--)if(table[k]<0)table[k]=table[k+1];
  return table;
}
// The front: where the writing stands when `count` writes have been made.
export function front(place,count){
  if(!count)return {wrap:0,row:-1,x:0,passes:0};
  const i=count-1;
  return {wrap:place.wrap[i],row:place.row[i],x:place.x[i],passes:place.wrap[i]+(place.row[i]+1)/place.rows};
}
// What the shelf says before the pack is added. The smallest face the screen is given (a phone
// 320 wide, measured) is the easiest to cover: a record that cannot cover it once covers none.
export const SMALLEST_FACE=Object.freeze([300,464]);
export function amount(model){
  if(!model.total)return {state:'none',text:'よく書く言葉が、まだ見つかっていません。'};
  const place=layout(model,...SMALLEST_FACE);
  return front(place,model.total).passes<1?{state:'thin',text:'面を一回覆うほどには、まだ書かれていません。'}:null;
}
// How many later passes lie over write i.
export function coverOf(place,at,i){
  const behind=at.wrap-place.wrap[i];
  if(behind<=0)return 0;
  const reached=place.row[i]<at.row||(place.row[i]===at.row&&place.x[i]<=at.x);
  return behind-(reached?0:1);
}
export const LAYER=[1,.2,.09,.05];
export const freshness=(place,count,i)=>.2+.8*Math.pow(1-Math.min(1,(count-1-i)/place.capacity),1.6);
export const rowCentre=(place,row,pass)=>place.rowH*(row+.6)+(pass%3)*place.rowH*.3;
export const yOf=(place,i)=>place.rowH*(place.row[i]+.6)+(place.wrap[i]%3)*place.rowH*.3
  +Math.sin(place.x[i]/80+place.row[i]*1.3+place.wrap[i])*place.fs*.1+(place.jitter[i*6]-.5)*place.fs*.12;
// The newest uncovered write under a point of the surface, or -1.
export function pick(place,count,px,py){
  const at=front(place,count);let best=-1,bestD=Infinity;
  for(let i=count-1;i>=0;i--){
    if(at.wrap-place.wrap[i]>1)break;
    if(coverOf(place,at,i))continue;
    const dx=Math.abs(px-place.x[i]),dy=Math.abs(py-yOf(place,i));
    if(dx<=place.fs*1.15&&dy<=place.rowH*.62){const d=dx/place.fs+dy/place.rowH;if(d<bestD){bestD=d;best=i}}
  }
  return best;
}
