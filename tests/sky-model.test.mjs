import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleSky,thirdStar,createConstellation,starPosition,skySlots} from '../apps/reader/src/experiences/sky/model.js';
const page=(n,title,links=[])=>({id:n.toString(16).padStart(24,'0'),title,links});
const a=page(1,'A',['C']),b=page(2,'B'),c=page(3,'C',['B']),d=page(4,'D',['A']),e=page(5,'E');
test('sky samples only distinct routable articles without changing the catalog',()=>{
  const pages=[a,b,c,d,e,{id:'invalid',title:'invalid'},a];
  const before=JSON.stringify(pages),sample=sampleSky(pages,()=>.2,3);
  assert.equal(sample.length,3);assert.equal(new Set(sample.map(p=>p.id)).size,3);
  assert.equal(JSON.stringify(pages),before);
  assert.deepEqual(sampleSky(pages,()=>.2,3),sample);
});
test('third star privileges actual links to both endpoints, then one, then chance',()=>{
  assert.deepEqual(thirdStar([a,b,c,d,e],a,b,new Set(),()=>.8),{page:c,evidence:2});
  assert.deepEqual(thirdStar([a,b,c,d,e],a,b,new Set([c.id]),()=>.8),{page:d,evidence:1});
  assert.deepEqual(thirdStar([a,b,c,d,e],a,b,new Set([c.id,d.id]),()=>.8),{page:e,evidence:0});
  assert.equal(thirdStar([a,b],a,b),null);
});
test('constellation contains only user-selected lines, reset erases all',()=>{
  const state=createConstellation();
  state.select(a.id);state.select(b.id);state.select(a.id);state.select(a.id);
  assert.equal(state.current,a.id);assert.equal(state.previous,b.id);
  assert.deepEqual(state.lines,[[a.id,b.id]]);
  state.select(c.id);assert.deepEqual(state.lines,[[a.id,b.id],[a.id,c.id]]);
  state.clear();assert.equal(state.current,null);assert.equal(state.previous,null);
  assert.equal(state.selected.size,0);assert.equal(state.lines.length,0);
});
test('responsive sky has 24 distinct bounded cells including reserved hollow star',()=>{
  for(const compact of [true,false]){
    const points=Array.from({length:24},(_,i)=>starPosition(i,compact));
    assert.equal(new Set(points.map(p=>JSON.stringify(p))).size,24);
    assert.ok(points.every(p=>p.x>0&&p.x<100&&p.y>0&&p.y<100));
  }
});

test('random occupancy includes every cell exactly once',()=>{
  const slots=skySlots(()=>.5);
  assert.deepEqual([...slots].sort((a,b)=>a-b),Array.from({length:24},(_,i)=>i));
  assert.notDeepEqual(slots,Array.from({length:24},(_,i)=>i));
});
