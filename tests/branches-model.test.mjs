// 冬の枝: the unwritten words, the stored tree shapes, and where the words sit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unwrittenWords,pointingPages,encodeShape,decodeShape,pathFromRoot,camera,project,wordTips,nearest,ringLimbs,emptiness,TIMING,RECEDE,ease}
  from '../apps/reader/src/experiences/branches/model.js';

const page=(id,title,links=[])=>({id,title,links});
const read=name=>JSON.parse(readFileSync(new URL(`../data/${name}.json`,import.meta.url),'utf8'));

test('a word is unwritten when pages link to a title that no page has',()=>{
  const words=unwrittenWords([page('a','木',['枝','空']),page('b','空',['枝','芽']),page('c','根',['枝'])]);
  assert.deepEqual(words.map(entry=>[entry.word,entry.pages.map(p=>p.id)]),[['枝',['a','b','c']],['芽',['b']]]);
  assert.equal(pointingPages(words),3);
});

test('titles are compared as Cosense compares them, and a page counts once for a word',()=>{
  const words=unwrittenWords([page('a','Winter Tree',['winter_tree','Bare Twig','bare_twig','BARE TWIG']),page('b','x',['bare twig'])]);
  assert.deepEqual(words.map(entry=>[entry.word,entry.pages.length]),[['Bare Twig',2]]);
});

test('words are ordered by the pages that point at them, then by name; bad input gives no words',()=>{
  const words=unwrittenWords([page('a','a',['い','あ']),page('b','b',['い'])]);
  assert.deepEqual(words.map(entry=>entry.word),['い','あ']);
  assert.deepEqual(unwrittenWords(null),[]);
  assert.deepEqual(unwrittenWords([null,{title:'x'},{title:'y',links:[null,'']}]),[]);
});

test('the library holds the measured words: every word has a page, none is a written title',()=>{
  const railway=read('railway'),words=unwrittenWords(railway),titles=new Set(railway.map(p=>p.title));
  assert.ok(words.length>0);
  for(const entry of words){assert.ok(entry.pages.length>=1);assert.equal(titles.has(entry.word),false)}
  for(let k=1;k<words.length;k++)assert.ok(words[k-1].pages.length>=words[k].pages.length);
});

// a small grown world, as tools/branches/grow.mjs leaves it: a trunk, a twig, a side branch and a dead stub
const world={x:[3,3,3.5,4,2.25,3.5],y:[0,1,2,3,1.75,2.5],z:[-2,-2,-2,-1.5,-2,-2.5],p:[-1,0,1,2,1,2],t:[0,0,0,0,0,0],r:[1,.5,.2,.03,.05,.04],dead:[0,0,0,0,2,0],main:[1,2,3,-1,-1,-1],trees:[{base:12.345}]};
test('a shape keeps the living wood, each tree depth first, and comes back as it went in',()=>{
  const stored=encodeShape(world,{near:1,tips:[3]}),shape=decodeShape(JSON.parse(JSON.stringify(stored)));
  assert.equal(shape.n,6);assert.deepEqual([...shape.p],[-1,0,1,2,2,1],'the twig and the side branch follow their limb; the stub comes last');
  assert.deepEqual([...shape.x],[3,3,3.5,4,3.5,2.25]);assert.deepEqual([...shape.y],[0,1,2,3,2.5,1.75]);assert.deepEqual([...shape.z],[-2,-2,-2,-1.5,-2.5,-2]);
  for(const [i,r] of [[0,1],[1,.5],[2,.2],[3,.03],[4,.04],[5,.05]])assert.ok(Math.abs(shape.r[i]/r-1)<.02,`radius ${r} within two percent`);
  assert.deepEqual([...shape.main],[1,2,3,-1,-1,-1]);
  assert.deepEqual([...shape.leaf],[0,0,0,1,1,0],'a dead stub is not a tip a word can sit on');
  assert.deepEqual([...shape.t],[0,0,0,0,0,0]);assert.deepEqual(shape.tips,[3]);assert.deepEqual(shape.bases,[12.35]);
  assert.deepEqual(pathFromRoot(shape,3),[0,1,2,3]);
  assert.equal(stored.nodes.length,Math.ceil(6*7/3)*4,'seven bytes a node');
});
test('shed wood, and wood the build leaves out, is not stored; a step too long to store is an error',()=>{
  const shape=decodeShape(encodeShape({...world,dead:[0,0,1,1,0,1]}));
  assert.equal(shape.n,3);assert.deepEqual([...shape.p],[-1,0,1]);
  assert.equal(decodeShape(encodeShape(world,{keep:i=>world.r[i]>=.05})).n,4);
  assert.throws(()=>encodeShape({...world,y:[0,9,2,3,1.75,2.5]}),/too long/);
});
test('two trees keep their own numbers and places',()=>{
  const two={x:[0,0,10,10],y:[0,1,0,1],z:[0,0,5,5],p:[-1,0,-1,2],t:[0,0,3,3],r:[1,.5,1,.5],dead:[0,0,0,0],main:[1,-1,3,-1],trees:[{base:1},{base:2},{base:3},{base:4}]};
  const shape=decodeShape(encodeShape(two));
  assert.deepEqual([...shape.t],[0,0,3,3]);assert.deepEqual([...shape.x],[0,0,10,10]);assert.deepEqual([...shape.z],[0,0,5,5]);assert.equal(shape.trees,4);
});

const shapes=read('branch-shapes'),grove=decodeShape(shapes.grove),sky=decodeShape(shapes.sky);
test('the stored trees are whole: every node hangs from an earlier one, and the ring has its limbs',()=>{
  for(const shape of [grove,sky]){
    assert.ok(shape.n>1000);
    for(let i=0;i<shape.n;i++){assert.ok(shape.p[i]<i);assert.ok(shape.r[i]>0);assert.ok(shape.t[i]<shape.trees)}
  }
  assert.equal(sky.tips.length,13);
  for(const tip of sky.tips){assert.equal(sky.leaf[tip],1);assert.equal(pathFromRoot(sky,tip)[0]>=0,true)}
  assert.ok(grove.near>=1);
});
test('nothing grows across the middle of the opening, where the word is set',()=>{
  for(let i=0;i<sky.n;i++)if(sky.y[i]>3)assert.ok(Math.atan2(Math.hypot(sky.x[i],sky.z[i]),sky.y[i]-1.5)>=.19);
});

test('every word has its own twig tip on the near trees, the most pointed-at highest',()=>{
  const count=unwrittenWords(read('railway')).length;
  for(const [W,H] of [[1440,900],[390,640]]){
    const proj=project(grove,camera('grove',W,H),W,H),tips=wordTips(grove,proj,W,H,count);
    assert.equal(tips.length,count,`${W}: a tip for each word`);assert.equal(new Set(tips).size,count);
    for(let k=0;k<tips.length;k++){
      const i=tips[k];assert.equal(grove.leaf[i],1);assert.ok(grove.t[i]<grove.near);
      assert.ok(proj.sx[i]>20&&proj.sx[i]<W-20&&proj.sy[i]>56&&proj.sy[i]<H*.8,'inside the stage, clear of the head row');
      if(k)assert.ok(proj.sy[tips[k-1]]<=proj.sy[i]);
    }
    assert.equal(nearest(tips,proj,proj.sx[tips[5]]+2,proj.sy[tips[5]]+2,40),5);
    assert.equal(nearest(tips,proj,-500,-500,40),-1);
  }
});
test('on a wide stage the tips are far enough apart to be touched one by one',()=>{
  const W=1440,H=900,proj=project(grove,camera('grove',W,H),W,H),tips=wordTips(grove,proj,W,H,191);let least=Infinity;
  for(let a=0;a<tips.length;a++)for(let b=a+1;b<tips.length;b++)least=Math.min(least,Math.hypot(proj.sx[tips[a]]-proj.sx[tips[b]],proj.sy[tips[a]]-proj.sy[tips[b]]));
  assert.ok(least>=16,`least gap ${least.toFixed(1)}px`);
});

test('the pages of a word stand on limbs spread round the opening, one each',()=>{
  assert.deepEqual(ringLimbs(1,13),[6]);
  assert.deepEqual(ringLimbs(2,13),[3,9]);
  assert.equal(new Set(ringLimbs(13,13)).size,13);
  assert.equal(ringLimbs(20,13).length,13);
  assert.deepEqual(ringLimbs(0,13),[]);
  for(let n=1;n<=13;n++)assert.equal(new Set(ringLimbs(n,13)).size,n);
});

test('the sky is as crowded as the word has been reached for',()=>{
  assert.equal(emptiness(13,13),0,'thirteen pages: every tree is there');
  assert.ok(emptiness(1,13)>.8&&emptiness(1,13)<1,'one page: the rest is a faint mist, but not gone');
  for(let n=2;n<=13;n++)assert.ok(emptiness(n,13)<emptiness(n-1,13));
  assert.equal(emptiness(40,13),0);assert.equal(emptiness(1,1),0);
});

test('looking up puts the middle of the opening at the middle of the stage',()=>{
  const W=1440,H=900,proj=project(sky,camera('sky',W,H),W,H);
  for(const tip of sky.tips){const d=Math.hypot(proj.sx[tip]-W/2,proj.sy[tip]-H/2);assert.ok(d>60&&d<W*.45,`tip ${d.toFixed(0)}px from the middle`)}
});

test('the chosen limb stays while the rest draws back, then the word; easing ends where it should',()=>{
  assert.ok(TIMING.reveal>=TIMING.recede&&TIMING.tag>0&&TIMING.lookUp>TIMING.reduced);
  assert.ok(RECEDE>0&&RECEDE<1);
  assert.equal(ease(-1),0);assert.equal(ease(0),0);assert.equal(ease(.5),.5);assert.equal(ease(1),1);assert.equal(ease(2),1);
});
