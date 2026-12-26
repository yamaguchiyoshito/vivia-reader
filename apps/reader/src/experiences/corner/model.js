// 角 (prototype): a walk through tangled alleys to a lit wall (DESIGN.md, 角). This module is
// pure: which sentences can wait on the wall, how one is set in columns, where the wall lies in
// a frame, and how far a step goes. The picture itself is a set of frames rendered ahead.
export const CORNER_SPEC=Object.freeze({
  // The wall, in metres, as the frames were rendered. The lit rectangle a sentence may use.
  wall:Object.freeze({left:3.6,right:4.9,top:2.5,bottom:.4}),
  // Vertical setting: character size and pitch in metres, columns from the right.
  type:Object.freeze({size:.135,pitch:.165,top:2.36,column:.3,first:3.95,perColumn:11,columns:3}),
  // A sentence shorter than this says too little; longer does not fit the wall.
  length:Object.freeze({min:6,max:33}),
  // One alley in this many has someone's sentence at its end. The others end at a lit, bare wall.
  meet:.4,
  // One wheel notch, key press or 100px of drag walks this share of the alley.
  step:Object.freeze({wheel:.045,key:.05,drag:.0016,ease:.16}),
});

const ADDRESS=/あなた|きみ|おまえ|お前|君(?=[はがにをのもと、。]|$)/;
const ASKS=/[？?]$/;
// Quoted lines, song lines broken by spaces, labels, links, code and Latin words (they do not
// stand upright in a column) are someone else's layout,
// not a sentence said to the reader.
const NOT_A_SENTENCE=/[>＞`#:：\s　]|[A-Za-z]{2}|^[「『（(“"']/;

export function sentences(excerpt){
  return String(excerpt??'').split(/(?<=[。？?！!])/).map(part=>part.trim()).filter(Boolean);
}
// The sentences that can wait on the wall: said to someone (あなた, 君) or asked of someone.
export function voices(books,spec=CORNER_SPEC){
  const found=[],seen=new Set();
  for(const book of books??[]){
    const excerpt=String(book?.excerpt??'').trim();
    if(!book?.id||!book?.title||!excerpt||/^[>＞]/.test(excerpt))continue;
    for(const text of sentences(excerpt)){
      const length=[...text].length;
      if(length<spec.length.min||length>spec.length.max||NOT_A_SENTENCE.test(text))continue;
      if(!ADDRESS.test(text)&&!ASKS.test(text))continue;
      if(seen.has(text))continue;
      seen.add(text);found.push(Object.freeze({id:book.id,title:book.title,text}));
    }
  }
  return found;
}
const NO_HEAD=new Set([...'。、？！?!」』）)']);
// Columns of at most perColumn characters, read from the right. A column never begins with a
// closing mark: it stays with the column before.
export function columns(text,spec=CORNER_SPEC){
  const chars=[...text],per=spec.type.perColumn,out=[];
  let i=0;
  while(i<chars.length){
    let end=Math.min(chars.length,i+per);
    if(end<chars.length&&NO_HEAD.has(chars[end]))end++;
    out.push(chars.slice(i,end));i=end;
  }
  return out;
}
// Where each character sits on the wall, in metres. Null when the sentence does not fit.
export function setting(text,spec=CORNER_SPEC){
  const cols=columns(text,spec),t=spec.type;
  if(!cols.length||cols.length>t.columns)return null;
  const marks=[];
  cols.forEach((col,c)=>{
    const x=t.first+(cols.length-1-c)*t.column;
    col.forEach((char,r)=>marks.push({char,x,y:t.top-r*t.pitch}));
  });
  const bottom=Math.min(...marks.map(m=>m.y))-t.size;
  if(bottom<spec.wall.bottom||Math.max(...marks.map(m=>m.x))+t.size/2>spec.wall.right)return null;
  return marks;
}
// A small seeded generator, so that a walk can be repeated in a test.
export function rng(seed){
  let a=seed>>>0;
  return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}
// Who waits at the end of the next alley: a sentence, or nobody. A sentence already met is not
// offered again until all have been.
export function nextMeeting(list,met,random,spec=CORNER_SPEC,{certain=false}={}){
  const fit=list.filter(voice=>setting(voice.text,spec));
  if(!fit.length||(!certain&&random()>=spec.meet))return null;
  let left=fit.filter(voice=>!met.has(voice.text));
  if(!left.length){met.clear();left=fit}
  const voice=left[Math.floor(random()*left.length)%left.length];
  met.add(voice.text);
  return voice;
}
export const clamp=(value,low=0,high=1)=>Math.max(low,Math.min(high,value));
// Progress 0..1 to a frame, held back to the frames that have arrived.
export function frameAt(progress,count,ready=count){
  return Math.max(0,Math.min(Math.round(clamp(progress)*(count-1)),ready-1,count-1));
}
// The picture covers the stage: scale and offset of a w×h frame in a W×H stage.
export function cover(w,h,W,H,focusX=.5){
  const scale=Math.max(W/w,H/h),dw=w*scale,dh=h*scale;
  return {scale,dx:(W-dw)*clamp(focusX),dy:(H-dh)/2,dw,dh};
}
// The wall rectangle of one frame as a canvas transform for a wall drawn at `ppm` pixels per metre.
// o, x, y are where the wall's top left, top right and bottom left fall in the frame (0..1).
export function wallTransform(record,fit,ppm,spec=CORNER_SPEC){
  if(!record?.o||!record.x||!record.y)return null;
  const at=([u,v])=>[fit.dx+u*fit.dw,fit.dy+v*fit.dh],o=at(record.o),x=at(record.x),y=at(record.y);
  const w=(spec.wall.right-spec.wall.left)*ppm,h=(spec.wall.top-spec.wall.bottom)*ppm;
  return [(x[0]-o[0])/w,(x[1]-o[1])/w,(y[0]-o[0])/h,(y[1]-o[1])/h,o[0],o[1]];
}
// How much of the wall's sentence area a frame shows, 0..1.
export function wallShown(record){
  if(!record?.v?.length)return 0;
  let seen=0,all=0;
  for(const row of record.v)for(const cell of row){all++;if(cell==='1')seen++}
  return all?seen/all:0;
}
