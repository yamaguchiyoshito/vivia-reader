import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeWorld,seededRandom,sampleWalk,sampleBottle} from '../world-encounter.js';
import {createWalk,projectWalk} from '../wandering-model.js';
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
test('seeded walking is reversible without regenerating its route',()=>{
 const w=build(),a=createWalk(w,42),b=createWalk(w,42);assert.deepEqual(a.route,b.route);
 const route=JSON.stringify(a.route);a.move(2,0);assert.equal(a.advance(250),2);a.move(-2,300);assert.equal(a.advance(550),0);
 assert.equal(JSON.stringify(a.route.slice(0,JSON.parse(route).length)),route);
 assert.equal(a.advance(10000),0);
 for(const width of [390,768,1440]){const near=projectWalk(width,500,a,0),far=projectWalk(width,500,a,6);assert.ok(near.y>far.y&&near.half>far.half)}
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
 assert.equal(createWalk(w,1).route.length,0);assert.equal(createBottle(w).receive(),null);assert.equal(createShore(w).words.length,0)
});
