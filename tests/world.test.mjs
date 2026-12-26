import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorld,seededRandom,sampleWalk,sampleBottle} from '../apps/reader/src/runtime/world/encounter.js';
import {createWalk,buildWalkingWorld,projectPoint,clipNear} from '../apps/reader/src/experiences/wandering/model/walk.js';
import {WALK_SPEC} from '../apps/reader/src/experiences/wandering/design/tokens.js';
import {createShore,shoreOpacity} from '../apps/reader/src/experiences/shoreline/model/shore.js';
import {createBottle} from '../apps/reader/src/experiences/shoreline/legacy/bottle-model.js';
import {WORLD_SPEC} from '../apps/reader/src/runtime/world/tokens.js';
const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const build=()=>makeWorld(read('shelf'),read('landscape'),read('connections'),read('catalog'));
test('snapshot identity, references and metadata are retained',()=>{
 const world=build();assert.equal(world.pages.length,world.byId.size);assert.ok(world.pages.length>=545);
 for(const p of world.pages){for(const id of [...p.incoming,...p.outgoing])assert.ok(world.byId.has(id));assert.equal(world.byId.get(p.id),p)}
 assert.ok(world.oldIds.size>0);
});
test('a fixed main loop and sparse, single rejoining detours precede walking',()=>{
 const w=build();
 for(const seed of [1,42,917,4294967295]){
  const a=buildWalkingWorld(w,seed),b=buildWalkingWorld(w,seed);assert.deepEqual(a,b);
  assert.equal(a.mainEdges.length,WALK_SPEC.mainNodeCount);
  assert.equal(a.detours.length,WALK_SPEC.maxDetours);assert.equal(a.validation.ok,true);assert.equal(a.entryOptions.size,a.detours.length);
  assert.ok([...a.nodes.values()].every(n=>n.links.length<=3));
  for(let i=0;i<a.mainEdges.length;i++){
   const e=a.edges.get(a.mainEdges[i]),next=a.edges.get(a.mainEdges[(i+1)%a.mainEdges.length]);assert.equal(e.b.id,next.a.id);
   assert.equal(a.defaultNext.get(e.a.id),e.id);
  }
  for(const [i,d] of a.detours.entries()){
   assert.equal(a.entryOptions.get(d.entry),d.edges[0]);
   assert.equal(a.edges.get(d.edges[0]).a.id,d.entry);
   assert.equal(a.edges.get(d.edges.at(-1)).b.id,d.exit);
   assert.ok(d.edges.every(id=>a.edges.get(id).kind==='detour'));
   const next=a.detours[(i+1)%a.detours.length];
   let steps=0,j=d.mainIndex;while(j!==next.mainIndex){steps+=a.edges.get(a.mainEdges[j]).length/WALK_SPEC.moveStep;j=(j+1)%a.mainEdges.length}
   assert.ok(steps>=40&&steps<=65,String(steps));
  }
  assert.ok([...a.edges.values()].some(e=>!e.articles.length));assert.ok([...a.edges.values()].some(e=>e.articles.length>=2));
  assert.ok(a.landmarks.some(x=>x.kind==='water'));
  assert.ok(a.articles.some(x=>x.source==='topic')&&a.articles.some(x=>x.source==='global'));
  for(const x of a.articles){assert.ok(w.byId.has(x.id));if(x.source==='topic')assert.ok(w.byId.get(x.id).tags.includes(x.topic))}
 }
});
test('ordinary forward input never stops at nodes or forks and consumes the full distance',()=>{
 const a=createWalk(build(),42),space=a.space,origin=a.location;
 const length=space.mainEdges.reduce((n,id)=>n+space.edges.get(id).length,0),total=length+2.25;
 const n=160,step=total/n;
 for(let i=0;i<n;i++){assert.ok(a.move(step,i*300,true));assert.notEqual(a.location.edgeId&&space.edges.get(a.location.edgeId).kind,'detour');assert.ok(a.choices().length<=1)}
 assert.equal(a.location.edgeId,space.mainEdges[0]);assert.ok(Math.abs(a.location.progress-2.25)<1e-7);
 for(let i=0;i<n;i++)assert.ok(a.move(-step,(n+i)*300,true));
 assert.deepEqual(a.location,origin);assert.equal(a.space,space);
 const p={...a.camera};a.advance(100000);assert.deepEqual(a.camera,p);
});
test('detour is optional, queued without movement, rejoined by same input and reversible',()=>{
 const w=build(),a=createWalk(w,42),origin=a.location,space=a.space;
 let total=0,clock=0;
 function step(delta){clock+=300;assert.ok(a.move(delta,clock,true));total+=delta}
 while(!a.offer()&&total<50)step(WALK_SPEC.moveStep);
 const o=a.offer();assert.ok(o);const before=a.location;
 assert.ok(a.choosePath(o.edgeId));assert.deepEqual(a.location,before);assert.equal(a.pending,o.edgeId);
 assert.ok(a.choosePath(o.edgeId));assert.equal(a.pending,null);
 assert.ok(a.choosePath(o.edgeId));a.look(30,clock+10,true);assert.equal(a.location.x,before.x);assert.equal(a.location.z,before.z);assert.notEqual(a.location.gaze,before.gaze);
 a.look(-30,clock+20,true);
 let entered=false,merged=false;
 for(let i=0;i<65;i++){step(WALK_SPEC.moveStep);const kind=a.location.edgeId&&space.edges.get(a.location.edgeId).kind;if(kind==='detour')entered=true;if(entered&&kind==='main'){merged=true;break}}
 assert.ok(entered&&merged);assert.equal(a.pending,null);
 assert.ok(a.move(-total,clock+300,true));assert.deepEqual(a.location,origin);assert.equal(a.space,space);assert.deepEqual(space,buildWalkingWorld(w,42));
});
test('perspective and near clipping are finite and do not change identity',()=>{
 const cam={x:0,z:0,yaw:0};
 for(const width of [390,768,1440]){const near=projectPoint(width,500,cam,{x:0,z:2}),far=projectPoint(width,500,cam,{x:0,z:8});assert.ok(near.y>far.y&&near.scale>far.scale);assert.equal(projectPoint(width,500,cam,{x:0,z:-1}),null)}
 const clipped=clipNear([{x:0,z:-1,h:0},{x:2,z:2,h:0},{x:1,z:2,h:0}]);assert.ok(clipped.length>=3&&clipped.every(p=>p.z>=WALK_SPEC.nearPlane&&Number.isFinite(p.x)));
});
test('selection is bounded and always uses real IDs',()=>{
 const w=build(),rng=seededRandom(17);
 for(let i=0;i<500;i++){const a=sampleWalk(w,w.last,[],rng),b=sampleBottle(w,[a.id],rng);assert.ok(w.byId.has(a.id)&&w.byId.has(b.id));assert.notEqual(a.id,b.id);w.mark(a.id)}
});
test('shore words fade independently, hold and retain bounded residue',()=>{
 const w=build(),m=createShore(w,()=>.1),s=WORLD_SPEC.shoreline;
 assert.equal(shoreOpacity(0),0);assert.equal(shoreOpacity(s.fadeInSeconds),1);assert.equal(shoreOpacity(s.fadeInSeconds+s.holdSeconds+s.fadeOutSeconds),0);
 m.add(0,4,true);const first=m.words[0];m.hold(first,true,0);m.tick(20,4);assert.equal(m.opacity(first,20),1);m.hold(first,false,20);
 for(let t=21;t<=1800;t++){const a=m.tick(t,4);assert.ok(a>=0&&a<=.22+1e-9);assert.ok(m.words.length<=4);assert.ok(m.history.size<=42)}
 assert.equal(m.history.size,0);
 for(const page of w.pages)m.keep(page);assert.ok(m.history.size>0&&m.history.size<=42);
});
test('a bottle ID is fixed at arrival and open; reading and skipping are optional',()=>{
 const w=build(),m=createBottle(w,seededRandom(3)),id=m.id;assert.ok(id);
 m.tick(9);assert.equal(m.phase,'arrived');m.tick(100);assert.equal(m.id,id);
 assert.equal(m.receive().id,id);assert.equal(m.phase,'open');assert.equal(m.receive(),null);
 m.release(100,true);assert.equal(m.phase,'drifting');assert.notEqual(m.id,id);
 const next=m.id;assert.equal(m.receive().id,next);
 m.release(100);m.tick(105);assert.equal(m.phase,'drifting');
});
test('empty snapshot is safe',()=>{
 const w=makeWorld([],{pages:[],tags:[]},{edges:{}},[]);
 assert.equal(createWalk(w,1).space.articles.length,0);assert.equal(createBottle(w).receive(),null);assert.equal(createShore(w).words.length,0)
});
