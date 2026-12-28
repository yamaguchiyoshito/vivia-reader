// 重 (#weight): puts the houses where the model says and returns plain arrays to draw.
// No drawing here and no DOM. The houses do not move, so everything is built once.
import {Soup,Mat4,V,C,box,hash,houseBuilder,BASE} from './houses.js?v=weight2';
import {WIND} from './model.js?v=weight2';

export const SUN=[-150,170,40];
const SUN_LENGTH=Math.hypot(...SUN),SDIR=SUN.map(v=>v/SUN_LENGTH);
const LOT=[C('#B4C2AE'),C('#A9B9A6'),C('#BDCAB6')];
const SEGMENTS=26,SIDES=5,ROPE=.032;
// How a roped house drifts: [height of the roof it is tied to, how far above that roof its rope ends,
// the rope's length in whole units plus a number below one that is the house's own]. A reach of 0 is still.
// The shader moves the house whole and lets the rope follow less the nearer the roof (index.js).
const STILL=[0,0,0];
// How far the wind bows a rope: more for a longer one, which the wind has more of to push, and not the
// same for any two. A bowed rope is longer than the straight way by about 2.86 bow² of it, so the
// house stands that much nearer its roof and the rope keeps the length the records give it.
export const bowOf=(length,key,lean=.05)=>.045+.011*Math.sqrt(length)+.03*hash(key,37)+lean*.2;
export const reachOf=bow=>1/(1+2.86*bow*bow);
const swayOf=(roofY,reach,length,key)=>[roofY,Math.max(1,reach),Math.min(63,Math.round(length))+hash(key,31)*.999];

// One rope with thickness and weight, from a (the roof) to b (the house). Taut it is straight; with length
// to spare it sags. The wind bows it downwind as it bows a kite's line: the belly is low, near the roof,
// and the rope stands steeper where it meets the house. bow is the belly as a part of the way from a to b.
// Appends to out.position / out.normal / out.index.
export function rope(out,a,b,length,bow=0,radius=ROPE,sway=STILL){
  const d=a.distanceTo(b),ax=b.clone().sub(a).normalize(),slack=Math.max(0,length-d),sag=Math.sqrt(3*d*slack/8),wind=V(...WIND);
  let down=V(0,-1,0).addScaledVector(ax,ax.y);
  if(down.lengthSq()<.02)down.copy(wind).addScaledVector(ax,-wind.dot(ax));
  down.normalize();
  const side=V(0,0,0).crossVectors(ax,down).normalize(),base=out.position.length/3;
  for(let i=0;i<=SEGMENTS;i++){
    const u=i/SEGMENTS,bend=4*u*(1-u),belly=6.75*u*(1-u)*(1-u),c=a.clone().lerp(b,u).addScaledVector(down,bend*(sag+d*.004)).addScaledVector(wind,belly*d*bow);
    for(let j=0;j<SIDES;j++){
      const turn=j/SIDES*6.2832,nx=down.x*Math.cos(turn)+side.x*Math.sin(turn),ny=down.y*Math.cos(turn)+side.y*Math.sin(turn),nz=down.z*Math.cos(turn)+side.z*Math.sin(turn);
      out.position.push(c.x+nx*radius,c.y+ny*radius,c.z+nz*radius);out.normal.push(nx,ny,nz);out.sway.push(...sway);
    }
  }
  for(let i=0;i<SEGMENTS;i++)for(let j=0;j<SIDES;j++){
    const p=base+i*SIDES+j,q=base+i*SIDES+(j+1)%SIDES;
    out.index.push(p,q,q+SIDES,p,q+SIDES,p+SIDES);
  }
}
const ropes=()=>({position:[],normal:[],index:[],sway:[]});
export const ropeArrays=out=>({position:new Float32Array(out.position),normal:new Float32Array(out.normal),sway:new Float32Array(out.sway),index:new Uint32Array(out.index)});

// model after layoutCity. Returns
//   meshes: {town, moored, drift}: {first,count,position,normal,color,uv} (windows from `first`)
//   ropes: the one rope each roped house shows, and the trunks of the bunches
//   shadows: {position,uv,soft}: the soft shadow each floating house drops on the ground
//   houses: every house with centre, radius (for choosing) and its part of a mesh
//   ropesOf(house): the ropes to draw over the rest when it is chosen (all of them, hidden ones too)
// far: a house leaving that is older than this many days is built without its underside;
// tiny: older than this, as one mass. Both are too small in every view to show more.
export function buildCity(model,{far=5,tiny=9}={}){
  const {ground,moored,drift}=model,records={};
  for(const house of drift){house.far=house.age>=far;house.tiny=house.age>=tiny}
  for(const house of [...ground,...moored,...drift])records[house.id]=house;
  const build=houseBuilder(records),soups={town:new Soup(),moored:new Soup(),drift:new Soup()},houses=[];
  const part=(mesh,from,windows)=>({mesh,first:from,count:soups[mesh].p.length/3-from,windowFirst:windows,windowCount:soups[mesh].wq.length-windows});
  const add=(mesh,house,matrix,weight,floating)=>{
    const soup=soups[mesh],from=soup.p.length/3,windows=soup.wq.length,info=build(soup,matrix,house.id,weight,floating);
    return {info,part:part(mesh,from,windows)};
  };
  const shadow={position:[],uv:[],soft:[]};
  // A floating house's shadow: one sun drops it. The higher the house, the softer and fainter.
  const drop=(p,w,d,turn,bottom)=>{
    const h=Math.max(0,p[1]-bottom),soft=Math.min(.62,.07+h*.011),grow=1+soft*.9,gx=p[0]-SDIR[0]/SDIR[1]*h,gz=p[2]-SDIR[2]/SDIR[1]*h;
    const hw=w*grow/2,hd=d*grow/2,c=Math.cos(turn),s=Math.sin(turn),strength=.5/(1+h*.02);
    for(const [kx,kz] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
      const lx=kx*hw,lz=kz*hd;
      shadow.position.push(gx+lx*c+lz*s,.03,gz-lx*s+lz*c);shadow.uv.push(kx,kz);shadow.soft.push(strength,soft);
    }
  };
  for(const house of ground){
    const made=add('town',house,new Mat4().makeRotationY(house.turn).setPosition(house.x,0,house.z),house.w,false);
    house.top=made.info.top;
    houses.push({house,part:made.part,centre:[house.x,made.info.top*.5,house.z],radius:Math.max(made.info.w,made.info.d,made.info.top)*.55});
  }
  // The lot a house left behind: what is left of the footing, and bare earth.
  const town=soups.town;
  for(const house of drift){
    if(!house.lot)continue;
    const id=house.id,w=1.3+hash(id,3)*1.2,d=1.2+hash(id,4)*.8,t=.11,m=new Mat4().makeRotationY(hash(id,13)*6.28).setPosition(house.lot[0],0,house.lot[1]);
    const at=(x,y,z)=>V(x,y,z).applyMatrix4(m);
    town.quad(at(-w/2,.02,d/2),at(w/2,.02,d/2),at(w/2,.02,-d/2),at(-w/2,.02,-d/2),LOT[Math.floor(hash(id,80)*3)]);
    if(hash(id,81)<.8)box(town,m,-w/2,0,d/2-t,w/2*(hash(id,85)<.5?1:.3),.07+.12*hash(id,86),d/2,BASE,BASE,false);
    if(hash(id,82)<.7)box(town,m,-w/2,0,-d/2,w/2,.06+.1*hash(id,87),-d/2+t,BASE,BASE,false);
    if(hash(id,83)<.7)box(town,m,-w/2,0,-d/2,-w/2+t,.06+.12*hash(id,88),d/2*(hash(id,89)<.5?1:.2),BASE,BASE,false);
    if(hash(id,84)<.6)box(town,m,w/2-t,0,-d/2,w/2,.08+.1*hash(id,90),d/2,BASE,BASE,false);
  }
  for(const house of drift){
    const tilt=new Mat4().makeRotationFromEuler((hash(house.id,41)-.5)*.14,house.turn,(hash(house.id,42)-.5)*.14).setPosition(...house.pos);
    const made=add('drift',house,tilt,1,true);
    drop(house.pos,made.info.w*1.25,made.info.d*1.25,house.turn,made.info.dep);
    houses.push({house,part:made.part,centre:[house.pos[0],house.pos[1]+made.info.h*.4,house.pos[2]],radius:Math.max(made.info.w,made.info.d,made.info.h)*.6});
  }
  const roofOf=i=>V(ground[i].x,ground[i].top-.05,ground[i].z);
  const shown=ropes(),bunches=new Map(),swaying=[],bunchLength=new Map();
  for(const house of moored)if(house.bunch!==null)bunchLength.set(house.bunch,Math.max(bunchLength.get(house.bunch)||0,house.length));
  const bunchReach=new Map();
  for(const house of moored)if(house.bunch!==null)bunchReach.set(house.bunch,Math.min(bunchReach.get(house.bunch)??1e9,house.length*house.dir[1]*.8));
  for(const house of moored){
    const from=roofOf(house.anchor),bow=house.bow=bowOf(house.length,house.id,house.lean),p=from.clone().addScaledVector(V(...house.dir),house.length*(house.bunch===null?reachOf(bow):1));
    const tilt=new Mat4().makeRotationFromEuler(-house.th*.35*Math.sin(house.ph),house.turn,house.th*.35*Math.cos(house.ph)).setPosition(p);
    const made=add('moored',house,tilt,1,true);
    // A bunch drifts together: its reach is that of its lowest house, so that every house of it moves whole.
    house.sway=house.bunch===null?swayOf(from.y,p.y-made.info.dep*.6-from.y,house.length,house.id):swayOf(from.y,bunchReach.get(house.bunch),bunchLength.get(house.bunch),ground[house.bunch].id);
    swaying.push([made.part,house.sway]);
    house.pos=[p.x,p.y,p.z];house.tie=p.clone();house.tie.y-=made.info.dep*.6;house.drop=made.info.dep*.6;
    drop(house.pos,made.info.w*1.25,made.info.d*1.25,house.turn,made.info.dep);
    houses.push({house,part:made.part,centre:[p.x,p.y+made.info.h*.4,p.z],radius:Math.max(made.info.w,made.info.d,made.info.h)*.6});
    if(house.bunch===null)rope(shown,from,house.tie,from.distanceTo(house.tie),bow,ROPE,house.sway);
    else{if(!bunches.has(house.bunch))bunches.set(house.bunch,[]);bunches.get(house.bunch).push(house)}
  }
  // A bunch: one thicker trunk from the roof to a knot, then a rope to each house.
  for(const [anchor,list] of bunches){
    const from=roofOf(anchor),knot=V(0,0,0);
    for(const house of list)knot.add(house.tie);
    knot.multiplyScalar(1/list.length).sub(from).multiplyScalar(.5).add(from);
    rope(shown,from,knot,from.distanceTo(knot),.035,ROPE*(.9+.5*Math.sqrt(list.length)),list[0].sway);
    for(const house of list){house.knot=knot;rope(shown,knot,house.tie,knot.distanceTo(house.tie),house.bow*.75,ROPE*.8,house.sway)}
  }
  // Every rope of a house, for when it is chosen. `only`: just the rope to that ground house.
  const ropesTo=(out,house,only=null)=>{
    house.to.forEach((to,i)=>{
      if(only!==null&&to!==only)return;
      const from=roofOf(to);
      if(i===0&&house.knot){rope(out,roofOf(house.anchor),house.knot,roofOf(house.anchor).distanceTo(house.knot),.035,ROPE*1.6,house.sway);rope(out,house.knot,house.tie,house.knot.distanceTo(house.tie),house.bow*.75,ROPE,house.sway)}
      // A rope to another page swings with the house at its far end and is still on the roof it is tied to.
      else rope(out,from,house.tie,from.distanceTo(house.tie)*(i?1.03:1),i?house.bow*(.8+.5*hash(house.id,41+i)):house.bow,ROPE,[from.y,Math.max(1,Math.min(house.tie.y-from.y,i?1e9:house.sway[1])),house.sway[2]]);
    });
  };
  const byId=new Map(houses.map(one=>[one.house.id,one]));
  // What stays clear when a house is chosen: itself, what it is roped to, and what is roped to it.
  function chosen(one){
    const out=ropes(),parts=[one.part],{house}=one;
    if(house.kind==='moored'){ropesTo(out,house);for(const to of house.to)parts.push(byId.get(ground[to].id).part)}
    if(house.kind==='ground'){
      const me=ground.indexOf(house);
      for(const other of moored)if(other.to.includes(me)){ropesTo(out,other,me);parts.push(byId.get(other.id).part)}
    }
    return {parts,ropes:ropeArrays(out)};
  }
  const meshes={};
  for(const name of Object.keys(soups))meshes[name]=soups[name].geo();
  // Only the roped houses sway: each vertex of one carries its house's swing.
  const sway=new Float32Array(meshes.moored.count*3),fill=(first,count,value)=>{for(let i=first;i<first+count;i++)sway.set(value,i*3)};
  for(const [part,value] of swaying){fill(part.first,part.count,value);fill(meshes.moored.first+part.windowFirst*6,part.windowCount*6,value)}
  meshes.moored.sway=sway;
  return {meshes,ropes:ropeArrays(shown),houses,chosen,
    shadows:{position:new Float32Array(shadow.position),uv:new Float32Array(shadow.uv),soft:new Float32Array(shadow.soft)}};
}
