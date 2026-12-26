import test from 'node:test';
import assert from 'node:assert/strict';
import {namedPlan,namedAdvance,seedState,validNamedState} from '../scripts/build-named-words.mjs';
import {buildNamedWords,validNamedWords} from '../apps/reader/src/experiences/towers/model.js';

const id=n=>n.toString(16).padStart(24,'0');
const library=()=>[
  {id:id(1),title:'a',created:100,updated:100,lines:['a','これを「静かな余白の力」と呼びたい。']},
  {id:id(2),title:'b',created:200,updated:200,lines:['b','静かな余白の力がここでも働く。これを「遅れて届く理解」と呼びたい。']},
  {id:id(3),title:'c',created:300,updated:300,lines:['c','何も名づけない。']},
  {id:id(4),title:'d',created:400,updated:400,lines:['d','遅れて届く理解と、静かな余白の力。']},
  {id:id(5),title:'e',created:500,updated:500,lines:['e','これを「静かな余白の力」と呼びたい。']}
];
const shelfOf=pages=>pages.map(({id,created})=>({id,created})),listOf=pages=>new Map(pages.map(page=>[page.id,{updated:page.updated}]));
const bodiesOf=(pages,ids)=>new Map(pages.filter(page=>ids.includes(page.id)).map(page=>[page.id,page.lines]));
const whole=pages=>buildNamedWords(pages,0).words;
// One sync run that may read at most `limit` pages.
function run(state,named,pages,limit,now=9){
  const shelf=shelfOf(pages),list=listOf(pages),plan=namedPlan(state,named,shelf,list),read=plan.wanted.slice(0,limit);
  return {...namedAdvance(plan,shelf,list,bodiesOf(pages,read),now),read,wanted:plan.wanted};
}
test('read a few pages at a time, the stored words arrive at what a whole rebuild finds',()=>{
  const pages=library();
  let step=run(null,null,pages,2);
  assert.deepEqual(step.read,[id(1),id(2)]);assert.ok(validNamedState(step.state));assert.ok(validNamedWords(step.named));
  assert.equal(step.stats.waiting,3);assert.equal(step.named.asOf,9);
  step=run(step.state,step.named,pages,2);step=run(step.state,step.named,pages,2);
  assert.deepEqual(step.named.words,whole(pages));assert.equal(step.stats.waiting,0);
  assert.deepEqual(step.named.words[0].uses,[id(2),id(4),id(5)]);
  // Nothing changed: nothing is read, and the state stays as it is.
  const still=run(step.state,step.named,pages,60);
  assert.deepEqual(still.read,[]);assert.deepEqual(still.state,step.state);assert.deepEqual(still.named.words,step.named.words);
});
test('only a changed page is read again, and its words and uses follow it',()=>{
  const pages=library();
  let step=run(null,null,pages,60);
  // A later page starts to use a word; an earlier page stops naming one.
  pages[2]={...pages[2],updated:900,lines:['c','遅れて届く理解がここにも。']};
  pages[1]={...pages[1],updated:901,lines:['b','静かな余白の力がここでも働く。']};
  step=run(step.state,step.named,pages,60);
  assert.deepEqual(step.read.sort(),[id(2),id(3)]);
  assert.deepEqual(step.named.words,whole(pages));assert.deepEqual(step.named.words.map(word=>word.term),['静かな余白の力']);
  // A page that left the shelf takes its uses with it.
  const fewer=pages.filter(page=>page.id!==id(4));
  step=run(step.state,step.named,fewer,60);
  assert.deepEqual(step.read,[]);assert.deepEqual(step.named.words,whole(fewer));
});
test('a word newly named in an old page waits for the later pages to be looked at again',()=>{
  const pages=library();
  let step=run(null,null,pages,60);
  pages[0]={...pages[0],updated:900,lines:['a','これを「静かな余白の力」と呼びたい。これを「何も名づけない日」と呼びたい。「何も名づけない。」']};
  step=run(step.state,step.named,pages,1);
  // The new word is a tower at once; whether a later page uses it is not known until that page is read.
  assert.deepEqual(step.read,[id(1)]);assert.deepEqual(step.named.words.map(word=>word.term),['静かな余白の力','何も名づけない日','遅れて届く理解']);
  assert.equal(step.stats.waiting,4);assert.deepEqual(step.named.words[1].uses,[]);
  step=run(step.state,step.named,pages,2);assert.equal(step.stats.waiting,2);
  step=run(step.state,step.named,pages,60);
  assert.equal(step.stats.waiting,0);assert.deepEqual(step.named.words,whole(pages));
});
test('after a whole rebuild the sync takes the stored words as read, and reads only what changed since',()=>{
  const pages=library(),named=buildNamedWords(pages,10000);
  let step=run(seedState(),named,pages,60);
  assert.deepEqual(step.read,[]);assert.deepEqual(step.named.words,named.words);assert.ok(validNamedState(step.state));
  // A page touched within the hour before the rebuild, or after it, is read again.
  pages[3]={...pages[3],updated:9000,lines:['d','何も使わない。']};
  step=run(seedState(),named,pages,60);
  assert.deepEqual(step.read,[id(4)]);assert.deepEqual(step.named.words,whole(pages));
  // A state from another rule, or none, starts from nothing rather than trust old words.
  for(const state of [null,{...seedState(),rule:0},{schemaVersion:1,rule:0,pages:{},words:{}}])assert.equal(run(state,named,pages,0).wanted.length,5);
});
