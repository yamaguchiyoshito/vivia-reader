import {LANDSCAPE_SPEC as L} from '../design/tokens.js?v=vds0150-landscape5';
import {clamp,mix,smooth,heightAt,distance} from '../model/geometry.js?v=vds0150-landscape5';
import {roadDistance,scenicField} from '../model/terrain.js?v=vds0150-landscape5';
import {seededRandom} from '../../../../../../world-encounter.js';
const TAU=2*Math.PI,P=L.palette;
export const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
export const PALETTE=Object.fromEntries(Object.entries(P).map(([k,v])=>[k,rgb(v)]));
export const colorMix=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
function tri(a,b,c,color,opacity=1){return{a,b,c,color,opacity}}
function mesh(id,kind,triangles){
 const bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,minY:Infinity,maxY:-Infinity};
 for(const t of triangles)for(const p of [t.a,t.b,t.c]){
  bounds.minX=Math.min(bounds.minX,p.x);bounds.maxX=Math.max(bounds.maxX,p.x);bounds.minZ=Math.min(bounds.minZ,p.z);bounds.maxZ=Math.max(bounds.maxZ,p.z);bounds.minY=Math.min(bounds.minY,p.y);bounds.maxY=Math.max(bounds.maxY,p.y)}
 return{id,kind,triangles,bounds};
}
function taper(a,b,r1,r2,color,sides=5){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dy,dz)||1;
 const u=Math.abs(dy/len)<.9?{x:-dz,z:dx,y:0}:{x:1,y:0,z:0},ul=Math.hypot(u.x,u.y,u.z)||1;
 const U={x:u.x/ul,y:u.y/ul,z:u.z/ul},V={x:(dy*U.z-dz*U.y)/len,y:(dz*U.x-dx*U.z)/len,z:(dx*U.y-dy*U.x)/len};
 const ring=(p,r,i)=>{const a=i/sides*TAU;return{x:p.x+r*(U.x*Math.cos(a)+V.x*Math.sin(a)),y:p.y+r*(U.y*Math.cos(a)+V.y*Math.sin(a)),z:p.z+r*(U.z*Math.cos(a)+V.z*Math.sin(a))}};
 const out=[];for(let i=0;i<sides;i++){
  const p=ring(a,r1,i),q=ring(a,r1,i+1),r=ring(b,r2,i),s=ring(b,r2,i+1),c=colorMix(color,PALETTE.groundLight,.06+.11*(i/sides));
  out.push(tri(p,q,r,c),tri(q,s,r,c),tri(b,r,s,c))}
 return out;
}
// Closed organic meshes with shared pole vertices and softly varied tone.
function lobe(c,rx,ry,rz,seed,base,light,segments=16,rings=6,organic=true){
 const rng=seededRandom(seed),rows=[],out=[],phase=rng()*TAU;
 const north={x:c.x+rx*.07*Math.cos(phase),y:c.y+ry,z:c.z+rz*.07*Math.sin(phase)},south={x:c.x-rx*.03*Math.cos(phase),y:c.y-ry,z:c.z-rz*.03*Math.sin(phase)};
 rows.push(Array(segments).fill(north));
 for(let j=1;j<rings;j++){
  const phi=Math.PI*j/rings,row=[],s=Math.sin(phi);
  for(let i=0;i<segments;i++){
   const theta=TAU*i/segments,warp=1+(organic?.12:.075)*Math.sin(theta*3+phase)*s+.055*Math.cos(theta*5-phi*2+phase)+.035*Math.sin(theta*7+phi*2);
   row.push({x:c.x+rx*(s*Math.cos(theta)*warp+.06*Math.cos(phi+phase)),y:c.y+ry*(Math.cos(phi)+.055*s*Math.cos(theta*3+phase)),z:c.z+rz*(s*Math.sin(theta)*warp+.045*Math.sin(phi+phase))});
  }rows.push(row)
 }
 rows.push(Array(segments).fill(south));
 for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
  const k=(i+1)%segments,a=rows[j][i],b=rows[j][k],d=rows[j+1][i],e=rows[j+1][k];
  const shade=organic?clamp(.14+.55*Math.pow(1-(j+.5)/rings,.8)+.055*Math.sin(i/segments*TAU+phase),.09,.83):clamp(.10+.64*(1-j/rings)+.1*Math.sin(i/segments*TAU+phase),.04,.9),color=colorMix(base,light,shade);
  if(j>0)out.push(tri(a,d,b,color));if(j<rings-1)out.push(tri(b,d,e,color))
 }return out;
}
// Swept trunk: one curved, tapering structure with continuous shared rings.
function trunkSweep(points,radii,color,seed){
 const sides=8,phase=(seed%4096)/4096*TAU,rows=points.map((p,j)=>Array.from({length:sides},(_,i)=>{
  const a=phase+TAU*i/sides,r=radii[j]*(1+.10*Math.sin(a*3+j*.31));
  return{x:p.x+Math.cos(a)*r,y:p.y,z:p.z+Math.sin(a)*r};
 })),out=[];
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<sides;i++){
  const k=(i+1)%sides,a=rows[j][i],b=rows[j][k],c=rows[j+1][i],d=rows[j+1][k];
  const shade=.04+.14*(.5+.5*Math.cos(phase+TAU*(i+.5)/sides-.8)),tone=colorMix(color,PALETTE.stoneLight,shade);
  out.push(tri(a,b,c,tone),tri(b,d,c,tone));
 }
 return out
}
function tree(place){
 const {x,y,z,scale:s,seed}=place,rng=seededRandom(seed),style=rng();
 const height=(style<.34?3.35:style<.72?4.5:2.9)*s;
 const spread=(style<.34?1.13:style<.72?.77:1.34)*s;
 const turn=rng()*TAU,lean=(.22+rng()*.35)*s,bend=(rng()-.5)*.23*s;
 const baseLeaf=colorMix(PALETTE.leaf,PALETTE.grass,style<.34?.20:style<.72?.07:.31);
 const trunkAt=t=>({x:x+Math.cos(turn)*lean*t*t+Math.sin(turn)*bend*Math.sin(Math.PI*t),y:y+height*t,z:z+Math.sin(turn)*lean*t*t-Math.cos(turn)*bend*Math.sin(Math.PI*t)});
 const ts=[0,.045,.19,.37,.57,.75,.91],points=ts.map(trunkAt);
 const triangles=trunkSweep(points,[.19,.13,.105,.079,.055,.031,.006].map(v=>v*s),PALETTE.branch,seed),foliage=[],details=[];
 // A central crown and overlapping branches: foliage belongs to one tree, not separate balloons.
 const crown=trunkAt(.75);
 foliage.push(...lobe(crown,spread*.86,height*.245,spread*.72,seed^0xa151,baseLeaf,PALETTE.leafLight,18,7));
 const n=style<.34?5:style<.72?4:6;
 for(let i=0;i<n;i++){
  const angle=turn+i*TAU/n+(rng()-.5)*.72,reach=spread*(.55+rng()*.34),start=trunkAt(.34+rng()*.24);
  const mid={x:mix(start.x,crown.x,.3)+Math.cos(angle)*reach*.42,y:start.y+height*(.12+rng()*.07),z:mix(start.z,crown.z,.3)+Math.sin(angle)*reach*.42};
  const tip={x:crown.x+Math.cos(angle)*reach,y:y+height*(.65+.19*rng()),z:crown.z+Math.sin(angle)*reach};
  const r0=(.045+rng()*.018)*s;
  triangles.push(...taper(start,mid,r0,r0*.59,PALETTE.branch,5),...taper(mid,tip,r0*.59,.006*s,PALETTE.branch,5));
  const tone=colorMix(baseLeaf,PALETTE.leafLight,.04+rng()*.26),w=spread*(.41+rng()*.16);
  const mass={...tip,y:tip.y+height*.035};
  foliage.push(...lobe(mass,w,height*(.105+rng()*.055),w*.77,seed+i*397+113,tone,PALETTE.leafLight,13,5));
  for(let j=0;j<2;j++){
   const a=angle+(j?1:-1)*(.5+rng()*.45),twig={x:tip.x+Math.cos(a)*w*.71,y:tip.y+height*.02,z:tip.z+Math.sin(a)*w*.71};
   const end={x:twig.x+Math.cos(a)*w*.56,y:twig.y+(rng()-.2)*.28*s,z:twig.z+Math.sin(a)*w*.56};
   details.push({kind:'branch',base:tip,mid:twig,tip:end,width:.012*s,color:PALETTE.branch});
   for(let k=0;k<4;k++){
    const f=(k+1)/5,phi=a+(k%2?1:-1)*(.58+rng()*.56),leafBase={x:mix(twig.x,end.x,f),y:mix(twig.y,end.y,f),z:mix(twig.z,end.z,f)};
    details.push({kind:'leaf',base:leafBase,angle:phi,length:(.095+rng()*.11)*s,width:(.032+rng()*.026)*s,color:colorMix(tone,PALETTE.leafLight,.25+rng()*.35)});
   }
  }
 }
 return {...mesh(place.id,'tree',[...triangles,...foliage]),details,shape:{height,spread,style}};
}
function stone(place){
 const {x,y,z,scale,seed}=place,c={x,y:y+.15*scale,z};
 return mesh(place.id,'stone',lobe(c,.65*scale,.31*scale,.49*scale,seed,PALETTE.stoneShade,PALETTE.stoneLight,11,4,false));
}
function shrub(place){
 const {x,y,z,scale:s,seed}=place,rng=seededRandom(seed),triangles=[],angle=rng()*TAU;
 for(let i=0;i<3;i++){
  const a=angle+i*2.4,r=i?.30*s:0,c={x:x+Math.cos(a)*r,y:y+(.25+rng()*.09)*s,z:z+Math.sin(a)*r};
  triangles.push(...lobe(c,(.36+rng()*.15)*s,(.30+rng()*.12)*s,.37*s,seed+i*149,PALETTE.grass,PALETTE.leafLight,10,4))
 }
 return mesh(place.id,'shrub',triangles)
}
function grass(place){
 const rng=seededRandom(place.seed),blades=[],s=place.scale;
 for(let i=0;i<5+Math.floor(rng()*4);i++){
  const a=rng()*TAU,r=rng()*.22*s,x=place.x+Math.cos(a)*r,z=place.z+Math.sin(a)*r,h=(.15+rng()*.48)*s,lean=(.07+rng()*.17)*s;
  blades.push({base:{x,y:place.y+.01,z},height:h,lean,angle:a,width:(.014+rng()*.022)*s,color:colorMix(PALETTE.grass,PALETTE.leafLight,rng()*.55)});
 }return{...place,blades};
}
export function generateScenery(world){
 const rng=seededRandom(world.seed^0xa74191),places=[],opaqueMeshes=[],grassPatches=[];
 function add(p,kind,scale){
  const place={id:'place'+places.length,kind,x:p.x,z:p.z,y:heightAt(world.terrain,p.x,p.z),scale,seed:Math.floor(rng()*4294967296)>>>0};
  if(world.ponds.some(q=>distance(p,q)<q.radius*.96))return;
  places.push(place);if(kind==='tree')opaqueMeshes.push(tree(place));else if(kind==='stone')opaqueMeshes.push(stone(place));else if(kind==='shrub')opaqueMeshes.push(shrub(place));else grassPatches.push(grass(place));
 }
 // Place rooted groups from a continuous density field. Keep the road clear.
 // Deterministic cluster geometry remains fixed when the camera turns or revisits.
 const anchors=[...world.nodes.values()].filter(n=>n.id.startsWith('m')||n.id.startsWith('d'));
 for(const n of anchors){
  const f=scenicField(world,n.x,n.z);
  const angle=Math.atan2(n.z,n.x),base=rng()*TAU;
  const count=n.id.startsWith('m')?3+Math.round(f.density*7):2+Math.round(f.density*4);
  for(let j=0;j<count;j++){
   const a=base+j*2.39,off=2.1+rng()*7.2,p={x:n.x+Math.cos(a)*off,z:n.z+Math.sin(a)*off};
   const treeChance=f.density*.86;
   const roll=rng(),kind=roll<treeChance?'tree':roll<treeChance+.085?'stone':f.density>.43&&roll<treeChance+.26?'shrub':'grass',scale=kind==='tree'?.72+rng()*.53:kind==='shrub'?.75+rng()*.65:.55+rng()*.65,clear=kind==='tree'?2.0*scale:kind==='stone'?.78*scale:kind==='shrub'?.85*scale:.35;
   if(roadDistance(world,p.x,p.z)<L.visibility.roadClearance+clear)continue;
   if(places.some(q=>distance(q,p)<(kind==='tree'&&q.kind==='tree'?1.6:kind==='shrub'?.85:.52)))continue;
   add(p,kind,scale)
  }
  // A few close grasses set bodily scale without a uniform border.
  if(rng()<.74){const side=rng()<.5?-1:1,p={x:n.x+Math.cos(angle)*side*(.9+rng()*.55),z:n.z+Math.sin(angle)*side*(.9+rng()*.55)};
   if(roadDistance(world,p.x,p.z)>.34){add(p,'grass',.48+rng()*.55);
    if(f.density>.42&&rng()<.54){const q={x:p.x+Math.cos(angle)*side*.45,z:p.z+Math.sin(angle)*side*.45};if(roadDistance(world,q.x,q.z)>.34)add(q,'grass',.3+rng()*.4)}
   }}
 }
 // Water is a horizontal mesh at basin level, clipped by the actual terrain.
 for(const [i,p] of world.ponds.entries()){
  const c={x:p.x,y:p.y,z:p.z},ts=[],count=40;
  for(let j=0;j<count;j++){const a=j/count*TAU,b=(j+1)/count*TAU,r=p.radius*1.5;
   ts.push(tri(c,{x:p.x+Math.cos(a)*r,y:p.y,z:p.z+Math.sin(a)*r},{x:p.x+Math.cos(b)*r,y:p.y,z:p.z+Math.sin(b)*r},PALETTE.water))}
  opaqueMeshes.push(mesh('water'+i,'water',ts));places.push({id:'water'+i,kind:'water',...c,scale:p.radius,seed:i});
 }
 return{places,landmarks:places,opaqueMeshes,grassPatches};
}
export function windAt(t,seed){
 const rng=seededRandom(seed^0x27c32),event=L.scenery.windEventSeconds,quiet=L.scenery.windQuietSeconds;
 let start=mix(...quiet,rng()),duration=mix(...event,rng()),angle=rng()*TAU;
 for(let i=0;i<10000&&t>start+duration;i++){start+=duration+mix(...quiet,rng());duration=mix(...event,rng());angle=rng()*TAU}
 if(t<start)return{strength:0,angle};
 const p=clamp((t-start)/duration,0,1),strength=Math.sin(Math.PI*p)**2;
 return{strength,angle};
}
export function grassTriangles(patch,wind){
 const out=[],gain=L.scenery.windGain.grass;
 for(const b of patch.blades){
  const bend=wind.strength*gain*.17*b.height,dx=Math.cos(b.angle)*b.lean,dz=Math.sin(b.angle)*b.lean,wx=Math.cos(wind.angle)*bend,wz=Math.sin(wind.angle)*bend;
  const p=b.base,m={x:p.x+dx*.26+wx*.25,y:p.y+b.height*.53,z:p.z+dz*.26+wz*.25},tip={x:p.x+dx+wx,y:p.y+b.height,z:p.z+dz+wz};
  const a={x:p.x-Math.sin(b.angle)*b.width,y:p.y,z:p.z+Math.cos(b.angle)*b.width},c={x:p.x+Math.sin(b.angle)*b.width,y:p.y,z:p.z-Math.cos(b.angle)*b.width};
  const d={x:m.x-Math.sin(b.angle)*b.width*.52,y:m.y,z:m.z+Math.cos(b.angle)*b.width*.52},e={x:m.x+Math.sin(b.angle)*b.width*.52,y:m.y,z:m.z-Math.cos(b.angle)*b.width*.52};
  out.push(tri(a,c,d,b.color),tri(c,e,d,b.color),tri(d,e,tip,b.color));
 }return out;
}

// Fine, non-occluding geometry follows the same wind; the solid canopy is
// deliberately invariant so the junction proof and article hit testing remain valid.
export function detailTriangles(detail,wind){
 const gain=L.scenery.windGain[detail.kind]??0,amp=wind.strength*gain*.058,dx=Math.cos(wind.angle)*amp,dz=Math.sin(wind.angle)*amp;
 const a=detail.base;
 if(detail.kind==='branch'){
  const b={...detail.mid,x:detail.mid.x+dx*.35,z:detail.mid.z+dz*.35},c={...detail.tip,x:detail.tip.x+dx,z:detail.tip.z+dz};
  return taper(a,b,detail.width,detail.width*.45,detail.color,3).concat(taper(b,c,detail.width*.45,.001,detail.color,3));
 }
 const theta=detail.angle+wind.strength*gain*.12,ux=Math.cos(theta),uz=Math.sin(theta),v={x:-uz,y:.38,z:ux},len=detail.length,w=detail.width;
 const b={x:a.x+ux*len*.48+v.x*w+dx*.5,y:a.y+v.y*w+.035,z:a.z+uz*len*.48+v.z*w+dz*.5};
 const c={x:a.x+ux*len*.48-v.x*w+dx*.5,y:a.y-v.y*w+.035,z:a.z+uz*len*.48-v.z*w+dz*.5};
 const d={x:a.x+ux*len+dx,y:a.y+.07,z:a.z+uz*len+dz};
 return [tri(a,b,c,detail.color),tri(b,d,c,detail.color)];
}
