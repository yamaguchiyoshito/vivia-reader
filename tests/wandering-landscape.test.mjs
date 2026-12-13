import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLandscapeGeometry,roadDistance,scenicField} from '../apps/reader/src/experiences/wandering/model/terrain.js';
import {validateLandscape,isOccluded,junctionSamples,terrainClearance,articleProjection} from '../apps/reader/src/experiences/wandering/model/visibility.js';
import {heightAt,along,distance,projectPoint,unprojectAt} from '../apps/reader/src/experiences/wandering/model/geometry.js';
import {LANDSCAPE_SPEC as L,WALK_SPEC as S} from '../apps/reader/src/experiences/wandering/design/tokens.js';
import {createWalk} from '../apps/reader/src/experiences/wandering/model/walk.js';
import {windAt,generateScenery,grassTriangles,detailTriangles} from '../apps/reader/src/experiences/wandering/rendering/landscape.js';
import {rasterTriangle,terrainTiles} from '../apps/reader/src/experiences/wandering/rendering/renderer.js';

test('100 geometry seeds: opposing junctions occluded, visible local paths and walkable grades',()=>{
 let min=Infinity,max=0,pairs=0,failures=[];
 for(let seed=0;seed<L.review.seedCount;seed++){
  const world=buildLandscapeGeometry(seed),v=validateLandscape(world);
  if(!v.ok)failures.push({seed,...v});
  min=Math.min(min,v.minClearance);max=Math.max(max,v.maxGrade);pairs+=v.pairs;
 }
 console.log('LANDSCAPE geometry',JSON.stringify({seeds:L.review.seedCount,minClearance:min,maxGrade:max,pairs,failures}));
 assert.deepEqual(failures,[]);
});
test('terrain triangles and depth projection use the same height / camera geometry',()=>{
 const world=buildLandscapeGeometry(42),ter=world.terrain,{cell,min,n,heights}=ter;
 const i=120,j=120,k=j*n+i;
 assert.ok(Math.abs(heightAt(ter,min+(i+.25)*cell,min+(j+.25)*cell)-(heights[k]+.25*(heights[k+1]-heights[k])+.25*(heights[k+n]-heights[k])))<1e-6);
 const cam={x:0,y:1.42,z:0,yaw:.3},p={x:1.2,y:1,z:4},q=projectPoint(800,500,cam,p);
 assert.ok(q);const back=unprojectAt(800,500,cam,q.x,q.y,q.depth);
 for(const key of ['x','y','z'])assert.ok(Math.abs(p[key]-back[key])<1e-7);
 const jn=world.detours[0],eye=junctionSamples(world,jn,false,true)[0],probe=junctionSamples(world,jn,true,false)[0];
 assert.ok(terrainClearance(eye,probe,ter,.12)>=.12);assert.equal(isOccluded(eye,probe,world),true);
});
test('depth rasterization is independent of draw order',()=>{
 const W=20,H=20,color=new Uint32Array(W*H),depth=new Float32Array(W*H);
 const pts=z=>[{x:1,y:1,depth:z},{x:18,y:1,depth:z},{x:1,y:18,depth:z}];
 rasterTriangle(color,depth,W,H,...pts(3),111);rasterTriangle(color,depth,W,H,...pts(9),222);
 assert.equal(color[5*W+5],111);assert.ok(Math.abs(depth[5*W+5]-1/3)<1e-6);
 color.fill(0);depth.fill(0);rasterTriangle(color,depth,W,H,...pts(9),222);rasterTriangle(color,depth,W,H,...pts(3),111);assert.equal(color[5*W+5],111)
});
test('opaque material triangles occlude articles; an article in front remains visible',()=>{
 const terrain={min:-10,cell:1,n:21,heights:new Float32Array(21*21)},cam={x:0,y:1.42,z:0,yaw:0};
 const a={x:-2,y:0,z:3},b={x:2,y:0,z:3},c={x:2,y:3,z:3},d={x:-2,y:3,z:3};
 const world={terrain,opaqueMeshes:[{bounds:{minX:-2,maxX:2,minZ:3,maxZ:3},triangles:[{a,b,c},{a,b:c,c:d}]}]};
 assert.equal(articleProjection(800,500,cam,world,{x:0,y:1,z:5},80,44),null);
 assert.ok(articleProjection(800,500,cam,world,{x:0,y:1,z:2},80,44));
});
test('sampled arc interpolation follows the road even through multiple edges',()=>{
 const w={pages:[]},walk=createWalk(w,42),origin=walk.location;
 assert.ok(walk.move(9,100,false));
 for(let t=100;t<=350;t+=10){const p=walk.advance(t);assert.ok(roadDistance(walk.space,p.x,p.z)<.11);assert.ok(Math.abs(p.y-heightAt(walk.space.terrain,p.x,p.z)-S.eyeHeight)<1e-6)}
 walk.move(-9,400,true);assert.deepEqual(walk.location,origin);
});
test('scenery is fixed, material geometry finite and wind uses bounded envelopes',()=>{
 const w=buildLandscapeGeometry(42),a=generateScenery(w),b=generateScenery(w);assert.deepEqual(a,b);
 assert.ok(a.places.some(p=>p.kind==='tree'));assert.ok(a.places.some(p=>p.kind==='stone'));assert.ok(a.places.some(p=>p.kind==='water'));
 for(const m of a.opaqueMeshes)for(const t of m.triangles)for(const p of [t.a,t.b,t.c])assert.ok([p.x,p.y,p.z].every(Number.isFinite));
 for(const p of a.places.filter(p=>p.kind!=='water'))assert.ok(roadDistance(w,p.x,p.z)>.3);
 const patch=a.grassPatches[0];assert.deepEqual(grassTriangles(patch,{strength:0,angle:1}),grassTriangles(patch,{strength:0,angle:3}));
 let active=0,quiet=0;for(let t=0;t<=600;t++){const a=windAt(t,42);assert.ok(a.strength>=0&&a.strength<=1);if(a.strength)active++;else quiet++}assert.ok(active>0&&quiet>active)
});

test('road is a continuous ground-material union, with no depth-overlapping strip',async()=>{
 const {buildGroundMaterial,roadCoverage,sampleGround,bakedGroundPixel}=await import('../apps/reader/src/experiences/wandering/rendering/ground.js');
 const w=buildLandscapeGeometry(42);Object.assign(w,generateScenery(w));const g=buildGroundMaterial(w);
 for(const edge of w.edges.values()){
  for(const p of edge.samples)assert.ok(roadCoverage(g,p.x,p.z)>.80,'center gap '+edge.id);
 }
 for(const junction of w.detours){
  const p=w.nodes.get(junction.entry);assert.ok(roadCoverage(g,p.x,p.z)>.93);
  const q=w.nodes.get(junction.exit);assert.ok(roadCoverage(g,q.x,q.z)>.93);
 }
 assert.ok(roadCoverage(g,0,0)<.01);
 const p=w.nodes.get(w.start),rgb=sampleGround(g,p.x,p.z,[0,0,0]);assert.ok(rgb.every(x=>Number.isFinite(x)&&x>=0&&x<=255));
 const pixel=bakedGroundPixel(g,p.x,p.z,true);for(const [i,shift] of [0,8,16].entries())assert.ok(Math.abs(((pixel>>>shift)&255)-rgb[i])<15);
});
test('fine branches and leaves respond to the same bounded wind, not their own clocks',()=>{
 const world=buildLandscapeGeometry(42),scene=generateScenery(world);
 const tree=scene.opaqueMeshes.find(m=>m.kind==='tree'&&m.details?.length);
 assert.ok(tree);const geometry=JSON.stringify(tree.triangles);
 for(const kind of ['branch','leaf']){
  const d=tree.details.find(v=>v.kind===kind);assert.ok(d);
  const still=detailTriangles(d,{strength:0,angle:0});
  assert.deepEqual(still,detailTriangles(d,{strength:0,angle:2}));
  assert.notDeepEqual(still,detailTriangles(d,{strength:.7,angle:1}));
  assert.deepEqual(still,detailTriangles(d,{strength:0,angle:1}));
 }
 assert.equal(JSON.stringify(tree.triangles),geometry);
});

test('terrain tiles cover every cell once without changing geometric resolution',()=>{
 const terrain={n:26,min:-10,cell:.45},tiles=terrainTiles(terrain,12),seen=new Uint8Array(25*25);
 for(const t of tiles)for(let j=t.j;j<t.j1;j++)for(let i=t.i;i<t.i1;i++)seen[j*25+i]++;
 assert.ok(seen.every(n=>n===1));
});
test('depth-only terrain raster preserves existing pigment until shading',()=>{
 const W=12,H=12,buffer=new Uint32Array(W*H).fill(444),depth=new Float32Array(W*H);
 rasterTriangle(buffer,depth,W,H,{x:0,y:0,depth:3},{x:11,y:0,depth:3},{x:0,y:11,depth:3},null);
 assert.equal(buffer[3*W+3],444);assert.ok(Math.abs(depth[3*W+3]-1/3)<1e-6);
});

test('tree silhouettes, rooted undergrowth and opaque geometry remain deterministic',()=>{
 const world=buildLandscapeGeometry(42),a=generateScenery(world);
 const trees=a.opaqueMeshes.filter(m=>m.kind==='tree');
 assert.ok(trees.length>0);assert.ok(a.opaqueMeshes.some(m=>m.kind==='shrub'));
 assert.ok(new Set(trees.map(t=>t.shape.style<.34?0:t.shape.style<.72?1:2)).size===3);
 for(const t of trees){
  assert.ok(t.shape.height>0&&t.shape.spread>0);
  assert.ok(t.triangles.length>0&&t.triangles.length<1800);
  const p=a.places.find(p=>p.id===t.id);assert.ok(p);
  assert.ok(Math.abs(t.bounds.minY-p.y)<.1);
 }
 for(const p of a.places.filter(p=>p.kind==='tree'||p.kind==='shrub')){
  assert.ok(roadDistance(world,p.x,p.z)>.32);
 }
});
