// Fixed virtual metre-scale city. Durations are active scene time, not real occupancy data.
export const LAMP=Object.freeze({eye:8.6,fov:45,windows:30,onMs:[240000,720000],offMs:[720000,1680000],riseMs:180,fallMs:160,exchangeProbability:.25,exchangeDelayMs:[800,2500]});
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
const buildings=[
  {id:'left',x:-10.9,z:23.8,w:7.7,h:13.1,rows:3,base:3.5,depth:5.1,shade:'#293034'},
  {id:'center',x:0,z:20.5,w:8.2,h:14.0,rows:4,base:3.0,depth:6.2,shade:'#363A39'},
  {id:'right',x:10.0,z:25.2,w:8.0,h:12.7,rows:3,base:2.7,depth:6.5,shade:'#303637'}
];
export function createCity(seed,pages=[]){
  // Geometry is not an article classification. Deterministic mapping uses a different random stream.
  const articles=[...new Map(pages.filter(v=>/^[a-f0-9]{24}$/.test(v.id)&&typeof v.title==='string'&&v.title.trim()).map(p=>[p.id,{id:p.id,title:p.title}])).values()];
  for(let i=articles.length-1;i>0;i--){const j=Math.floor(seeded(seed^0x51d13a7,i,7)*(i+1));[articles[i],articles[j]]=[articles[j],articles[i]]}
  const rooms=[];let slot=0;
  for(const b of buildings)for(let row=0;row<b.rows;row++)for(let col=0;col<3;col++){
    const x=b.x+(col-1)*(b.w/3.0),y=b.base+row*3.02;
    const id=slot++,rs=Math.floor(seeded(seed,id,10)*2**32);
    rooms.push({id,building:b.id,row,col,x,y,z:b.z-.015,w:1.58+seeded(seed,id,11)*.25,h:1.78,
      seed:rs,initial:initialPhase(rs),warm:seeded(seed,id,12),strength:.76+.24*seeded(seed,id,13),
      curtain:seeded(seed,id,14),article:null});
  }
  const assignment=articles.length<rooms.length?[...rooms].sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)||Math.abs(a.y-LAMP.eye)-Math.abs(b.y-LAMP.eye)||a.id-b.id):rooms;
  assignment.forEach((room,i)=>{room.article=articles[i]??null});
  // Ensure the initial world sample has an encounter in the central sightline, independent of viewport.
  // Select a different initial renewal sample, not an input-controlled light or a replacement article.
  const central=rooms.filter(r=>r.building==='center'&&r.col===1&&r.row>=1&&r.row<=2&&r.article);
  if(central.length&&!central.some(r=>sampleRoom(r,0).lit)){
    const room=central[Math.floor(seeded(seed,0,19)*central.length)];
    let rs=room.seed;
    for(let k=1;k<=128;k++){rs=Math.floor(seeded(seed,k,20)*2**32);const p=initialPhase(rs);if(p.on){room.seed=rs;room.initial=p;break}}
  }
  return {seed,buildings:buildings.map(b=>({...b})),rooms};
}
export function project([x,y,z],width,height){
  const f=height/(2*Math.tan(LAMP.fov*Math.PI/360));
  return {x:width/2+f*x/z,y:height/2-f*(y-LAMP.eye)/z};
}
export function windowRect(room,width,height){
  const a=project([room.x-room.w/2,room.y+room.h/2,room.z],width,height),b=project([room.x+room.w/2,room.y-room.h/2,room.z],width,height);
  return {x:a.x,y:a.y,w:b.x-a.x,h:b.y-a.y,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2};
}
const intersection=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
export function viewBounds(width,height){
  const a=project([-.72,8.31,1],width,height),b=project([.98,8.31,1],width,height);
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
