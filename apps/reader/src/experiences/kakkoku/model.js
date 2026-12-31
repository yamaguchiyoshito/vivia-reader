// 各刻 (#kakkoku), the numbers only (DESIGN.md, 各刻). Every page has a time of its own: how often
// it was moved, and where it stands in that interval now. Pure: no clock, no chance, no drawing.
// "Moved" is one of three things the record holds: lines written on a later day (record book),
// a link from a page made later (railway; the time is that page's making), and being opened
// (analytics history; whoever opened it). Moments less than an hour apart count once.

export const KAKKOKU_SPEC=Object.freeze({
  merge:3600,          // seconds: moments closer than this are one moment
  asleep:2,            // intervals passed without a move before a page goes dark
  day:1.6,             // seconds on screen for one day of the record
  shortest:1.2,        // an interval is never shown shorter than this many seconds
  near:.05,            // the share of lit pages, longest interval first, that stand near
  middle:.5,           // the share after them that stand in the middle
  scale:[2.4,1,.5],    // size of a fragment near, in the middle, far
  wander:[70,105,60],  // how far it strays from its place, in CSS px at 1440 wide
  gain:[.3,1,.8],      // how bright a layer is
  dust:420             // fragments behind everything that are no page (scenery)
});
const S=KAKKOKU_SPEC,TAU=Math.PI*2;
const norm=title=>String(title??'').toLowerCase().replace(/[\s_]/g,'');
// A number in [0,1) that depends only on the text (FNV-1a, then a mix).
export function hash01(text){
  let h=0x811c9dc5;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)}
  h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;h=Math.imul(h,0x297a2d39);h^=h>>>15;
  return (h>>>0)/4294967296;
}

// One entry per page of the record book, in its order: the moments, the interval, where it stands.
export function kakkokuModel({book,railway,history}){
  const now=book.asOf,pages=book.pages,byId=new Map(pages.map((page,i)=>[page.id,i])),byTitle=new Map(pages.map((page,i)=>[norm(page.title),i]));
  const events=pages.map(page=>page.days.map(([offset])=>({t:offset===0?page.created:(Math.floor(page.created/86400)+offset)*86400+43200,kind:offset===0?'made':'rewritten'})));
  for(const row of railway??[]){
    const from=byId.get(row.id);if(from===undefined)continue;
    for(const link of row.links??[]){
      const to=byTitle.get(norm(typeof link==='string'?link:link?.title));
      if(to!==undefined&&to!==from)events[to].push({t:pages[from].created,kind:'linked',from:pages[from].title});
    }
  }
  for(const row of history??[]){
    const t=Math.floor(Date.parse(row.end)/1000);if(!Number.isFinite(t))continue;
    for(const change of row.changes??[]){const i=byId.get(change.id);if(i!==undefined&&change.delta>0)events[i].push({t,kind:'opened'})}
  }
  const order={made:0,rewritten:1,linked:2,opened:3};
  const list=pages.map((page,i)=>{
    const sorted=events[i].filter(e=>e.t<=now).sort((a,b)=>a.t-b.t||order[a.kind]-order[b.kind]),moments=[];
    for(const event of sorted)if(!moments.length||event.t-moments.at(-1).t>S.merge)moments.push(event);
    const n=moments.length,rest=(now-moments.at(-1).t)/86400;
    const period=n>1?(moments.at(-1).t-moments[0].t)/(n-1)/86400:null;
    return {i,id:page.id,title:page.title,chars:page.chars,moments,rest,period,turn:period?rest/period:null,layer:-1,place:[hash01(page.id+':x'),hash01(page.id+':y')]};
  });
  // Lit: it has an interval and has not let two of them pass. The longest intervals stand near.
  const lit=list.filter(page=>page.period&&page.turn<=S.asleep).sort((a,b)=>b.period-a.period||a.i-b.i);
  const near=Math.max(lit.length?1:0,Math.round(lit.length*S.near)),middle=Math.round(lit.length*S.middle);
  lit.forEach((page,k)=>{page.layer=k<near?0:k<near+middle?1:2});
  return {asOf:now,pages:list,lit,within:lit.filter(page=>page.turn<=1).length,
    once:list.filter(page=>!page.period).length,slept:list.filter(page=>page.period&&page.turn>S.asleep).length};
}

// The intervals between its moments, in seconds on screen: this is the page's own breath.
export function beats(page){
  const out=[];
  for(let k=1;k<page.moments.length;k++)out.push(Math.max(S.shortest,(page.moments[k].t-page.moments[k-1].t)/86400*S.day));
  return out;
}
// How bright it is at `seconds` after the picture opened. At 0 it is where the record says.
export function level(page,seconds,cycle=beats(page)){
  const turn=page.turn,base=turn<=1?1-.5*turn:.5-.42*(turn-1);
  let total=0;for(const beat of cycle)total+=beat;
  let at=(page.rest*S.day+seconds)%total,length=cycle[0];
  for(const beat of cycle){length=beat;if(at<beat)break;at-=beat}
  const u=Math.min(1,at/length),rise=Math.min(.3,.35/length);
  const breath=u<rise?(u/rise)**2*(3-2*u/rise):(1-(u-rise)/(1-rise))**1.6;
  return base*(.25+.75*breath);
}
// Radians a second: how fast it turns and strays. A short interval is fast.
export function tempo(page){return TAU/Math.min(36,Math.max(2.4,page.period*S.day*2))}

// A thin fragment with chipped edges, flat in its own plane: [x0,y0,x1,y1,…].
export function shard(page){
  const id=page.id,n=5+Math.floor(hash01(id+':n')*3),R=5+.42*Math.sqrt(Math.min(page.chars,4000));
  const angles=Array.from({length:n},(_,k)=>hash01(id+':v'+k)*TAU).sort((a,b)=>a-b),long=1+.45*hash01(id+':e');
  const corners=angles.map((a,k)=>{const r=(.6+.6*hash01(id+':r'+k))*R;return [Math.cos(a)*r*long,Math.sin(a)*r/Math.sqrt(long)]});
  const out=[];
  for(let k=0;k<n;k++){
    const [px,py]=corners[k],[qx,qy]=corners[(k+1)%n],ex=qx-px,ey=qy-py;
    for(let j=0;j<4;j++){
      const chip=j===0?0:(hash01(id+':j'+k+'_'+j)-.62)*.22;
      out.push(px+ex*j/4-ey*chip,py+ey*j/4+ex*chip);
    }
  }
  return out;
}
// Constants of one fragment's motion. Which way it turns and strays is scenery, not data.
export function motion(page){
  const id=page.id,h=key=>hash01(id+':'+key);
  return {w:tempo(page),phase:Array.from({length:7},(_,k)=>h('p'+k)*TAU),
    spin:[(h('s0')>.5?1:-1)*(.7+.9*h('a')),(h('s1')>.5?1:-1)*(.6+h('b')),(h('s2')>.5?1:-1)*(.4+.8*h('c'))]};
}
const LIGHT=(()=>{const v=[.32,-.5,.8],l=Math.hypot(...v);return v.map(x=>x/l)})();
// Where a fragment is at `t` seconds and how it faces: offsets from its place in units of its
// wander (dx, dy), depth z in [-1,1], the first two rows of its rotation, and how much it faces the light.
export function pose(move,t,out={}){
  const {w,phase:p,spin}=move;
  out.dx=.7*Math.sin(w*t+p[0])+.3*Math.sin(2.3*w*t+p[1]);
  out.dy=.8*(.7*Math.sin(.83*w*t+p[2])+.3*Math.sin(1.9*w*t+p[3]));
  out.z=Math.sin(.61*w*t+p[4]);
  const ax=spin[0]*w*t+p[4],ay=spin[1]*w*t+p[5],az=spin[2]*w*t+p[6];
  const cx=Math.cos(ax),sx=Math.sin(ax),cy=Math.cos(ay),sy=Math.sin(ay),cz=Math.cos(az),sz=Math.sin(az);
  // R = Rz·Ry·Rx; the fragment lies in z=0, so only the first two columns move its corners.
  out.xx=cz*cy;out.xy=cz*sy*sx-sz*cx;out.yx=sz*cy;out.yy=sz*sy*sx+cz*cx;
  const nx=cz*sy*cx+sz*sx,ny=sz*sy*cx-cz*sx,nz=cy*cx;
  out.facing=.4+.6*(nx*LIGHT[0]+ny*LIGHT[1]+nz*LIGHT[2])**2;
  return out;
}

const span=days=>days>=1?'およそ '+Math.round(days)+'日ごと':days*24>=1?'およそ '+Math.round(days*24)+'時間ごと':'1時間たらずごと';
const dayOf=t=>{const d=new Date((t+9*3600)*1000);return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日'};
const said={made:'書いた',rewritten:'書き直した',opened:'開かれた'};
// The one line of the sheet: the interval, where it stands, and what moved it last.
export function sheetLine(page){
  const last=page.moments.at(-1),what=last.kind==='linked'?'「'+last.from+'」からつながった':said[last.kind];
  const when=dayOf(last.t)+' '+what;
  if(!page.period)return '書いたきり、動いていない · '+when;
  if(page.turn>S.asleep)return '眠っている · '+span(page.period)+'だった · 最後は '+when;
  const where=page.turn<1/3?'周期のはじめ':page.turn<2/3?'周期のなかほど':page.turn<=1?'周期の終わり':'周期を過ぎた';
  return span(page.period)+' · いまは'+where+' · '+when;
}
export function headline(model){return model.within+' のページが、それぞれの周期のなかにいる'}
// What the shelf says before the pack is added. A page needs two moments to have an interval;
// under ten lit pages the near layer (S.near of them) is one fragment whatever the record holds.
export function amount(model){
  if(!model.lit.length)return {state:'none',text:'二度動いたページが、まだありません。'};
  return model.lit.length<Math.ceil(.5/S.near)?{state:'thin',text:headline(model)+'。'}:null;
}
