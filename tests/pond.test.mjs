import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildGraph} from '../apps/reader/src/experiences/ripple/model/graph.js';
import {POND_SPEC as spec,DAWN_SPEC,vanishingLine,project,unproject,opacityAt,nextAutoDelay,chooseOrigin,sampleRelated} from '../apps/reader/src/experiences/ripple/model/pond.js';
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
test('the swell reaches only sentences of linked articles, and nothing when there is no link',async()=>{
 const {reachIndex,linkedCompanion}=await import('../apps/reader/src/experiences/ripple/model/pond.js');
 const seeds=[{id:'s-a1',articleId:'a'},{id:'s-b1',articleId:'b'},{id:'s-b2',articleId:'b'},{id:'s-c1',articleId:'c'},{id:'s-d1',articleId:'d'}];
 // a — b — c are linked in a row; d stands alone.
 const graph={adjacent:new Map([['a',new Set(['b'])],['b',new Set(['a','c'])],['c',new Set(['b'])],['d',new Set()]])};
 const index=reachIndex(seeds);
 for(let i=0;i<40;i++){
  const first=linkedCompanion(index,graph,seeds[0]);
  assert.equal(first.seed.articleId,'b');assert.equal(first.reason.mode,'link');assert.deepEqual(first.paths,[['a','b']]);
  // The second step goes on from what was reached, and prefers not to come straight back.
  const second=linkedCompanion(index,graph,first.seed,['s-a1',first.seed.id],['a']);
  assert.equal(second.seed.articleId,'c');
 }
 assert.equal(linkedCompanion(index,graph,seeds[4]),null);
 assert.equal(linkedCompanion(index,graph,seeds[0],['s-b1','s-b2']),null);
});

test('the dawn opens by touch and keeps sentences on the water',async()=>{
 const {DAWN_SPEC:D}=await import('../apps/reader/src/experiences/ripple/model/pond.js');
 assert.ok(Object.isFrozen(D));assert.ok(D.touches>=6&&D.touches<=16);
 // Sentences start below the waterline, and the far shore stays in the upper part of the stage.
 assert.ok(D.horizon>.15&&D.horizon<.35&&D.wordTop>D.horizon+.04);
 // The dark is ink, not a colour, and the indigo is duller than the green is dark: no channel of it stands out.
 assert.ok(Math.max(...D.ink)<10);
 for(const c of Object.values(D.indigo))assert.ok(c[2]-c[0]<=40,'indigo must stay dull: '+c);
 for(const c of Object.values(D.green))assert.ok(c[1]>=c[0]&&c[1]>=c[2],'green family: '+c);
 assert.ok(D.reducedMotionFloor>.3&&D.reducedMotionFloor<1);
});

test('at night the water is seen from the far shore\'s eye level, and a ring flattens toward it',()=>{
 const p=DAWN_SPEC.projection,W=1440,H=900;
 // The pond looks down from far above the stage; the lake's plane runs out just over the ridge.
 assert.ok(vanishingLine()<-1);
 assert.ok(vanishingLine(p)>-.2&&vanishingLine(p)<DAWN_SPEC.horizon);
 for(const [x,y] of [[200,300],[720,450],[1300,880]]){const q=unproject(W,H,x,y,p),r=project(W,H,q.x,q.z,p);assert.ok(Math.abs(r.x-x)<1e-8&&Math.abs(r.y-y)<1e-8)}
 const round=(y,lens)=>{const q=unproject(W,H,W/2,y*H,lens);return (project(W,H,0,q.z+.01,lens).y-project(W,H,0,q.z-.01,lens).y)/2/(project(W,H,.01,q.z,lens).x-W/2)};
 // Near the far shore a ring is less than a quarter as tall as it is wide; at the near edge it is still an open oval.
 assert.ok(round(DAWN_SPEC.wordTop,p)<.25&&round(.95,p)>.55);
 assert.ok(round(DAWN_SPEC.wordTop,p)<round(DAWN_SPEC.wordTop)*.6);
});
