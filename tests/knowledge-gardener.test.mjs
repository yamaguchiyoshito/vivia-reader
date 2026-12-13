import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../scripts/knowledge-gardener.mjs';
const now=1800000000;
const page=(id,title,links=[],terms=['時間','認識'],age=1,hash=id)=>({id,title,links,terms,tags:[],updated:now-age*86400,sourceHash:hash});
const state=(pages,asOf=now)=>({asOf,pages:Object.fromEntries(pages.map(p=>[p.id,p]))});
test('resolves normalized links, excludes direct neighbors, distinguishes dormant candidates',()=>{
 const r=analyze(state([page('a','時間 A',['時間_B','missing']),page('b','時間 B'),page('c','過去',[],['時間','認識'],40)]));
 assert.equal(r.result.metrics.directedEdges,1);
 assert.equal(r.result.metrics.isolated,1);
 assert.equal(r.result.metrics.components,2);
 assert.equal(r.result.metrics.unresolvedReferences,1);
 assert.equal(r.result.delta.baseline,true);
 assert.equal(r.result.candidates.rediscovery.length,2);
 assert.equal(r.result.candidates.bridge.length,2);
 assert.ok(r.result.candidates.rediscovery.every(x=>x.structuralBand==='disconnected'));
 assert.ok(!r.result.candidates.connection.some(x=>x.id==='["a","b"]'));
});
test('tracks changes and link removals by stable ID',()=>{
 const first=analyze(state([page('a','A',['B']),page('b','B')]));
 const second=analyze(state([page('a','A revised',[],['時間','認識'],1,'new'),page('c','C')],now+10),first.snapshot);
 assert.deepEqual(second.result.delta.added,['c']);
 assert.deepEqual(second.result.delta.removed,['b']);
 assert.deepEqual(second.result.delta.changed,['a']);
 assert.deepEqual(second.result.delta.edgesRemoved,[['a','b']]);
 assert.throws(()=>analyze(state([])));
 assert.throws(()=>analyze(state([page('a','A')],now-1),first.snapshot));
});
test('ambiguous normalized titles never resolve to arbitrary page',()=>{
 const r=analyze(state([page('a','A',['Ｂ']),page('b','B'),page('c','Ｂ')]));
 assert.equal(r.result.metrics.directedEdges,0);
 assert.equal(r.result.metrics.unresolvedReferences,1);
});
