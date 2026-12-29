// 全字 (#zenji): every character written is one pixel, in the order the pages were made; every
// page made is one strike on the edge that is being written. Pure: no DOM, no clock, no sound.
//
// It reads the record book alone (required tier and `days`): when a page was made, how many
// characters it holds, how long its title is, and how many of its lines were written on a later
// day. It never knows what a character says.
export const DAY=86400,POUR=.7,GLOW=.9;
// Tones of a character: 1 the title, 2 the body, 3 written on a later day.
export const TONE={ground:0,title:1,body:2,later:3};
const jstDay=seconds=>Math.floor((seconds+9*3600)/DAY);

export function surfaceModel(book){
  const pages=book.pages.filter(page=>page.chars>0).map(page=>{
    const later=page.days.reduce((n,[day,lines])=>n+(day>0?lines:0),0);
    return {id:page.id,title:page.title,created:page.created,chars:page.chars,head:Math.min([...page.title].length,page.chars),
      // Where in a page the later lines stand is not in the book: they are put at its end.
      later:later?Math.min(page.chars,Math.round(page.chars*later/page.lines)):0,
      // For the sound alone: characters to a line, and how many times the book's words stand in it.
      line:page.chars/Math.max(1,page.lines),said:(page.words??'').length};
  }).sort((a,b)=>a.created-b.created||(a.id<b.id?-1:1));
  const start=new Float64Array(pages.length+1),made=new Float64Array(pages.length);
  pages.forEach((page,i)=>{start[i+1]=start[i]+page.chars;made[i]=page.created});
  const total=start[pages.length],first=pages.length?made[0]:book.asOf,last=pages.length?made[pages.length-1]:book.asOf;
  return {pages,start,made,total,first,last,asOf:book.asOf,firstDay:jstDay(first),days:Math.max(1,jstDay(last)-jstDay(first)+1),
    laterPages:pages.reduce((n,page)=>n+(page.later>0),0)};
}

// The surface is as many pixels as there are characters, in the proportions of the stage.
export function gridFor(total,width,height){
  const cols=Math.max(8,Math.round(Math.sqrt(Math.max(1,total)*width/height))),rows=Math.max(1,Math.ceil(total/cols));
  return {cols,rows,scale:width/cols};
}

export function toneAt(page,k){return k<page.head?TONE.title:k>=page.chars-page.later?TONE.later:TONE.body}

// How many pages are made by `time`, and how many characters of page `i` are out: a page comes
// out fast and settles slowly over POUR seconds of the screen (`speed` record seconds a second).
export function pagesMade(model,time){
  let lo=0,hi=model.pages.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(model.made[mid]<=time)lo=mid+1;else hi=mid}
  return lo;
}
export function poured(page,time,speed){
  const u=(time-page.created)/(POUR*speed);
  return u<=0?0:u>=1?page.chars:Math.min(page.chars,Math.floor(page.chars*(1-(1-u)**3)));
}
// The characters out at `time`, all pages together.
export function writtenAt(model,time,speed){
  const made=pagesMade(model,time);let n=0,i=made-1;
  for(;i>=0&&time-model.pages[i].created<POUR*speed;i--)n+=poured(model.pages[i],time,speed);
  return n+model.start[i+1];
}
export function pageAt(model,index){
  if(index<0||index>=model.total)return -1;
  let lo=0,hi=model.pages.length-1;
  while(lo<hi){const mid=(lo+hi+1)>>1;if(model.start[mid]<=index)lo=mid;else hi=mid-1}
  return lo;
}

// The edge being written, as a heavy liquid: a damped wave with a pull back to rest. A strike
// pushes for `PUSH` seconds, so that nothing starts or stops at once. Heights are in units where
// one strike alone peaks near `LONE`; the screen bends them with tanh.
export const PUSH=.4,LONE=.8;
export function createSea(points,{speed,spread,decay,pull=3.2}){
  const h=new Float64Array(points),v=new Float64Array(points),force=new Float64Array(points),pushes=[];
  const reach=Math.ceil(spread*3),kernel=new Float64Array(reach*2+1);
  for(let i=-reach;i<=reach;i++)kernel[i+reach]=Math.exp(-((i/spread)**2));
  let gain=1,clock=0;
  function step(dt){
    const n=Math.max(1,Math.ceil(speed*dt/.7)),ds=dt/n;
    for(let q=0;q<n;q++){
      clock+=ds;force.fill(0);
      for(let k=pushes.length-1;k>=0;k--){
        const age=clock-pushes[k].t;
        if(age>=PUSH){pushes.splice(k,1);continue}
        const push=Math.sin(Math.PI*age/PUSH)**2*pushes[k].weight,centre=pushes[k].x;
        for(let i=Math.max(0,centre-reach),end=Math.min(points-1,centre+reach);i<=end;i++)force[i]+=push*kernel[i-centre+reach];
      }
      let leftH=h[0],leftV=v[0];
      for(let i=0;i<points;i++){
        const rightH=i+1<points?h[i+1]:h[i],rightV=i+1<points?v[i+1]:v[i],hi=h[i],vi=v[i];
        const lap=leftH+rightH-2*hi,soft=leftV+rightV-2*vi;
        force[i]=vi+ds*(speed*speed*lap-pull*hi-2/decay*vi+.012/ds*soft+force[i]*gain*60);
        leftH=hi;leftV=vi;
      }
      for(let i=0;i<points;i++){v[i]=force[i];h[i]+=ds*v[i]}
    }
  }
  const sea={h,points,
    strike(x,weight=1){pushes.push({x:Math.max(0,Math.min(points-1,Math.round(x))),t:clock,weight})},
    step,
    still(){let most=0;for(let i=0;i<points;i++)most=Math.max(most,Math.abs(h[i]),Math.abs(v[i])*.2);return most<.004&&!pushes.length},
    rest(){h.fill(0);v.fill(0);pushes.length=0}};
  // One strike alone is measured once, so that speed and spread can be tuned without retuning height.
  sea.strike(points>>1);let peak=0;
  for(let i=0;i<72;i++){step(1/60);for(let k=0;k<points;k++)peak=Math.max(peak,Math.abs(h[k]))}
  gain=LONE/Math.max(peak,1e-9);sea.rest();clock=0;
  return sea;
}

// How much the strikes run together: each adds one, and the sum falls away over `hold` seconds.
// A strike sounds softer the more there are; the held tone swells instead.
export function createRun(hold=1.2){
  let value=0;
  return {add(n=1){value+=n},step(dt){value*=Math.exp(-dt/hold)},get value(){return value},rest(){value=0},
    strike(){return .5/(1+value/3)},held(){return Math.tanh(value/14)}};
}

// A page's pitch: the longer the page, the lower. Six notes, each a fourth above the last, from A
// (ymgc on 2026-12-28: 「4度にしてみませんか？」). Stacked fourths have no third, so no chord of them
// is major or minor and none asks to resolve. Notes ring together, and two tones a quarter of a
// critical band apart are the roughest pair there is (about 25 Hz near 220 Hz); a fourth is never
// nearer than seven tenths of a band here.
export const NOTES=[0,5,10,15,20,25].map(step=>220*2**(step/12));
export function pitches(model){
  const sorted=model.pages.map(page=>page.chars).sort((a,b)=>a-b),cuts=[];
  for(let i=1;i<NOTES.length;i++)cuts.push(sorted[Math.min(sorted.length-1,Math.floor(sorted.length*i/NOTES.length))]??0);
  return chars=>{let k=0;while(k<cuts.length&&chars>cuts[k])k++;return NOTES[NOTES.length-1-k]};
}

export function dayLabel(seconds){
  const d=new Date((seconds+9*3600)*1000);
  return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
}
export function clockLabel(seconds){
  const d=new Date((seconds+9*3600)*1000);
  return String(d.getUTCMonth()+1).padStart(2,'0')+'/'+String(d.getUTCDate()).padStart(2,'0')+' '+String(d.getUTCHours()).padStart(2,'0')+':'+String(d.getUTCMinutes()).padStart(2,'0');
}

// What else of the record a note carries, each from a different column of the book, so that the
// sound is not one thing said 1,420 times (ymgc on 2026-12-29: 「今はまだ単相的である。データを元に表現
// できることを探す」).
// - length: characters to a line. A page of short lines (a list) is a short note, a page of long
//   lines (prose) a long one. From 0.4 to 1.8 of the plain length, between LINE[0] and LINE[1].
// - thick: how often the book's words stand in the page. None is one tone, some two, many three,
//   each a fourth above the last.
// - far: the silence before the page. After SILENCE[0] seconds the room opens, fully at SILENCE[1]:
//   the first note after a long pause carries further than a note in a run.
export const LINE=[10,44],SAID=[1,10],SILENCE=[600,3600];
export function shapeOf(page,gap){
  const between=(value,[low,high])=>Math.max(0,Math.min(1,Math.log(Math.max(value,1e-9)/low)/Math.log(high/low)));
  return {back:page.later>0,length:.4*(1.8/.4)**between(page.line,LINE),thick:page.said>=SAID[1]?3:page.said>=SAID[0]?2:1,far:between(gap,SILENCE)};
}
// The held tone's root: the quarter of the day (Japan time) the writing is in. Steps of a fourth
// from A: night A, morning D, afternoon G (below), evening C. The six notes are those same
// fourths, so the notes do not change and what they mean against the root does.
export const ROOTS=[0,5,-2,3];
export function rootAt(seconds){return ROOTS[Math.floor(((seconds+9*3600)%DAY+DAY)%DAY/(DAY/4))]}

// The beat: the record's own clock, heard faintly (ymgc on 2026-12-29: 「リズム感じる環境音も入れたい。
// 微かに」). A beat falls on every quarter of an hour of Japan time when a day takes a minute
// (0.6 s apart), and on every quarter of a day when the whole span does. The clock is even, so
// it is a rhythm; four beats make a bar, and BAR is how strong each is. What the record gives a
// beat is its colour: `bright` is how many pages were made in the stretch the beat opens, none
// dull and BUSY or more clear. `beatAt` gives the beat that `time` is in.
export const BAR=[1,.35,.6,.35],BUSY=20;
export function beatAt(model,time,slot){
  const index=Math.floor((time+9*3600)/slot),from=index*slot-9*3600,made=pagesMade(model,from+slot)-pagesMade(model,from);
  return {index,weight:BAR[((index%4)+4)%4],bright:Math.min(1,Math.log1p(made)/Math.log1p(BUSY))};
}
