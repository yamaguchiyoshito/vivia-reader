import test from 'node:test';
import assert from 'node:assert/strict';
import {CORRIDOR,createPool,exhibitionAt,visibleExhibitions,recordVisit,project} from '../apps/reader/src/experiences/corridor/model.js';
const input=Array.from({length:25},(_,i)=>({id:i.toString(16).padStart(24,'0'),title:'記事 '+i}));
test('fixed reviewed pool is immutable, unique and bounded',()=>{
 const pool=createPool([null,{title:'x',id:'bad'},input[0],...input]);
 assert.equal(pool.length,20);assert.ok(Object.isFrozen(pool));assert.ok(Object.isFrozen(pool[0]));
 assert.equal(new Set(pool.map(x=>x.id)).size,20);
 assert.equal(exhibitionAt([],0),null);assert.equal(exhibitionAt(pool,-1),null);
});
test('each lap shows the same articles, changes lens and avoids adjacent repeats if possible',()=>{
 for(const n of [1,2,3,20]){
 const pool=createPool(input.slice(0,n)),expected=new Set(pool.map(x=>x.id));
 for(let lap=0;lap<12;lap++){
 const entries=Array.from({length:n},(_,i)=>exhibitionAt(pool,lap*n+i));
 assert.deepEqual(new Set(entries.map(x=>x.article.id)),expected);
 if(lap>0)assert.notEqual(entries[0].lens,exhibitionAt(pool,(lap-1)*n).lens);
 if(n>1&&lap>0)assert.notEqual(entries[0].article.id,exhibitionAt(pool,lap*n-1).article.id);
 }
 }
});
test('position determines stable exhibit even on return; render and history are bounded',()=>{
 const pool=createPool(input),before=exhibitionAt(pool,6);
 let history=[];
 for(let i=0;i<250;i++){const entry=exhibitionAt(pool,i);history=recordVisit(history,entry);assert.ok(visibleExhibitions(pool,i).length<=CORRIDOR.visibleMax)}
 assert.deepEqual(exhibitionAt(pool,6),before);assert.equal(history.length,CORRIDOR.historyMax);
 assert.equal(recordVisit(history,exhibitionAt(pool,249)),history);
 assert.ok(project(1).scale>project(4).scale);
});
