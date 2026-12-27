// Pure data contract. Title/excerpt matching is not a historical full-body search.
export const W=960,H=640,DAY=86400000;
export const normalize=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('ja');
const day=t=>new Date(t*1000+9*3600000).toISOString().slice(0,10);
export const MODES=[
 {id:'layers',label:'積層',desc:'不均一な文字と多色のインクを乗算積層。'},
 {id:'flow',label:'流脈',desc:'曲線場に沿う伸長・湾曲した文字の帯。'},
 {id:'veil',label:'透過',desc:'7日ごとの半透明紙とインクの重なり。'},
 {id:'erosion',label:'侵食',desc:'積層と同じ配置。時間で顔料が退色・剥落する。'}
];
export const SUGGESTIONS=['認識','時間','構造','生成','空間','理解','関心'];
export function traceModel(shelf,named,unnamed,catalog){
 const seen=new Set(),books=[];
 for(const b of shelf){
  if(!b||typeof b.id!=='string'||seen.has(b.id)||typeof b.title!=='string'||!Number.isFinite(b.created)||b.created<=0)continue;
  // Avoid invalid dates even when a malformed snapshot passes the array shape check.
  if(!Number.isFinite(new Date(b.created*1000+9*3600000).getTime()))continue;
  seen.add(b.id);books.push({...b,date:day(b.created),t:normalize(b.title),e:normalize(b.excerpt)});
 }
 books.sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
 // Calendar dates are bounded by the actual known creation days. No synthetic records.
 const dates=[...new Set(books.map(b=>b.date))],di=new Map(dates.map((d,i)=>[d,i]));
 for(const b of books)b.di=di.get(b.date);
 const candidates=[...new Set([...SUGGESTIONS,...(named?.words??[]).map(w=>w.term),...(unnamed?.words??[]).map(w=>w.term)].filter(v=>typeof v==='string'&&v.trim()))];
 return {books,dates,candidates,reviewed:new Set(catalog.map(b=>b.id)),excluded:shelf.length-books.length};
}
export function getHits(books,term){
 const key=normalize(term).trim();if(!key)return [];
 return books.flatMap(b=>{
  const title=b.t.includes(key),excerpt=b.e.includes(key);
  return title||excerpt?[{...b,source:title?'title':'excerpt',both:title&&excerpt,occ:b.t.split(key).length-1+b.e.split(key).length-1}]:[];
 });
}
export function daysBetween(a,b){return Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/DAY))}
export function hash(s){let h=2166136261;for(const c of s){h=Math.imul(h^c.codePointAt(0),16777619)}return h>>>0}
export function rng(seed){return()=>{seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}}
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

const INKS=[
 [23,55,62], [28,101,94], [38,76,116], [178,60,42],
 [184,126,39], [87,55,98], [53,71,63]
];
export const mix=(a,b,t)=>a+(b-a)*t;
export function noise2(x,y,seed){
 let h=(Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^seed)|0;
 h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;
}
export function field(x,y,seed){
 const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
 const tx=fx*fx*(3-2*fx),ty=fy*fy*(3-2*fy);
 return mix(mix(noise2(ix,iy,seed),noise2(ix+1,iy,seed),tx),
            mix(noise2(ix,iy+1,seed),noise2(ix+1,iy+1,seed),tx),ty);
}
export function shape(b,mode,term,dayIndex,dates){
 const seed=hash(normalize(term)+'|'+b.id),r=rng(seed);
 const u=r(),v=r(),a=r(),q=r(),p=r(),s=r(),g=r(),z=r(),k=r();
 const len=Math.max(1,Array.from(term).length);
 const maxSize=Math.min(150,380/Math.max(1,len*.88));
 let fs=clamp(25+85*Math.pow(q,1.55)+(z>.965?32:0),7,maxSize);
 let x,y,rot,alpha=.56+.40*p,plate=null;
 let stretch=.74+g*.65,squash=.74+k*.53,slant=(z-.5)*.43,bow=(a-.5)*.18;
 const type=mode==='erosion'?'layers':mode;
 if(type==='flow'){
  const lane=Math.floor(v*7),t=.055+.89*u,amp=28+lane*9,phase=lane*.47;
  const wave=t*Math.PI*2*1.06+phase;
  x=45+t*870;
  y=106+lane*73+amp*Math.sin(wave)+(g-.5)*42;
  const dx=amp*(Math.PI*2*1.06)/870*Math.cos(wave);
  rot=Math.atan(dx)+(a-.5)*.23;fs*=.86;stretch*=1.24;squash*=.78;bow=.18*Math.sin(wave);
  alpha=.67+.30*p;
 }else if(type==='veil'){
  const i=Math.floor(Date.parse(b.date)/DAY/7),rr=rng(hash('plate|'+term+'|'+i));
  const cx=240+(i%3)*220+(rr()-.5)*100;
  const cy=210+((i*2)%3)*110+(rr()-.5)*100;
  const ar=(rr()-.5)*.52,pw=530+rr()*65,ph=270+rr()*72;
  plate={i,cx,cy,ar,pw,ph,seed:hash('paper|'+term+'|'+i)};
  const lx=(u-.5)*(pw-46),ly=(v-.5)*(ph-40);
  x=cx+lx*Math.cos(ar)-ly*Math.sin(ar);y=cy+lx*Math.sin(ar)+ly*Math.cos(ar);
  rot=ar+(a-.5)*.23;fs*=.83;stretch*=1.03;alpha=.73+.26*p;
 }else{
  // Seeded weighted fields, sparse edges and highly variable scale create a non-grid impression.
  const centers=[[230,188],[590,166],[392,395],[735,420],[130,490]];
  const c=Math.min(4,Math.floor(g*5)),[cx,cy]=centers[c];
  const r1=Math.sqrt(-2*Math.log(Math.max(.025,u))),angle=2*Math.PI*v;
  x=clamp(cx+Math.cos(angle)*r1*132,40,W-40);
  y=clamp(cy+Math.sin(angle)*r1*104,32,H-32);
  rot=(a-.5)*.72+(c%2?.11:-.08);
  if(z>.9){fs*=1.13;rot*=.55}
 }
 // No count expansion: every mark still corresponds to exactly one article.
 const pigment=INKS[b.source==='title'?Math.floor(s*4):Math.min(INKS.length-1,1+Math.floor(s*6))];
 const age=daysBetween(b.date,dates[dayIndex]);
 const erosion=mode==='erosion'?Math.min(6,Math.floor(age/4)):0;
 if(mode==='erosion')alpha*=.28+.72*Math.exp(-age/19);
 return {id:b.id,b,x,y,rot,fs,alpha,pigment,plate,seed,stretch,squash,slant,bow,erosion,type};
}

