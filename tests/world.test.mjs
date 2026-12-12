import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorld,seededRandom,sampleWalk,sampleBottle} from '../world-encounter.js';
import {createWalk,buildWalkingWorld,projectPoint,clipNear} from '../wandering-model.js';
import {WALK_SPEC} from '../wandering-tokens.js';
import {createShore,shoreOpacity} from '../shoreline-model.js';
import {createBottle} from '../bottle-model.js';
import {WORLD_SPEC} from '../world-tokens.js';
const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const build=()=>makeWorld(read('shelf'),read('landscape'),read('connections'),read('catalog'));
test('snapshot identity, references and metadata are retained',()=>{
 const world=build();assert.equal(world.pages.length,world.byId.size);assert.ok(world.pages.length>=545);
 for(const p of world.pages){for(const id of [...p.incoming,...p.outgoing])assert.ok(world.byId.has(id));assert.equal(world.byId.get(p.id),p)}
 assert.ok(world.oldIds.size>0);
});
test('a deterministic connected world precedes walking; loops, quiet paths and landmarks persist',()=>{
 const w=build(),a=buildWalkingWorld(w,42),b=buildWalkingWorld(w,42);
 assert.deepEqual(a,b);assert.equal(a.nodes.size,WALK_SPEC.gridSize**2);assert.ok(a.edges.size>=a.nodes.size);
 const seen=new Set([a.start]),pending=[a.start];
 while(pending.length){const n=a.nodes.get(pending.pop());for(const id of n.links){const e=a.edges.get(id),to=e.a.id===n.id?e.b.id:e.a.id;if(!seen.has(to)){seen.add(to);pending.push(to)}}}
 assert.equal(seen.size,a.nodes.size);assert.ok(a.nodes.get(a.start).links.length>=3);
 assert.ok([...a.edges.values()].some(e=>!e.articles.length));assert.ok([...a.edges.values()].some(e=>e.articles.length>=2));
 assert.equal(new Set(a.landmarks.map(x=>x.kind)).has('water'),true);
 assert.ok(a.articles.some(x=>x.source==='topic')&&a.articles.some(x=>x.source==='global'));
 for(const x of a.articles){assert.ok(w.byId.has(x.id));if(x.source==='topic')assert.ok(w.byId.get(x.id).tags.includes(x.topic))}
});
test('forward, reverse, detour, and gaze never regenerate world or move without input',()=>{
 const w=build(),a=createWalk(w,42),origin=a.location,space=a.space,choices=a.choices();
 assert.ok(choices.length>=3);assert.ok(a.move(1.15,0,true,true));const forward=a.location;assert.notEqual(forward.edgeId,null);
 a.move(-1.15,300,true,true);assert.deepEqual(a.location,origin);
 const alternate=choices.find(c=>c.edgeId!==forward.edgeId);assert.ok(a.choosePath(alternate.edgeId,600,true));assert.notEqual(a.location.edgeId,forward.edgeId);
 const before=a.location;a.look(30,900,true);assert.equal(a.location.x,before.x);assert.equal(a.location.z,before.z);assert.notEqual(a.location.gaze,before.gaze);
 a.look(-30,1200,true);a.move(-1.15,1500,true,true);assert.deepEqual(a.location,origin);
 assert.equal(a.space,space);assert.deepEqual(a.space,buildWalkingWorld(w,42));const pose={...a.camera};a.advance(10000);assert.deepEqual(a.camera,pose);
});
test('junctions stop continued forward input until a branch is explicitly chosen',()=>{
 const w=build(),a=createWalk(w,42);
 // Follow paths until arriving at a nontrivial junction, using explicit forward input only.
 for(let i=0;i<100;i++){a.move(1.15,i*300,true,true);if(a.atJunction&&a.choices().filter(x=>!x.back).length>1)break}
 assert.ok(a.atJunction&&a.choices().filter(x=>!x.back).length>1);
 const before=a.location;assert.equal(a.move(1,32000,true,false),false);assert.deepEqual(a.location,before);
 assert.ok(a.choosePath(a.choices().find(x=>!x.back).edgeId,32300,true));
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
 for(let t=21;t<=1800;t++){const a=m.tick(t,4);assert.ok(a>=0&&a<=.06+1e-9);assert.ok(m.words.length<=4);assert.ok(m.history.size<=42)}
 assert.ok(m.history.size>0);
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
