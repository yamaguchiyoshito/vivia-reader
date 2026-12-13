import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RIPPLE_SPEC,buildGraph,pathsFrom,planRipple,formatPath,pickPair} from '../apps/reader/src/experiences/ripple/model/graph.js';
const pages='ABCDEFX'.split('').map(id=>({id,title:id}));
const graph=buildGraph(pages,{edges:{A:{C:[],D:[]},B:{C:[]},C:{E:[]},D:{A:[]},E:{F:[]},missing:{A:[]},X:{X:[]}}});
test('directed links, missing targets and self links',()=>{
 assert.equal(graph.edgeCount,6);assert.equal(graph.linkedCount,6);
 assert.equal(formatPath(graph,['A','D']),'A ↔ D');
 assert.equal(formatPath(graph,['C','B']),'C ← B');
});
test('two-hop bounded traversal and shared direct neighbors',()=>{
 const p=planRipple(graph,'A','B');
 assert.deepEqual(p.common.map(x=>x.id),['C']);
 assert.deepEqual(p.candidates.find(x=>x.id==='E').pathA,['A','C','E']);
 assert.equal(p.candidates.find(x=>x.id==='E').shared,false);
 assert.ok(!p.candidates.some(x=>x.id==='F'||x.id==='A'||x.id==='B'));
 assert.equal(planRipple(graph,'A','A').b,null);
 assert.equal(planRipple(graph,'X').candidates.length,0);
 assert.equal(pathsFrom(graph,'missing').size,0);
});
test('random pair has an actual shared neighbor when available',()=>{
 const [a,b]=pickPair(graph,[],()=>0);
 assert.ok(planRipple(graph,a,b).common.length);
});
test('real snapshot contains the curated interference example and full graph',()=>{
 const data=JSON.parse(readFileSync(new URL('../data/landscape.json',import.meta.url),'utf8'));
 const links=JSON.parse(readFileSync(new URL('../data/connections.json',import.meta.url),'utf8'));
 const g=buildGraph(data.pages,links);
 assert.equal(g.byId.size,data.pages.length);assert.ok(g.linkedCount>42);
 const a=data.pages.find(p=>p.title==='Intelligent UI').id,b=data.pages.find(p=>p.title==='表現形式間の変換の例').id;
 const plan=planRipple(g,a,b);
 const shared=plan.common.map(p=>g.byId.get(p.id).title);
 assert.ok(shared.includes('人間の思考様式そのものが変わる'));
 assert.ok(shared.includes('認識表現の可搬性'));
 for(const p of plan.candidates)for(const path of [p.pathA,p.pathB].filter(Boolean)){
  assert.ok(path.length<=RIPPLE_SPEC.maxHops+1);
  for(let i=1;i<path.length;i++)assert.ok(g.adjacent.get(path[i-1]).has(path[i]));
 }
});
