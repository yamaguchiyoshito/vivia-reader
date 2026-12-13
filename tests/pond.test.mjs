import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildGraph} from '../apps/reader/src/experiences/ripple/model/graph.js';
import {POND_SPEC as spec,project,unproject,opacityAt,nextAutoDelay,chooseOrigin,sampleRelated} from '../apps/reader/src/experiences/ripple/model/pond.js';
test('projection and inverse preserve a clicked water position at all review widths',()=>{
 for(const W of [390,768,1440])for(const H of [380,600,900])for(const x of [0,W*.2,W*.5,W*.8,W])for(const y of [0,H*.2,H*.5,H*.8,H]){
  const q=unproject(W,H,x,y),p=project(W,H,q.x,q.z);assert.ok(Math.abs(p.x-x)<1e-8);assert.ok(Math.abs(p.y-y)<1e-8);
 }
 const W=1000,H=600,far=unproject(W,H,W/2,H*.2),near=unproject(W,H,W/2,H*.8);
 const extent=q=>project(W,H,q.x+.05,q.z).x-project(W,H,q.x,q.z).x;
 assert.ok(extent(near)>extent(far));
});
test('words fade in, dwell, fade out without discontinuity; autonomous timing is bounded',()=>{
 const t=spec.timingSeconds;
 assert.equal(opacityAt(-1),0);assert.equal(opacityAt(0),0);assert.equal(opacityAt(t.fadeIn),1);
 assert.equal(opacityAt(t.fadeIn+t.hold),1);assert.ok(opacityAt(t.fadeIn+t.hold+t.fadeOut/2)<1);
 assert.ok(opacityAt(t.fadeIn+t.hold+t.fadeOut)<1e-9);
 assert.equal(nextAutoDelay(()=>0),18);assert.equal(nextAutoDelay(()=>1),32);
});
test('sampled links and common neighbors are actual edges, not geometry',()=>{
 const g=buildGraph('ABCDX'.split('').map(id=>({id,title:id})),{edges:{A:{C:[],D:[]},C:{B:[]}}});
 const results=sampleRelated(g,'A',['B'],[],2,()=>.5);
 assert.deepEqual(results[0],{id:'C',paths:[['A','C'],['B','C']],shared:true});
 assert.equal(results[1].id,'D');assert.equal(results[1].shared,false);
 assert.deepEqual(sampleRelated(g,'A',['B'],['C','D'],2),[]);
 assert.equal(chooseOrigin(g,['A','B','C','D'],()=>0),'X');
});
test('full snapshot origins and every sampled path resolve to existing articles',()=>{
 const p=JSON.parse(readFileSync(new URL('../data/landscape.json',import.meta.url),'utf8'));
 const l=JSON.parse(readFileSync(new URL('../data/connections.json',import.meta.url),'utf8'));
 const g=buildGraph(p.pages,l);assert.equal(g.byId.size,p.pages.length);
 for(const id of g.byId.keys()){
  const r=sampleRelated(g,id,[],[],spec.display.desktopRelated,()=>.5);
  assert.ok(r.length<=spec.display.desktopRelated);
  for(const n of r)for(const [a,b] of n.paths)assert.ok(g.adjacent.get(a).has(b));
 }
});
