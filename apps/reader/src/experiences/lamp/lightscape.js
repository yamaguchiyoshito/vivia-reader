import {seeded,facadeWindows,isObscured,sampleRoom,initialPhase,LAMP} from './model.js?v=lamp3';

// An authored, fictional night city. Distances in virtual metres, all timing in active scene ms.
export const ROAD_Z=[212,352,632,1030];
export const ROAD_X=[-320,-146,-40,72,185,316];
export const AMBIENT_INTERVAL=1000/18;
const GEO=0x6c697479,random=(i,j)=>seeded(GEO,i,j);
const clamp=n=>Math.max(0,Math.min(1,n));
const smooth=n=>{n=clamp(n);return n*n*(3-2*n)};
const lerp=(a,b,u)=>a+(b-a)*u;
const inField=p=>Math.abs(p.x/p.z)<.88&&(p.y-LAMP.eye)/p.z>-.32&&(p.y-LAMP.eye)/p.z<.30;
const clearGround=(p,buildings,margin=2.1)=>!buildings.some(b=>p.z>=b.z-margin&&p.z<=b.z+b.depth+margin&&p.x>=b.x-b.w/2-margin&&p.x<=b.x+b.w/2+margin);
const seen=(p,buildings)=>inField(p)&&!isObscured(p,buildings);

// The same physical point is used for the mast and its obstruction light.
export function mastFor(b){
  return {building:b.id,x:b.x+(b.accent-.5)*b.w*.33,y:b.h+5.2+4.4*b.roof,z:b.z+b.depth*.42,baseY:b.h};
}
function makeBeacons(world){
  const candidates=world.buildings.filter(b=>b.layer<=1&&b.h>94).map(b=>({...mastFor(b),key:b.id,size:.75+random(b.id,90)*.23})).filter(p=>seen(p,world.buildings));
  const sorted=candidates.sort((a,b)=>b.y/b.z-a.y/a.z),out=[];
  for(const p of sorted){
    if(out.some(q=>Math.hypot(p.x/p.z-q.x/q.z,(p.y-LAMP.eye)/p.z-(q.y-LAMP.eye)/q.z)<.065))continue;
    const period=lerp(2600,4100,random(p.key,91));
    out.push({...p,steady:[1,3,8,11].includes(out.length),period,offset:random(p.key,92)*period,rise:130,hold:230,fall:230});
    if(out.length>=13)break;
  }
  return out;
}
function makeOffice(world){
  const reserved=new Set(world.rooms.map(r=>r.key)),groups=[];
  for(const b of world.buildings.filter(b=>b.layer===1||b.layer===2)){
    if(b.style!==1&&b.style!==2)continue;
    const grid=facadeWindows(b);
    const choices=[];
    for(let row=1;row<b.rows-1;row++){
      const windows=grid.filter(q=>q.row===row&&!reserved.has(q.key)&&seen(q,world.buildings));
      if(windows.length>=4)choices.push({row,windows});
    }
    if(!choices.length)continue;
    const chosen=choices[Math.floor(random(b.id,95)*choices.length)];
    for(const q of chosen.windows)reserved.add(q.key);
    const key=b.id*100+chosen.row,seed=Math.floor(random(key,96)*2**32);
    const onMs=lerp(12,34,random(key,97))*60000,offMs=lerp(18,48,random(key,98))*60000;
    groups.push({key,seed,windows:chosen.windows,onMs,offMs,offset:random(key,99)*(onMs+offMs),warm:random(key,100)});
  }
  return {groups,reserved};
}
function makeResidential(world,reserved){
  const candidates=world.buildings.filter(b=>b.layer===1||b.layer===2).filter(b=>b.style===0||b.style===3).flatMap(facadeWindows)
    .filter(q=>!reserved.has(q.key)&&seen(q,world.buildings));
  const result=[];
  for(const q of candidates.sort((a,b)=>random(a.building*10000+a.row*100+a.col,103)-random(b.building*10000+b.row*100+b.col,103))){
    if(result.some(p=>Math.hypot(p.x/p.z-q.x/q.z,(p.y-LAMP.eye)/p.z-(q.y-LAMP.eye)/q.z)<.065))continue;
    const id=q.building*10000+q.row*100+q.col,seed=Math.floor(random(id,104)*2**32);
    result.push({...q,seed,initial:initialPhase(seed),warm:random(id,105)});
    reserved.add(q.key);if(result.length>=21)break;
  }
  return result;
}
function roadDefinitions(){
  return [...ROAD_Z.filter(z=>z<900).map((z,i)=>({id:i,axis:'x',fixed:z-1.3,min:-z*.91,max:z*.91})),
    ...ROAD_X.map((x,i)=>({id:i+10,axis:'z',fixed:x+1.2,min:190,max:780}))];
}
const roadPoint=(r,d,y=.7)=>r.axis==='x'?{x:d,y,z:r.fixed,building:-1}:{x:r.fixed,y,z:d,building:-1};
function makeRoads(world){
  const lights=[],segments=[];
  for(const r of roadDefinitions()){
    for(let d=r.min+random(r.id,110)*18;d<r.max;d+=22+random(r.id,111)*12){
      const p=roadPoint(r,d,4.2),q={...p,x:p.x+(r.axis==='z'?4.4:0),z:p.z+(r.axis==='x'?4.4:0)};
      if(clearGround(q,world.buildings,.5)&&inField(q))lights.push({...q,key:r.id+':'+Math.round(d),warm:random(Math.floor(d)+r.id*1000,112)});
    }
    let start=null;
    for(let d=r.min;d<=r.max+3;d+=3){
      const p=roadPoint(r,d);
      if(d<=r.max&&clearGround(p,world.buildings,2.3)){if(start===null)start=d;continue}
      if(start!==null&&d-3-start>=21){
        const end=d-3,visible=[];
        for(let k=start;k<=end;k+=3){if(seen(roadPoint(r,k),world.buildings))visible.push(k)}
        if(visible.length>=3){
          const center=(visible[0]+visible.at(-1))/2,pt=roadPoint(r,center);
          segments.push({...r,start,end,visible:visible.length,angle:pt.x/pt.z,depth:pt.z});
        }
      }
      start=null;
    }
  }
  const chosen=[];
  for(const r of segments.sort((a,b)=>(b.visible/(1+b.depth/550))-(a.visible/(1+a.depth/550)))){
    if(chosen.some(s=>Math.abs(s.angle-r.angle)<.14&&Math.abs(s.depth-r.depth)<160))continue;
    const id=chosen.length,reverse=random(id,114)>.5,speed=lerp(7.2,11.4,random(id,115));
    const driveMs=(r.end-r.start)/speed*1000,stopMs=id%3===1?lerp(1500,2600,random(id,116)):0;
    const restMs=lerp(4800,13600,random(id,117)),period=driveMs+stopMs+restMs;
    chosen.push({...r,key:id,reverse,driveMs,stopMs,restMs,period,offset:random(id,118)*period});
    if(chosen.length>=7)break;
  }
  return {streetLights:lights,traffic:chosen};
}
export function createLightscape(world){
  const {groups,reserved}=makeOffice(world),residential=makeResidential(world,reserved),roads=makeRoads(world);
  return {beacons:makeBeacons(world),office:groups,residential,reserved,traffic:roads.traffic,streetLights:roads.streetLights};
}
export function sampleBeacon(beacon,time){
  if(beacon.steady)return {level:.78,transitioning:false,nextEventMs:Infinity};
  const age=((Math.max(0,time)+beacon.offset)%beacon.period);
  const ends=[beacon.rise,beacon.rise+beacon.hold,beacon.rise+beacon.hold+beacon.fall,beacon.period],min=.055;
  let level=min,transitioning=false;
  if(age<ends[0]){level=min+(1-min)*smooth(age/beacon.rise);transitioning=true}
  else if(age<ends[1])level=1;
  else if(age<ends[2]){level=min+(1-min)*(1-smooth((age-ends[1])/beacon.fall));transitioning=true}
  return {level,transitioning,nextEventMs:time+Math.max(.001,ends.find(v=>v>age)-age)};
}
export function sampleOffice(floor,time){
  const period=floor.onMs+floor.offMs,age=(Math.max(0,time)+floor.offset)%period,ramp=450;
  let level=0,transitioning=false;
  if(age<ramp){level=smooth(age/ramp);transitioning=true}
  else if(age<floor.onMs)level=1;
  else if(age<floor.onMs+ramp){level=1-smooth((age-floor.onMs)/ramp);transitioning=true}
  const ends=[ramp,floor.onMs,floor.onMs+ramp,period];
  return {level,transitioning,nextEventMs:time+Math.max(.001,ends.find(v=>v>age)-age)};
}
export function sampleTraffic(route,time,buildings){
  const t=(Math.max(0,time)+route.offset)%route.period,half=route.driveMs*.5,end=route.driveMs+route.stopMs;
  if(t>=end)return {visible:false,moving:false,transitioning:false,nextEventMs:time+route.period-t};
  const elapsed=t<half?t:t<half+route.stopMs?half:t-route.stopMs;
  const progress=clamp(elapsed/route.driveMs),d=lerp(route.start,route.end,route.reverse?1-progress:progress);
  const p=roadPoint(route,d),level=Math.min(smooth(t/500),smooth((end-t)/500));
  const moving=t<half||t>=half+route.stopMs,transitioning=t<500||end-t<500;
  const next=t<half?half:t<half+route.stopMs?half+route.stopMs:end;
  return {...p,visible:seen(p,buildings)&&level>.02,level,moving,transitioning,reverse:route.reverse,axis:route.axis,nextEventMs:time+Math.max(.001,next-t)};
}
export function sampleLightscape(lightscape,time,buildings){
  const beacons=lightscape.beacons.map(p=>({...p,...sampleBeacon(p,time)}));
  const office=lightscape.office.map(p=>({...p,...sampleOffice(p,time)}));
  const residential=lightscape.residential.map(p=>({...p,...sampleRoom(p,time)}));
  const traffic=lightscape.traffic.map(p=>({...p,...sampleTraffic(p,time,buildings)}));
  const all=[...beacons,...office,...residential,...traffic];
  return {beacons,office,residential,traffic,
    moving:all.some(p=>p.transitioning||p.moving),nextEventMs:Math.min(Infinity,...all.map(p=>p.nextEventMs))};
}
