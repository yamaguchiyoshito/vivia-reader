// Fixed virtual metre-scale city. Durations are active scene time, not real occupancy data.
export const LAMP=Object.freeze({eye:62,fov:42,horizon:.43,windows:30,onMs:[240000,720000],offMs:[720000,1680000],riseMs:180,fallMs:160,exchangeProbability:.25,exchangeDelayMs:[800,2500]});
const lerp=(a,b,u)=>a+(b-a)*u;
const smooth=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u)};
export function seeded(seed,i,j=0){
  let h=seed^Math.imul(i+1,0x9e3779b1)^Math.imul(j+1,0x85ebca77);
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
const range=(a,u)=>lerp(a[0],a[1],u);
// Initial observation is sampled from the stationary renewal distribution.
function phase(seed,index,on,startMs,initial=false){
  const bounds=on?LAMP.onMs:LAMP.offMs, u=seeded(seed,index,1);
  const duration=initial?Math.sqrt(lerp(bounds[0]**2,bounds[1]**2,u)):range(bounds,u);
  const kind=seeded(seed,index,2)<.66?'ceiling':'desk';
  const exchange=on&&seeded(seed,index,3)<LAMP.exchangeProbability?duration*lerp(.28,.73,seeded(seed,index,4)):Infinity;
  const delay=range(LAMP.exchangeDelayMs,seeded(seed,index,5));
  return {index,on,startMs,duration,kind,exchange,delay,final:exchange<Infinity?(kind==='ceiling'?'desk':'ceiling'):kind};
}
export function initialPhase(seed){
  const on=seeded(seed,0,0)<8/28,p=phase(seed,0,on,0,true);
  p.startMs=-p.duration*seeded(seed,0,6);
  return p;
}
export function sampleRoom(room,timeMs){
  const t=Math.max(0,timeMs);
  let p=room.initial,previous=null;
  while(t>=p.startMs+p.duration){
    previous=p;p=phase(room.seed,p.index+1,!p.on,p.startMs+p.duration);
  }
  const age=t-p.startMs,levels={ceiling:0,desk:0};
  let transitioning=false,next=p.startMs+p.duration;
  const boundary=offset=>{if(offset>age)next=Math.min(next,p.startMs+offset)};
  if(p.on){
    const ramp=smooth(age/LAMP.riseMs);
    if(age<LAMP.riseMs){transitioning=true;boundary(LAMP.riseMs)}
    levels[p.kind]=ramp;
    if(p.exchange<Infinity){
      const other=p.final,delta=age-p.exchange;
      levels[other]=smooth(delta/LAMP.riseMs);
      levels[p.kind]*=1-smooth((delta-p.delay)/LAMP.fallMs);
      for(const offset of [p.exchange,p.exchange+LAMP.riseMs,p.exchange+p.delay,p.exchange+p.delay+LAMP.fallMs])boundary(offset);
      transitioning||=(delta>=0&&delta<LAMP.riseMs)||(delta>=p.delay&&delta<p.delay+LAMP.fallMs);
    }
  }else if(age<LAMP.fallMs){
    levels[previous?.final??p.kind]=1-smooth(age/LAMP.fallMs);transitioning=true;boundary(LAMP.fallMs);
  }
  return {...levels,lit:Math.max(levels.ceiling,levels.desk)>.22,transitioning,nextEventMs:next,phaseIndex:p.index,on:p.on};
}
// A stationary skyline: all dimensions in virtual metres. The nearest building is
// about 180–220 m away; the district continues well beyond the field of view.
const GEOMETRY_SEED=0x6c697479;
const districts=[
  {count:31,step:.067,z:[690,1160],width:[32,76],height:[65,205],depth:[28,58],layer:0},
  {count:22,step:.096,z:[365,620],width:[23,48],height:[46,146],depth:[20,45],layer:1},
  {count:13,step:.161,z:[240,340],width:[21,43],height:[32,76],depth:[16,38],layer:2},
  {count:23,step:.092,z:[181,234],width:[14,31],height:[9,28],depth:[11,28],layer:3}
];
export function skyline(){
  let id=0;
  return districts.flatMap(d=>Array.from({length:d.count},(_,i)=>{
    const k=id++,u=j=>seeded(GEOMETRY_SEED,k,j);
    const z=range(d.z,u(1)),angle=(i-(d.count-1)/2)*d.step+(u(2)-.5)*d.step*.35;
    const w=range(d.width,u(3)),h=range(d.height,u(4))*(u(5)>.91?1.15:1);
    const x=angle*z,style=Math.floor(u(6)*4),floor=style===1?3.65:style===2?3.9:3.35;
    const cols=Math.max(4,Math.floor(w/(style===1?3.75:3.2))),rows=Math.max(2,Math.floor((h-5)/floor));
    return {id:k,x,z,w,h,depth:range(d.depth,u(7)),layer:d.layer,style,rows,cols,floor,
      shade:u(8),roof:u(9),accent:u(10)};
  }));
}
export function facadeWindows(b){
  const pitch=(b.w-3.0)/b.cols;
  return Array.from({length:b.rows*b.cols},(_,i)=>{
    const row=Math.floor(i/b.cols),col=i%b.cols;
    return {key:b.id+':'+row+':'+col,building:b.id,row,col,x:b.x-b.w/2+1.5+pitch*(col+.5),
      y:3.3+b.floor*(row+.5),z:b.z-.012,w:pitch*(b.style===1?.70:b.style===2?.64:.46),h:b.floor*(b.style===2?.45:.52),layer:b.layer};
  });
}
// Ray-box test against all nearer volumes. Hidden windows are never offered as targets.
export function isObscured(room,buildings){
  const sx=room.x/room.z,sy=(room.y-LAMP.eye)/room.z;
  const axis=(lo,hi,s)=>Math.abs(s)<1e-9?(lo<=0&&hi>=0?[-Infinity,Infinity]:[Infinity,-Infinity]):[Math.min(lo/s,hi/s),Math.max(lo/s,hi/s)];
  return buildings.some(b=>{
    if(b.id===room.building||b.z>=room.z)return false;
    const a=axis(b.x-b.w/2,b.x+b.w/2,sx),v=axis(-LAMP.eye,b.h-LAMP.eye,sy);
    return Math.max(b.z,a[0],v[0])<Math.min(b.z+b.depth,a[1],v[1],room.z);
  });
}
function chooseRooms(buildings){
  // Projected spacing is fixed in angular coordinates, not dependent on viewport or article.
  // Seed the central sightline first, then distribute the remaining lights across the district.
  const candidates=buildings.filter(b=>b.layer===1||b.layer===2).flatMap(facadeWindows)
    .filter(r=>r.y>=8&&Math.abs(r.x/r.z)<.84&&!isObscured(r,buildings))
    .map(r=>({...r,u:r.x/r.z,v:(r.y-LAMP.eye)/r.z}))
    .filter(r=>r.v>-.285&&r.v<.26);
  const chosen=[];
  const distance=(a,b)=>Math.hypot(a.u-b.u,a.v-b.v);
  function pick(pool,anchor){
    let best=null,score=-Infinity;
    for(const q of pool){
      if(chosen.includes(q))continue;
      const nearest=chosen.length?Math.min(...chosen.map(p=>distance(q,p))):.2;
      const d=anchor?distance(q,anchor):0;
      const quality=nearest-(anchor?d*1.7:0)+(q.layer===2?.003:0);
      if(quality>score){best=q;score=quality}
    }
    if(best)chosen.push(best);
  }
  const central=candidates.filter(r=>Math.abs(r.u)<.085&&r.v>-.23&&r.v<.20);
  for(const anchor of [{u:0,v:0},{u:-.05,v:.11},{u:.055,v:-.1},{u:-.05,v:-.18},{u:.06,v:.17}])pick(central,anchor);
  while(chosen.length<LAMP.windows&&chosen.length<candidates.length)pick(candidates,null);
  return chosen;
}
export function createCity(seed,pages=[]){
  const buildings=skyline();
  const articles=[...new Map(pages.filter(v=>/^[a-f0-9]{24}$/.test(v.id)&&typeof v.title==='string'&&v.title.trim()).map(p=>[p.id,{id:p.id,title:p.title}])).values()];
  for(let i=articles.length-1;i>0;i--){const j=Math.floor(seeded(seed^0x51d13a7,i,7)*(i+1));[articles[i],articles[j]]=[articles[j],articles[i]]}
  const rooms=chooseRooms(buildings).map((point,id)=>{
    const rs=Math.floor(seeded(seed,id,10)*2**32);
    return {...point,id,seed:rs,initial:initialPhase(rs),warm:seeded(seed,id,12),strength:.79+.21*seeded(seed,id,13),
      curtain:seeded(seed,id,14),article:articles[id]??null};
  });
  // Condition only the initial encounter in the fixed central line of sight.
  const central=rooms.slice(0,5).filter(r=>r.article);
  if(central.length&&!central.some(r=>sampleRoom(r,0).lit)){
    const room=central[Math.floor(seeded(seed,0,19)*central.length)];
    for(let k=1;k<=128;k++){const rs=Math.floor(seeded(seed,k,20)*2**32),p=initialPhase(rs);if(p.on){room.seed=rs;room.initial=p;break}}
  }
  return {seed,buildings,rooms};
}
export function project([x,y,z],width,height){
  const f=height/(2*Math.tan(LAMP.fov*Math.PI/360));
  return {x:width/2+f*x/z,y:height*LAMP.horizon-f*(y-LAMP.eye)/z};
}
export function windowRect(room,width,height){
  const a=project([room.x-room.w/2,room.y+room.h/2,room.z],width,height),b=project([room.x+room.w/2,room.y-room.h/2,room.z],width,height);
  return {x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};
}
const intersection=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
export function viewBounds(width,height){
  const a=project([-.82,LAMP.eye-.35,1],width,height),b=project([.92,LAMP.eye-.35,1],width,height);
  return {left:Math.max(12,a.x+4),right:Math.min(width-12,b.x-4),top:12,bottom:Math.min(height-12,a.y-4)};
}
export function hitTargets(rooms,width,height,protectedIds=new Set()){
  const aperture=viewBounds(width,height);
  const list=rooms.filter(room=>room.article).map(room=>{
    const r=windowRect(room,width,height),w=Math.max(44,r.w),h=Math.max(44,r.h);
    return {room,x:r.cx-w/2,y:r.cy-h/2,w,h,rect:r};
  }).filter(r=>r.x>=aperture.left&&r.y>=aperture.top&&r.x+r.w<=aperture.right&&r.y+r.h<=aperture.bottom);
  list.sort((a,b)=>Number(protectedIds.has(b.room.id))-Number(protectedIds.has(a.room.id))||a.room.id-b.room.id);
  const result=[];
  for(const target of list)if(!result.some(other=>intersection(target,other)))result.push(target);
  return result;
}
