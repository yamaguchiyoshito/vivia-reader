// 重 (#weight): a town where weight comes from being pointed at (DESIGN.md, 重).
// One law differs: a page has weight only when another page links to it. Everything else is as
// it is here: air, rope, light. This module reads the records and decides where each house is;
// houses.js gives the shapes and index.js draws them.
//   a house on the ground   a page that other pages link to (its size: how many)
//   a house on a rope       a page that links to others and that nobody links to
//                           (the rope's far end: the page it links to; its length: days since it was made)
//   a house leaving         a page with neither (height and distance downwind: days since it was made)
// The placing of the town, the street, the spread of a flock and the opening of a bundle are scenery.
import {hash,gauss} from './houses.js?v=weight2';

const DAY=86400,JST=32400;
// Titles are compared as Cosense compares them: case, spaces and underscores do not count.
export const normalize=title=>String(title).replace(/[\s_]+/g,'').toLowerCase();

// railway: [{id,title,links}], shelf: [{id,title,created,excerpt}], figures: {images:{id:url}}.
export function weightModel(railway,shelf,figures){
  const books=new Map((Array.isArray(shelf)?shelf:[]).map(book=>[book.id,book]));
  const pages=(Array.isArray(railway)?railway:[]).filter(page=>books.has(page.id));
  const byTitle=new Map(pages.map(page=>[normalize(page.title),page.id]));
  const pointed=new Map(),outs=new Map();
  for(const page of pages){
    const seen=[];
    for(const link of page.links||[]){
      const to=byTitle.get(normalize(link));
      if(to&&to!==page.id&&!seen.includes(to))seen.push(to);
    }
    outs.set(page.id,seen);
    for(const to of seen)pointed.set(to,(pointed.get(to)||0)+1);
  }
  const created=id=>books.get(id).created;
  const now=pages.reduce((latest,page)=>Math.max(latest,created(page.id)),0);
  const day0=pages.reduce((first,page)=>Math.min(first,Math.floor((created(page.id)+JST)/DAY)),Infinity);
  const images=figures?.images||{};
  const record=page=>({id:page.id,title:books.get(page.id).title,age:(now-created(page.id))/DAY,
    day:Math.floor((created(page.id)+JST)/DAY)-day0,ex:(books.get(page.id).excerpt||'').trim().length,
    img:images[page.id]?1:0,out:outs.get(page.id).length});
  const ground=pages.filter(page=>pointed.get(page.id)).map(page=>({...record(page),kind:'ground',w:pointed.get(page.id)}));
  const index=new Map(ground.map((house,i)=>[house.id,i]));
  for(const house of ground)house.to=outs.get(house.id).map(id=>index.get(id));
  const moored=pages.filter(page=>!pointed.get(page.id)&&outs.get(page.id).length)
    .map(page=>({...record(page),kind:'moored',to:outs.get(page.id).map(id=>index.get(id))}));
  const drift=pages.filter(page=>!pointed.get(page.id)&&!outs.get(page.id).length).map(page=>({...record(page),kind:'drift'}));
  // The day in whose hand an added mass is built: the day the pointed page was made.
  for(const house of [...ground,...moored])house.td=house.to.map(i=>ground[i].day);
  for(const house of ground)house.by=0;
  for(const house of moored)for(const i of house.to)ground[i].by++;
  return {now,ground,moored,drift,
    // A roped house shows one rope until it is chosen: the rest are counted here for the legend.
    hidden:moored.reduce((sum,house)=>sum+house.to.length-1,0)};
}

export const headline=model=>model.ground.length+model.moored.length+model.drift.length
  ?'地に着いた '+model.ground.length+'。繋がれている '+model.moored.length+'。離れていく '+model.drift.length+'。'
  :'まだ、家がありません。';
export function sentence(model,house){
  if(house.kind==='ground')return house.w+' のページから指されています。'+(house.by?'そのうち '+house.by+' 軒が、ここに繋がれて浮いています。':'');
  if(house.kind==='moored'){
    const first=model.ground[house.to[0]].title,rest=house.to.length-1;
    return '「'+first+'」'+(rest?'と、ほか '+rest+' に':'に')+'繋がれています。まだ、どこからも指されていません。';
  }
  return '作ってから '+Math.floor(house.age)+' 日。どこも指さず、どこからも指されていません。';
}

// The wind: one direction, almost still. A house leaving rises RISE and goes DRIFT downwind each day.
export const WIND=[.9982,0,-.0599],SIDE=[.06,0,1],RISE=6.2,DRIFT=24,STREET=5.5;
const seeded=seed=>()=>{seed=(seed*16807)%2147483647;return seed/2147483647};

// Where everything stands. Returns the model's houses with places added:
//   ground: x, z, turn (the front faces the street, or the page it points at)
//   drift:  lot (where it stood), pos [x,y,z], turn
//   moored: anchor (ground index), length, dir (unit, from the anchor's roof), turn
//   street: {z, from, to}: the one open way through the town, along the wind
export function layoutCity(model){
  const {ground,moored,drift}=model,n=ground.length,random=seeded(5);
  const normal=s=>Math.sqrt(-2*Math.log(random()+1e-9))*Math.cos(6.2832*random())*s;
  // The town: pages that point at each other draw near; houses push apart.
  const pos=ground.map(()=>[normal(16),normal(9)]),rad=ground.map(house=>1.5+.42*Math.sqrt(house.w));
  const edges=ground.flatMap((house,a)=>house.to.map(b=>[a,b]));
  for(let round=0;round<400;round++){
    const f=pos.map(()=>[0,0]);
    for(const [a,b] of edges){
      const dx=pos[b][0]-pos[a][0],dy=pos[b][1]-pos[a][1],d=Math.hypot(dx,dy)+1e-6,k=.02*(d-(rad[a]+rad[b])*1.2);
      f[a][0]+=k*dx/d;f[a][1]+=k*dy/d;f[b][0]-=k*dx/d;f[b][1]-=k*dy/d;
    }
    for(let a=0;a<n;a++){
      f[a][0]-=pos[a][0]*.004;f[a][1]-=pos[a][1]*.009;
      for(let b=a+1;b<n;b++){
        const dx=pos[b][0]-pos[a][0],dy=pos[b][1]-pos[a][1],d=Math.hypot(dx,dy)+1e-6,m=(rad[a]+rad[b])*1.25;
        if(d<m){const k=(m-d)*.5;f[a][0]-=k*dx/d;f[a][1]-=k*dy/d;f[b][0]+=k*dx/d;f[b][1]+=k*dy/d}
      }
    }
    for(let a=0;a<n;a++){pos[a][0]+=Math.max(-1,Math.min(1,f[a][0]));pos[a][1]+=Math.max(-1,Math.min(1,f[a][1]))}
  }
  // The street: the town is parted down the middle, along the wind. Nothing is painted; the way is the gap.
  const zs=pos.map(p=>p[1]*1.5).sort((a,b)=>a-b),z0=n?zs[n>>1]:0;
  ground.forEach((house,i)=>{
    house.x=pos[i][0]*1.5;house.z=pos[i][1]*1.5;house.z+=(house.z>=z0?1:-1)*STREET;
  });
  const beside=ground.filter(house=>Math.abs(house.z-z0)<9).map(house=>house.x);
  const street={z:z0,from:beside.length?Math.min(...beside):0,to:beside.length?Math.max(...beside):0};
  for(const house of ground){
    const to=house.to.length?ground[house.to[0]]:null;
    house.turn=Math.abs(house.z-z0)<7.5?(house.z>z0?Math.PI:0)+(hash(house.id,11)-.5)*.22
      :to?Math.atan2(to.x-house.x,to.z-house.z)+(hash(house.id,11)-.5)*.35
      :(hash(house.id,11)-.5)*.9+(hash(house.id,12)<.3?1.57:0);
  }
  // A house leaving left a lot behind, clear of the houses that stayed and of the street.
  const lots=[];
  const freeLot=key=>{
    for(let t=0;t<7;t++){
      const x=gauss(key,60+t*2)*(19+t*4),z=gauss(key,61+t*2)*(11+t*3);
      if(Math.abs(z)<46&&Math.abs(z-z0)>STREET&&ground.every(g=>Math.hypot(g.x-x,g.z-z)>2.7+.65*Math.sqrt(g.w))
        &&lots.every(lot=>Math.hypot(lot[0]-x,lot[1]-z)>2.5)){lots.push([x,z]);return [x,z]}
    }
    return null;
  };
  // Pages made on the same day ride the same air: they stay in small flocks, with sky between.
  const perDay={};
  for(const house of drift)perDay[Math.floor(house.age)]=(perDay[Math.floor(house.age)]||0)+1;
  for(const house of drift){
    const a=house.age,s=Math.sqrt(a+.05),whole=Math.floor(a),day='day'+whole;
    const flock=day+'g'+Math.floor(hash(house.id,40)*(perDay[whole]>60?9:perDay[whole]>12?3:1));
    const bx=gauss(day,1)*7*s+gauss(flock,7)*6.5*s,by=gauss(day,3)*3*s+gauss(flock,9)*3.2*s,bz=gauss(day,5)*13*s+gauss(flock,11)*9*s,w=2.1+.38*s;
    house.lot=freeLot(house.id);
    const from=house.lot||[gauss(house.id,1)*26,gauss(house.id,3)*15];
    const along=DRIFT*a*(1+.012*a)+bx+gauss(house.id,7)*w,across=bz+gauss(house.id,11)*w;
    house.pos=[from[0]+WIND[0]*along+SIDE[0]*across,
      2.6+hash(house.id,9)*1.6+RISE*a+by*Math.min(1,a)+gauss(house.id,5)*w*.55*Math.min(1,a+.2),
      from[1]+WIND[2]*along+SIDE[2]*across];
    house.turn=hash(house.id,13)*6.28;
  }
  // Houses roped to the same page open like a bunch, each almost over the page it points at.
  const bunches=new Map();
  for(const house of moored){const a=house.to[0];if(!bunches.has(a))bunches.set(a,[]);bunches.get(a).push(house)}
  for(const [a,list] of bunches){
    const k=list.length,mean=5.5+1.3*list.reduce((sum,house)=>sum+house.age,0)/k+1.4*Math.sqrt(k),cone=Math.atan(1.7*Math.sqrt(k)/mean);
    list.forEach((house,i)=>{
      const th=k===1?0:cone*Math.sqrt((i+.5)/k),ph=i*2.39996+hash(ground[a].id,22)*6.28;
      const lean=.05*(1+.25*Math.sin(hash(house.id,25)*6.28)),tan=Math.tan(lean);
      const d=[Math.sin(th)*Math.cos(ph)+WIND[0]*tan,Math.cos(th),Math.sin(th)*Math.sin(ph)+WIND[2]*tan],l=Math.hypot(...d);
      house.anchor=a;house.length=5.5+1.3*house.age+1.2*hash(house.id,23)+(k>6?i*.12:0);
      house.dir=d.map(v=>v/l);house.th=th;house.ph=ph;house.lean=lean;house.turn=hash(house.id,24)*6.28;
      // Three or more on one page share a trunk.
      house.bunch=k>=3&&house.to.length===1?a:null;
    });
  }
  return {street};
}

// Where the viewer stands. [eye, target, vertical field of view in degrees, haze].
const HAZE=.0031;
export function restPose(portrait){
  return portrait?{eye:[-560,4,230],at:[200,112,0],fov:25,haze:.0009}:{eye:[-125,6,310],at:[118,85,0],fov:38,haze:.0013};
}
// Standing in the street, looking up.
export function streetPose(street){
  return {eye:[street.from+13,1.7,street.z],at:[street.from+50,27,street.z],fov:46,haze:HAZE};
}
const smooth=u=>{u=Math.max(0,Math.min(1,u));return u*u*u*(u*(6*u-15)+10)};
const blend=(a,b,u)=>({eye:a.eye.map((v,i)=>v+(b.eye[i]-v)*u),at:a.at.map((v,i)=>v+(b.at[i]-v)*u),fov:a.fov+(b.fov-a.fov)*u,haze:a.haze+(b.haze-a.haze)*u});
// The opening: empty sky, then the town seen from far to one side as one plume going downwind,
// then the standing place. t in seconds; OPENING is its length.
export const OPENING=11;
export function openingPose(t,portrait){
  const far=[330,24,1250],fov=portrait?44:24;
  const keys=[[0,{eye:far,at:[-700,150,0],fov,haze:.0002}],[1.2,{eye:far,at:[-700,150,0],fov,haze:.0002}],
    [5,{eye:far,at:[330,110,0],fov,haze:.0002}],[6.2,{eye:far,at:[330,110,0],fov,haze:.0002}],[OPENING,restPose(portrait)]];
  let i=0;while(i<keys.length-2&&t>keys[i+1][0])i++;
  return blend(keys[i][1],keys[i+1][1],smooth((t-keys[i][0])/(keys[i+1][0]-keys[i][0])));
}
export const movePose=(from,to,u)=>blend(from,to,smooth(u));

// Moving the view by hand (DESIGN.md, 重, "The view is the control").
// Far downwind, looking back at the town the houses left.
export function leePose(portrait){
  return portrait?{eye:[560,96,300],at:[40,40,0],fov:40,haze:.001}:{eye:[430,70,150],at:[40,38,0],fov:34,haze:.0011};
}
const FLOOR=1.2,REACH=1400;
const length=v=>Math.hypot(v[0],v[1],v[2]);
const side=(centre,eye)=>{const x=eye[0]-centre[0],z=eye[2]-centre[2],flat=Math.hypot(x,z);return flat>1e-6?[x/flat,z/flat]:[0,1]};
// Beside a house, on the side the viewer already is. A floating house is seen from a little below,
// so that its rope and what it hangs over stay in view; a house built as one mass is seen from further.
export function nearPose(centre,radius,eye,{floating=true,coarse=false}={}){
  const [x,z]=side(centre,eye),far=Math.max(coarse?46:14,Math.min(60,radius*5+8));
  return floating
    ?{eye:[centre[0]+x*far,Math.max(1.7,centre[1]-far*.3),centre[2]+z*far],at:[centre[0],centre[1]-far*.18,centre[2]],fov:40,haze:.0016}
    :{eye:[centre[0]+x*Math.min(far,radius*3+6),2.4,centre[2]+z*Math.min(far,radius*3+6)],at:[centre[0],centre[1]+radius*.5,centre[2]],fov:40,haze:.0016};
}
// At the foot of a rope, looking up along it.
export function footPose(foot,above,eye,radius=3){
  const [x,z]=side(foot,eye),far=Math.max(9,Math.min(24,radius*3));
  return {eye:[foot[0]+x*far,2.4,foot[2]+z*far],at:foot.map((v,i)=>v+(above[i]-v)*.3),fov:44,haze:.0016};
}
// Looking round: the eye turns about what it looks at. It does not go under the ground or overhead.
export function orbitPose(pose,yaw,pitch){
  const v=pose.eye.map((e,i)=>e-pose.at[i]),r=length(v)||1;
  const low=Math.asin(Math.max(-1,Math.min(1,(FLOOR-pose.at[1])/r)));
  const turn=Math.atan2(v[0],v[2])+yaw,rise=Math.max(low,Math.min(1.05,Math.asin(v[1]/r)+pitch));
  return {...pose,eye:[pose.at[0]+r*Math.cos(rise)*Math.sin(turn),pose.at[1]+r*Math.sin(rise),pose.at[2]+r*Math.cos(rise)*Math.cos(turn)]};
}
// Nearer to (factor<1) or further from (factor>1) a point, which stays where it is seen.
// null when that would pass through the point, go under the ground or leave the air of the town.
export function dollyPose(pose,point,factor){
  const eye=point.map((p,i)=>p+(pose.eye[i]-p)*factor),at=point.map((p,i)=>p+(pose.at[i]-p)*factor);
  if(eye[1]<FLOOR){at[1]+=FLOOR-eye[1];eye[1]=FLOOR}
  const reach=length(eye.map((e,i)=>e-at[i]));
  if(reach<6||length(eye)>REACH||!Number.isFinite(reach))return null;
  // Further off, the air between is thinner in the picture, so that the town does not go out.
  return {...pose,eye,at,haze:Math.min(pose.haze,.58/Math.max(1,length([eye[0]-60,eye[1]-40,eye[2]])))};
}
// The point seen at (nx,ny) in [-1,1], at the distance of what the view looks at.
export function rayPoint(pose,nx,ny,aspect){
  const f=pose.at.map((a,i)=>a-pose.eye[i]),far=length(f)||1,n=f.map(v=>v/far);
  const flat=Math.hypot(n[0],n[2])||1,right=[-n[2]/flat,0,n[0]/flat];
  const up=[right[1]*n[2]-right[2]*n[1],right[2]*n[0]-right[0]*n[2],right[0]*n[1]-right[1]*n[0]];
  const t=Math.tan(pose.fov*Math.PI/360);
  return pose.eye.map((e,i)=>e+far*(n[i]+right[i]*nx*t*aspect+up[i]*ny*t));
}
// Going to a place that was pressed: quick while far, slow on arriving (after Mackinlay, Card and
// Robertson 1990). The time grows with the logarithm of the way.
export const travelTime=(from,to)=>Math.max(600,Math.min(2600,600+520*Math.log2(1+length(to.eye.map((e,i)=>e-from.eye[i]))/30)));
export function approachPose(from,to,u){const s=smooth(u);return blend(from,to,1-(1-s)*(1-s))}
