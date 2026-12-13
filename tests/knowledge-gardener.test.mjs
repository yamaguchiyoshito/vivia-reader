import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,runGardener} from '../scripts/knowledge-gardener.mjs';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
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

test('exact input skips analysis before pair enumeration; time and implementation changes re-evaluate',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vivia-gardener-')),input=join(dir,'input.json'),out=join(dir,'out');
 try{
  let calls=0;
  const compute=(...args)=>{calls++;return analyze(...args)},identity={engine:'one'};
  const run=()=>runGardener(input,out,{compute,identity});
  const source=state([page('a','A'),page('b','B')]);
  writeFileSync(input,JSON.stringify(source));
  assert.equal(run().decision,'analyze');assert.equal(calls,1);
  const original=readFileSync(join(out,'latest.json'),'utf8');
  assert.equal(run().decision,'reuse');assert.equal(calls,1);assert.equal(readFileSync(join(out,'latest.json'),'utf8'),original);
  writeFileSync(input,JSON.stringify(state([page('a','A'),page('b','B'),page('c','C')],now+86400)));
  assert.equal(run().decision,'analyze');assert.equal(calls,2);
  const delta=JSON.parse(readFileSync(join(out,'latest.json'),'utf8')).delta;
  assert.deepEqual(delta.added,['c']);
  assert.equal(runGardener(input,out,{compute,identity:{engine:'two'}}).decision,'analyze');assert.equal(calls,3);
  assert.deepEqual(JSON.parse(readFileSync(join(out,'latest.json'),'utf8')).delta,delta);
  assert.equal(runGardener(input,out,{compute,identity:{engine:'two'}}).decision,'reuse');assert.equal(calls,3);
  const sameTime=state([page('a','changed'),page('b','B'),page('c','C')],now+86400);
  writeFileSync(input,JSON.stringify(sameTime));const before=readFileSync(join(out,'latest.json'),'utf8');
  assert.throws(()=>runGardener(input,out,{compute,identity:{engine:'two'}}),/Conflicting or damaged/);
  assert.equal(readFileSync(join(out,'latest.json'),'utf8'),before);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
