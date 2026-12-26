// ホーム (prototype): the timetable of the platform (DESIGN.md, ホーム).
// A train is one sitting: the pages written in a row. The departure is the clock time the
// sitting began, with the date taken away. One window is one page. Pure functions, no DOM.
const freeze=Object.freeze;
export const PLATFORM_SPEC=freeze({
  gapSeconds:1800,      // thirty minutes without a new page ends the sitting
  bulkDay:100,          // a day with this many new pages is left out of the timetable
  car:freeze({windows:7,slots:9,pitch:1.55,nose:2.0}),
  maxWindows:64,        // the windows the picture can hold; the count in words stays true
  arrive:freeze({base:7,perMinute:.6,min:7,max:16}),
  age:freeze({floor:.3,span:.7}),
  time:freeze({wait:5,doorDelay:.6,door:1.2,stand:20,leave:10,settle:1.3}),
  narrowShort:3.0,      // metres a one-door train stops further in, in a narrow view
  lastTrainGap:120      // minutes with no departure that make a last and a first train
});
const S=PLATFORM_SPEC;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pad=n=>String(n).padStart(2,'0');
export const clockLabel=minutes=>pad(Math.floor(minutes/60)%24)+':'+pad(Math.floor(minutes)%60);
// The viewer's own clock: where the reader is, 19:14 is 19:14.
export const localZone=seconds=>-new Date(seconds*1000).getTimezoneOffset();
function localParts(seconds,zone){
  const d=new Date((seconds+zone(seconds)*60)*1000);
  return {day:d.getUTCFullYear()*10000+(d.getUTCMonth()+1)*100+d.getUTCDate(),month:d.getUTCMonth()+1,date:d.getUTCDate(),
    minutes:d.getUTCHours()*60+d.getUTCMinutes()+d.getUTCSeconds()/60};
}
const median=xs=>{if(!xs.length)return 0;const s=[...xs].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};

// The sittings, oldest first. A page with no sentence yet (an empty excerpt) keeps its window dark.
export function sittings(books,{zone=localZone,gapSeconds=S.gapSeconds,bulkDay=S.bulkDay}={}){
  const pages=(Array.isArray(books)?books:[]).filter(b=>b&&typeof b.title==='string'&&Number.isFinite(b.created))
    .map(b=>({id:b.id,title:b.title,created:b.created,lit:Boolean(b.excerpt&&String(b.excerpt).trim()),at:localParts(b.created,zone)}))
    .sort((a,b)=>a.created-b.created||String(a.id).localeCompare(String(b.id)));
  if(!pages.length)return [];
  const perDay=new Map();for(const p of pages)perDay.set(p.at.day,(perDay.get(p.at.day)??0)+1);
  const kept=pages.filter(p=>perDay.get(p.at.day)<bulkDay);
  if(!kept.length)return [];
  const oldest=kept[0].created,newest=kept.at(-1).created,span=Math.max(1,newest-oldest);
  const out=[];let run=[];
  const close=()=>{
    if(!run.length)return;
    const first=run[0],last=run.at(-1),gaps=run.slice(1).map((p,i)=>(p.created-run[i].created)/60);
    out.push(freeze({start:first.created,end:last.created,clock:first.at.minutes,endClock:last.at.minutes,month:first.at.month,date:first.at.date,
      pages:freeze(run.map(p=>freeze({id:p.id,title:p.title,created:p.created,clock:p.at.minutes,lit:p.lit}))),
      from:first.title,to:last.title,pace:median(gaps),age:S.age.floor+S.age.span*(newest-first.created)/span}));
    run=[];
  };
  for(const p of kept){if(run.length&&p.created-run.at(-1).created>=gapSeconds)close();run.push(p)}
  close();
  return out;
}
// The timetable: every sitting in the order of the clock, whatever the day.
export function timetable(list){
  const rows=[...list].sort((a,b)=>a.clock-b.clock||a.start-b.start);
  if(rows.length<2)return rows.map(row=>({...row,tag:''}));
  let widest=-1,after=0;
  rows.forEach((row,i)=>{const next=rows[(i+1)%rows.length],gap=(next.clock-row.clock+1440)%1440||(i+1===rows.length?1440:0);
    if(gap>widest){widest=gap;after=i}});
  const lastIndex=widest>=S.lastTrainGap?after:-1,firstIndex=lastIndex<0?-1:(lastIndex+1)%rows.length;
  return rows.map((row,i)=>({...row,tag:i===lastIndex?'終電':i===firstIndex?'始発':''}));
}
// The first departure at or after a clock time; after the last one, the first of the day.
export function nextDeparture(rows,minutes){
  if(!rows.length)return -1;
  const i=rows.findIndex(row=>row.clock>=minutes);
  return i<0?0:i;
}
// One car is nine slots: door, three windows, door, four windows. The last car holds the rest.
export function formation(pages){
  const n=clamp(Math.floor(pages),1,S.maxWindows),{windows,slots,pitch,nose}=S.car;
  const full=Math.floor(n/windows),rest=n-full*windows,total=full*slots+(rest?rest+(rest>3?2:1):0);
  return {windows:n,cars:full+(rest?1:0),slots:total,length:total*pitch+nose};
}
// The slot of a page's window, counted from the head of the train.
export function slotOf(page){
  const {windows,slots}=S.car,car=Math.floor(page/windows),k=page%windows;
  return car*slots+(k<3?k+1:k+2);
}
// Which windows are dark, as four numbers of sixteen bits (a shader has no long integers).
export function darkWindows(pages){
  const words=[0,0,0,0];
  pages.slice(0,S.maxWindows).forEach((p,i)=>{if(!p.lit)words[i>>4]+=2**(i&15)});
  return words;
}
// A sitting whose pages came slowly comes in slowly.
export const arrivalSeconds=pace=>clamp(S.arrive.base+pace*S.arrive.perMinute,S.arrive.min,S.arrive.max);
// The times of one visit of a train, in seconds from the moment it is announced.
export function timeline(arrive,stand=S.time.stand){
  const a0=S.time.wait,a1=a0+arrive,s1=a1+stand;
  return {a0,a1,s1,end:s1+S.time.leave};
}
// Where the head stops. A train of up to three pages has one door, at its head: in a narrow view
// it stops further in, so that the open door is in sight.
export const stopAt=(narrow,slots)=>narrow?.6-(slots<=4?S.narrowShort:0):1.4;
// Where the head of the train is; null while it is out of sight.
export function headAt(t,line,stop){
  if(t<line.a0||t>=line.end)return null;
  if(t<line.a1){const s=(t-line.a0)/(line.a1-line.a0);return stop-210*(1-s)**2.4}
  if(t<line.s1)return stop;
  const s=t-line.s1;return stop+.55*s*s;
}
const smooth=v=>{const x=clamp(v,0,1);return x*x*(3-2*x)};
export const doorAt=(t,line)=>smooth(Math.min((t-line.a1-S.time.doorDelay)/S.time.door,(line.s1-.5-t)/S.time.door));
export const settleAt=(t,line)=>-.03*Math.sin(Math.PI*clamp((t-line.a1+.25)/S.time.settle,0,1));
// Whether the picture changes at t: nothing is drawn again while it does not.
export function movingAt(t,line){
  return (t>=line.a0&&t<line.a1+S.time.doorDelay+S.time.door+.1)||(t>=line.s1-.5-S.time.door-.1&&t<line.end);
}
// The words of the head row and of the slip.
export function wordsFor(row){
  const n=row.pages.length,time=clockLabel(row.clock);
  return {
    time,next:'つぎは '+time+(row.tag?'　'+row.tag:''),
    here:time+'　'+row.month+'月'+row.date+'日'+(n>1?'、ここから '+n+' ページを続けて書いた':'、1 ページだけ書いた'),
    when:n>1?time+' から '+clockLabel(row.endClock)+' まで':time,
    from:row.from,to:n>1?'「'+row.to+'」まで、'+n+' ページ':'この 1 ページだけ'
  };
}
