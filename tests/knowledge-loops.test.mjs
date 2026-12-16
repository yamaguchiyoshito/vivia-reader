import test from 'node:test';
import assert from 'node:assert/strict';
import {findLoops,runLoops,REFERENCE,SPECIALIZATION} from '../scripts/knowledge-loops.mjs';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const now=1800000000;
const page=(id,title,links=[],created=now)=>({id,title,links,created});
const state=(pages,asOf=now)=>({asOf,pages:Object.fromEntries(pages.map(p=>[p.id,p]))});

test('a hierarchy without a return path has no knot and no loop',()=>{
 const r=findLoops(state([page('a','甲',['乙']),page('b','乙',['丙']),page('c','丙')]));
 assert.equal(r.metrics.knots,0);
 assert.equal(r.metrics.loops,0);
 assert.deepEqual(r.loops,[]);
 assert.equal(r.metrics.layerEdges[REFERENCE],2);
});

test('a cycle closed by links alone is a reference loop, reported once',()=>{
 const r=findLoops(state([page('a','甲',['乙'],now),page('b','乙',['丙'],now+1),page('c','丙',['甲'],now+2)]));
 assert.equal(r.metrics.loops,1);
 const [loop]=r.loops;
 assert.equal(loop.kind,'reference');
 assert.equal(loop.id,'["a","b","c"]');
 assert.deepEqual(loop.steps.map(s=>s.layers),[[REFERENCE],[REFERENCE],[REFERENCE]]);
 // a→b and b→c point at pages created later; c→a points back in time.
 assert.equal(loop.retroactiveSteps,2);
 assert.deepEqual(r.knots.map(k=>k.loops),[1]);
});

test('a loop that only closes through title containment is tangled',()=>{
 const r=findLoops(state([page('a','時間',['時間の設計']),page('b','時間の設計')]));
 assert.equal(r.metrics.tangledLoops,1);
 assert.equal(r.metrics.referenceLoops,0);
 assert.deepEqual(r.loops[0].steps,[
  {from:'a',to:'b',layers:[REFERENCE],retroactive:false},
  {from:'b',to:'a',layers:[SPECIALIZATION],retroactive:false}
 ]);
});

test('a step carrying both layers does not make a link-closable loop tangled',()=>{
 const r=findLoops(state([page('a','時間',['時間の設計']),page('b','時間の設計',['時間'])]));
 assert.equal(r.metrics.loops,1);
 assert.equal(r.loops[0].kind,'reference');
 assert.deepEqual(r.loops[0].steps[1].layers,[REFERENCE,SPECIALIZATION]);
});

test('ambiguous titles, self references and short titles never create edges',()=>{
 const r=findLoops(state([page('a','Ｂの話',['B','Ｂの話']),page('b','B',['Ｂの話']),page('c','Ｂ')]));
 assert.equal(r.metrics.layerEdges[SPECIALIZATION],0);
 assert.equal(r.metrics.layerEdges[REFERENCE],1);
 assert.equal(r.metrics.loops,0);
 const short=findLoops(state([page('a','時',['時間']),page('b','時間')]));
 assert.equal(short.metrics.loops,0);
});

test('tangled loops rank before reference loops, shorter first; output is order independent',()=>{
 const pages=[page('a','甲',['乙']),page('b','乙',['丙']),page('c','丙',['甲']),page('d','認識',['認識の更新']),page('e','認識の更新')];
 const r=findLoops(state(pages));
 assert.deepEqual(r.loops.map(l=>l.kind),['tangled','reference']);
 assert.deepEqual(findLoops(state([...pages].reverse())),r);
 assert.equal(findLoops(state(pages),{limit:1}).loops.length,1);
 assert.equal(findLoops(state(pages),{limit:1}).metrics.loops,2);
});

test('overlapping cycles are all enumerated; budgets are reported, never silent',()=>{
 const pages=[page('a','甲',['乙','丙']),page('b','乙',['甲','丙']),page('c','丙',['甲'])];
 const r=findLoops(state(pages));
 assert.deepEqual(r.loops.map(l=>l.id),['["a","b"]','["a","c"]','["a","b","c"]']);
 assert.equal(r.metrics.enumerationTruncated,false);
 const cut=findLoops(state(pages),{maxLoops:1});
 assert.equal(cut.metrics.loops,1);
 assert.equal(cut.metrics.enumerationTruncated,true);
 const shallow=findLoops(state(pages),{maxLength:2});
 assert.deepEqual(shallow.loops.map(l=>l.length),[2,2]);
 assert.equal(shallow.metrics.lengthLimited,true);
});

test('invalid snapshots are rejected',()=>{
 assert.throws(()=>findLoops(state([])));
 assert.throws(()=>findLoops({asOf:now,pages:{a:{id:'a',title:'A',links:[]}}}));
 assert.throws(()=>findLoops({asOf:now,pages:{x:page('a','A')}}));
});

test('current public source: every reported step is a real typed edge inside its knot',()=>{
 const source=JSON.parse(readFileSync(new URL('../editorial/seed-state.json',import.meta.url)));
 const r=findLoops(source);
 assert.equal(r.metrics.articles,Object.keys(source.pages).length);
 assert.equal(r.metrics.loops,r.metrics.referenceLoops+r.metrics.tangledLoops);
 assert.equal(r.knots.reduce((n,k)=>n+k.loops,0),r.metrics.loops);
 for(const loop of r.loops){
  const members=new Set(r.knots[loop.knot].articles.map(a=>a.id));
  assert.equal(new Set(loop.articles.map(a=>a.id)).size,loop.length);
  for(const step of loop.steps){
   assert.ok(members.has(step.from)&&members.has(step.to));
   assert.ok(step.layers.length>0);
  }
 }
 assert.deepEqual(findLoops(source),r);
});

test('run writes loops.json once; identical bytes are reused, any difference is rewritten',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vivia-loops-')),input=join(dir,'input.json'),out=join(dir,'out'),file=join(out,'loops.json');
 try{
  const pages=[page('a','時間',['時間の設計']),page('b','時間の設計')];
  writeFileSync(input,JSON.stringify(state(pages)));
  const first=runLoops(input,out);
  assert.equal(first.decision,'analyze');
  const bytes=readFileSync(file);
  assert.deepEqual(JSON.parse(bytes).metrics,first.metrics);
  assert.equal(runLoops(input,out).decision,'reuse');
  assert.ok(readFileSync(file).equals(bytes));
  writeFileSync(file,'damaged');
  assert.equal(runLoops(input,out).decision,'analyze');
  assert.ok(readFileSync(file).equals(bytes));
  writeFileSync(input,JSON.stringify(state(pages,now+1)));
  assert.equal(runLoops(input,out).decision,'analyze');
  assert.equal(JSON.parse(readFileSync(file)).sourceAsOf,now+1);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
