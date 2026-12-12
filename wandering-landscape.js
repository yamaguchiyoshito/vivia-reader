import {LANDSCAPE_SPEC as L} from './wandering-tokens.js?v=vds0150-landscape3';
import {clamp,mix,smooth,heightAt,distance} from './wandering-geometry.js?v=vds0150-landscape3';
import {roadDistance,scenicField} from './wandering-terrain.js?v=vds0150-landscape3';
import {seededRandom} from './world-encounter.js';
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
// Asymmetric low-poly organic surfaces; shared by rendering and line-of-sight tests.
function lobe(c,rx,ry,rz,seed,base,light,segments=14,rings=6,organic=true){
 const rng=seededRandom(seed),rows=[],out=[],phase=rng()*TAU;
 for(let j=0;j<=rings;j++){
  const phi=Math.PI*j/rings,row=[];
  for(let i=0;i<segments;i++){
   const theta=TAU*i/segments,warp=1+.095*Math.sin(theta*3+phase)*Math.sin(phi)+.065*Math.sin(theta*5+phi*3+phase)+.035*Math.cos(theta*7-phi*2);
   row.push({x:c.x+rx*Math.sin(phi)*Math.cos(theta)*warp,y:c.y+ry*Math.cos(phi)*(1+.07*Math.cos(theta+phase)),z:c.z+rz*Math.sin(phi)*Math.sin(theta)*warp})}
  rows.push(row)
 }
 for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
  const k=(i+1)%segments,a=rows[j][i],b=rows[j][k],d=rows[j+1][i],e=rows[j+1][k];
  const shade=organic?clamp(.38+.17*(1-j/rings)+.045*Math.sin(i/segments*TAU+phase),.12,.85):clamp(.16+.55*(1-j/rings)+.12*Math.sin(i/segments*TAU+phase),.03,.85),color=colorMix(base,light,shade);
  if(j>0)out.push(tri(a,d,b,color));if(j<rings-1)out.push(tri(b,d,e,color))
 }return out;
}
function tree(place){
 const {x,y,z,scale,seed}=place,rng=seededRandom(seed);
 // Distinct silhouettes, not the same tree stamp at different scales.
 const style=rng(),height=(style<.33?2.45:style<.72?2.95:1.85)+(style<.33?2.1:style<.72?2.6:1.65)*scale;
 const spread=style<.33?1:style<.72?.72:1.14,turn=rng()*TAU,lean=.13+rng()*(style<.72?.37:.70);
 const baseLeaf=colorMix(PALETTE.leaf,PALETTE.grass,style<.33?.22:style<.72?.03:.32);
 const root={x,y,z},low={x:x+Math.sin(turn)*lean*.14,y:y+height*.22,z:z+Math.cos(turn)*lean*.14},mid={x:x+Math.sin(turn)*lean*.4,y:y+height*.46,z:z+Math.cos(turn)*lean*.4},top={x:x+Math.sin(turn)*lean,y:y+height*.92,z:z+Math.cos(turn)*lean};
 const triangles=[...taper(root,low,.13*scale,.091*scale,PALETTE.branch,7),...taper(low,mid,.091*scale,.055*scale,PALETTE.branch,7),...taper(mid,top,.055*scale,.012,PALETTE.branch,7)];
 const foliage=[],details=[];
 // Irregular boughs and several overlapping, low contrast foliage masses rather than circles.
 for(let i=0;i<(style<.33?4:style<.72?3:5);i++){
  const a=turn+i*2.4+(rng()-.5)*.75,reach=(.55+rng()*.46)*scale*spread,base={...mid,y:y+height*(.35+i*.075)},tip={x:x+Math.cos(a)*reach,y:y+height*(.57+i*.067+(rng()-.5)*.075),z:z+Math.sin(a)*reach};
  triangles.push(...taper(base,tip,.042*scale,.006,PALETTE.branch));
  const c={...tip,y:tip.y+.15*scale},w=(.47+rng()*.28)*scale*spread,tone=colorMix(baseLeaf,PALETTE.leafLight,rng()*.5);
  foliage.push(...lobe(c,w,(style<.33?.65:style<.72?.96:.52)*w,w*.84,(seed+i*137)>>>0,tone,PALETTE.leafLight,14,6));
  for(let j=0;j<2;j++){
   const theta=a+(j?1:-1)*(.55+rng()*.55),extra={x:c.x+Math.cos(theta)*w*.76,y:c.y+(rng()-.35)*w*.66,z:c.z+Math.sin(theta)*w*.76},size=w*(.38+rng()*.19);
   foliage.push(...lobe(extra,size,size*.72,size*.83,(seed+i*137+j*311+19)>>>0,tone,PALETTE.leafLight,10,5));
   const twig={x:tip.x+Math.cos(theta)*w*.85,y:tip.y-.08*scale,z:tip.z+Math.sin(theta)*w*.85},end={x:twig.x+Math.cos(theta)*.32*scale,y:twig.y+.19*scale,z:twig.z+Math.sin(theta)*.32*scale};
   details.push({kind:'branch',base:tip,mid:twig,tip:end,width:.014*scale,color:PALETTE.branch});
   for(let k=0;k<3;k++){
    const phi=theta+(k-1)*.68,leafBase={x:mix(twig.x,end.x,(k+1)/4),y:mix(twig.y,end.y,(k+1)/4),z:mix(twig.z,end.z,(k+1)/4)};
    details.push({kind:'leaf',base:leafBase,angle:phi,length:(.12+rng()*.11)*scale,width:(.043+rng()*.026)*scale,color:colorMix(tone,PALETTE.leafLight,.3+rng()*.45)});
   }
  }
 }
 foliage.push(...lobe({...top,y:top.y-.09},.65*scale*spread,.64*scale*(style<.72?1:.65),.61*scale*spread,seed^0xa151,baseLeaf,PALETTE.leafLight,16,7));
 return {...mesh(place.id,'tree',[...triangles,...foliage]),details};
}
function stone(place){
 const {x,y,z,scale,seed}=place,c={x,y:y+.20*scale,z};
 return mesh(place.id,'stone',lobe(c,.57*scale,.36*scale,.43*scale,seed,PALETTE.stoneShade,PALETTE.stoneLight,9,4,false));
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
  places.push(place);if(kind==='tree')opaqueMeshes.push(tree(place));else if(kind==='stone')opaqueMeshes.push(stone(place));else grassPatches.push(grass(place));
 }
 // Place rooted groups from a continuous density field. Keep the road clear.
 // Deterministic cluster geometry remains fixed when the camera turns or revisits.
 for(let i=0;i<world.mainEdges.length;i++){
  const n=world.nodes.get('m'+i),f=scenicField(world,n.x,n.z);
  const angle=Math.atan2(n.z,n.x),base=rng()*TAU;
  const count=3+Math.round(f.density*8);
  for(let j=0;j<count;j++){
   const a=base+j*2.39,off=2.1+rng()*7.2,p={x:n.x+Math.cos(a)*off,z:n.z+Math.sin(a)*off};
   const treeChance=f.density*.86;
   const kind=rng()<treeChance?'tree':rng()<.12?'stone':'grass',scale=kind==='tree'?.66+rng()*.65:.65+rng()*.65,clear=kind==='tree'?1.9*scale:kind==='stone'?.70*scale:.35;
   if(roadDistance(world,p.x,p.z)<L.visibility.roadClearance+clear)continue;
   if(places.some(q=>distance(q,p)<(kind==='tree'&&q.kind==='tree'?1.75:.52)))continue;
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
