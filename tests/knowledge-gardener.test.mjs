import test from 'node:test';
import assert from 'node:assert/strict';
import {analyze,runGardener,indexedPairs} from '../scripts/knowledge-gardener.mjs';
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

test('index yields exactly qualifying pairs in original row order, including dense postings',()=>{
 const ids=['a','b','c','d','e','f'];
 const features=new Map([
  ['a',new Set(['x','y','z'])],['b',new Set(['y','x'])],['c',new Set(['x'])],
  ['d',new Set(['x','z'])],['e',new Set(['y','z','x'])],['f',new Set()]
 ]);
 const expected=[];
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
  if([...features.get(ids[i])].filter(t=>features.get(ids[j]).has(t)).length>=2)expected.push([ids[i],ids[j]]);
 }
 const diag={};assert.deepEqual([...indexedPairs(ids,features,diag)],expected);
 assert.equal(diag.candidatePairs,expected.length);assert.equal(diag.totalPairs,15);
});
test('differential comparison preserves every output field on public and synthetic snapshots',async()=>{
 const {analyze:reference}=await import('./fixtures/gardener-brute-force.mjs');
 const actualState=JSON.parse(readFileSync(new URL('../editorial/seed-state.json',import.meta.url),'utf8'));
 assert.deepEqual(analyze(actualState),reference(actualState),'actual public snapshot');
 let rng=246813579;
 const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296};
 const vocabulary=['時間','認識','Ａ','a','x_y','x y','構造','接続','COMMON','common',''];
 for(let run=0;run<80;run++){
  const n=3+Math.floor(random()*43),pages=[];
  for(let i=0;i<n;i++){
   const terms=Array.from({length:Math.floor(random()*8)},()=>vocabulary[Math.floor(random()*vocabulary.length)]);
   const tags=Array.from({length:Math.floor(random()*4)},()=>vocabulary[Math.floor(random()*vocabulary.length)]);
   const links=random()<.4?['Page '+Math.floor(random()*n),'unresolved']:[];
   const p=page('p'+String(i).padStart(3,'0'),'Page '+i,links,terms,[0,7,7.0001,29.9999,30,60][Math.floor(random()*6)],'hash'+i);
   p.tags=tags;if(run%7===0)p.terms.push('dense-a','dense-b');pages.push(p);
  }
  const input=state(pages.slice().reverse()),base=reference(input);
  const diagnostics={};
  assert.deepEqual(analyze(input,null,{diagnostics}),base,'initial fixture '+run);
  assert.ok(diagnostics.candidatePairs<=diagnostics.totalPairs);
  const next=state(pages.slice(1).map((p,i)=>i===0?{...p,terms:[...p.terms,'new'],links:[],sourceHash:'edited'}:p),now+86400);
  assert.deepEqual(analyze(next,base.snapshot),reference(next,base.snapshot),'delta and time fixture '+run);
 }
});
