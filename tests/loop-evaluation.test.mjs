import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBrief,evaluateLoops,runBrief} from '../scripts/loop-evaluation.mjs';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const now=1800000000;
const seed=(articleId,n,text,kind='unclassified',sourceHash='h-'+articleId)=>({id:'seed-'+articleId+n,articleId,text,kind,sourceHash});
const page=(id,title,links,seeds,sourceHash='h-'+id)=>({id,title,links,created:now,sourceHash,seeds});
const state=pages=>({asOf:now,pages:Object.fromEntries(pages.map(p=>[p.id,p]))});
// a → b → c → a by links; every page states its relation to the next one.
const triangle=()=>state([
 page('a','表現',['認識'],[seed('a',1,'表現は認識を変化させる装置である。','definition'),seed('a',2,'これは無関係な一文である。')]),
 page('b','認識',['構成原理'],[seed('b',1,'認識は構成原理を一般化して得られる。')]),
 page('c','構成原理',['表現'],[seed('c',1,'構成原理は表現ではなく、その否定として働く。','inversion')])
]);
const producer=Object.freeze({name:'fixture',model_version:'m1',prompt_version:'p1'});
const step=(from,to,shift,seedId,quote,inverts=false)=>({from,to,shift,inverts,anchor:seedId?{seed_id:seedId,quote}:null,explanation:'根拠の説明'});
const proposals=(source,steps,overrides={})=>{
 const [loop]=buildBrief(source).loops;
 return {schema_version:1,producer:{...producer},proposed_at:'2026-12-16T00:00:00Z',evaluations:[{loop:loop.loop,binding:loop.binding,operation:'表現の設計を認識の変化から逆算できる',steps,...overrides}]};
};
const allUp=()=>[step('a','b','up','seed-a1','認識を変化させる'),step('b','c','up','seed-b1','構成原理を一般化'),step('c','a','up','seed-c1','表現ではなく',true)];

test('brief is deterministic, bound to page bodies and puts member-naming evidence first',()=>{
 const source=triangle(),brief=buildBrief(source);
 assert.deepEqual(buildBrief(triangle()),brief);
 assert.equal(brief.totalLoops,1);
 const [loop]=brief.loops;
 assert.equal(loop.loop,'["a","b","c"]');
 assert.deepEqual(loop.articles[0].seeds.map(s=>s.id),['seed-a1','seed-a2']);
 assert.equal(buildBrief(source,{seedsPerArticle:1}).loops[0].articles[0].seeds.length,1);
 const edited=triangle();edited.pages.b.sourceHash='changed';
 assert.notEqual(buildBrief(edited).loops[0].binding,loop.binding);
 assert.equal(buildBrief(source,{limit:0}).loops.length,0);
});

test('every step up around a closed loop is a level-crossing hypothesis; odd inversions are inverting',()=>{
 const source=triangle(),r=evaluateLoops(source,proposals(source,allUp()));
 assert.deepEqual(r.metrics,{submitted:1,accepted:1,rejected:0,levelCrossing:1,inverting:1,feedback:0});
 const [e]=r.evaluations;
 assert.equal(e.levelCirculation,3);
 assert.equal(e.inversions,1);
 assert.deepEqual(e.classes,['level-crossing','inverting']);
 assert.equal(e.status,'hypothesis');
 assert.deepEqual(e.steps[0].layers,['reference']);
});

test('shifts that cancel describe ordinary feedback; unanchored steps may only be lateral',()=>{
 const source=triangle();
 const steps=[step('a','b','up','seed-a1','認識を変化させる'),step('b','c','down','seed-b1','構成原理を一般化'),step('c','a','lateral',null)];
 const r=evaluateLoops(source,proposals(source,steps));
 assert.equal(r.evaluations[0].levelCirculation,0);
 assert.deepEqual(r.evaluations[0].classes,['feedback']);
 for(const bad of [step('c','a','up',null),{...step('c','a','lateral',null),inverts:true}]){
  const refused=evaluateLoops(source,proposals(source,[steps[0],steps[1],bad]));
  assert.deepEqual(refused.rejected,[{loop:'["a","b","c"]',reason:'step 3: a shift or inversion needs an anchor'}]);
 }
});

test('claims without current evidence are rejected with a reason, never accepted',()=>{
 const source=triangle(),cases=[
  [s=>{s[0]=step('a','b','up','seed-c1','表現ではなく')},'step 1: anchor seed is not in the step source or target'],
  [s=>{s[0]=step('a','b','up','seed-a1','書かれていない引用')},'step 1: quote is not in the anchor seed'],
  [s=>{s[0]=step('a','b','up','seed-a1','表現')},'step 1: quote is not in the anchor seed'],
  [s=>{s[1]=step('b','a','up','seed-b1','構成原理を一般化')},'step 2: steps do not match the loop'],
  [s=>{s.pop()},'steps do not match the loop']
 ];
 for(const [mutate,reason] of cases){
  const steps=allUp();mutate(steps);
  const r=evaluateLoops(source,proposals(source,steps));
  assert.deepEqual(r.rejected,[{loop:'["a","b","c"]',reason}]);
  assert.equal(r.metrics.accepted,0);
 }
 assert.equal(evaluateLoops(source,proposals(source,allUp(),{loop:'["x","y"]'})).rejected[0].reason,'unknown loop');
});

test('an evaluation made before a member page changed is stale',()=>{
 const before=triangle(),submitted=proposals(before,allUp());
 const after=triangle();after.pages.b.sourceHash='changed';after.pages.b.seeds[0].sourceHash='changed';
 assert.match(evaluateLoops(after,submitted).rejected[0].reason,/^stale binding/);
 const lagging=triangle();lagging.pages.a.seeds[0].sourceHash='older body';
 assert.equal(evaluateLoops(lagging,proposals(lagging,allUp())).rejected[0].reason,'step 1: anchor seed is not from the current page body');
});

test('a file that does not follow the contract is refused as a whole',()=>{
 const source=triangle(),valid=()=>proposals(source,allUp());
 const broken=[
  p=>{p.schema_version=2},p=>{p.extra=true},p=>{delete p.producer.prompt_version},p=>{p.proposed_at='yesterday'},
  p=>{p.evaluations.push(structuredClone(p.evaluations[0]))},p=>{p.evaluations[0].operation=''},
  p=>{p.evaluations[0].operation='長'.repeat(301)},p=>{p.evaluations[0].verdict='adopt'},
  p=>{p.evaluations[0].steps[0].shift='sideways'},p=>{p.evaluations[0].steps[0].inverts='no'},
  p=>{p.evaluations[0].steps[0].anchor={seed_id:'seed-a1'}},p=>{p.evaluations[0].steps=[]}
 ];
 for(const mutate of broken){const p=valid();mutate(p);assert.throws(()=>evaluateLoops(source,p),/Malformed|Unsupported/)}
 assert.throws(()=>buildBrief(state([{id:'a',title:'A',links:[],created:now,seeds:[]}])),/Invalid page record/);
});

test('current public source: the brief covers every reported loop and an empty proposal accepts nothing',()=>{
 const source=JSON.parse(readFileSync(new URL('../editorial/seed-state.json',import.meta.url)));
 const brief=buildBrief(source,{limit:Infinity});
 assert.equal(brief.loops.length,brief.totalLoops);
 for(const loop of brief.loops){
  assert.match(loop.binding,/^[0-9a-f]{64}$/);
  assert.equal(loop.articles.length,loop.steps.length);
  for(const a of loop.articles)assert.ok(a.seeds.length<=12);
 }
 const r=evaluateLoops(source,{schema_version:1,producer:{...producer},proposed_at:'2026-12-16T00:00:00Z',evaluations:[]});
 assert.deepEqual(r.metrics,{submitted:0,accepted:0,rejected:0,levelCrossing:0,inverting:0,feedback:0});
});

test('brief is written once; identical bytes are reused, a changed page body rewrites it',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vivia-brief-')),input=join(dir,'input.json'),out=join(dir,'out'),file=join(out,'loop-brief.json');
 try{
  writeFileSync(input,JSON.stringify(triangle()));
  const first=runBrief(input,out);
  assert.deepEqual([first.decision,first.loops,first.totalLoops],['analyze',1,1]);
  const bytes=readFileSync(file);
  assert.deepEqual(JSON.parse(bytes),buildBrief(triangle()));
  assert.equal(runBrief(input,out).decision,'reuse');
  assert.ok(readFileSync(file).equals(bytes));
  const edited=triangle();edited.pages.b.sourceHash='changed';
  writeFileSync(input,JSON.stringify(edited));
  assert.equal(runBrief(input,out).decision,'analyze');
  assert.notEqual(JSON.parse(readFileSync(file)).loops[0].binding,JSON.parse(bytes).loops[0].binding);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('the scheduled-run prompt shows a proposal the validator accepts by shape',()=>{
 const prompt=readFileSync(new URL('../gardener/loop-evaluation-prompt.md',import.meta.url),'utf8');
 const version=prompt.match(/^- prompt_version: `([^`]+)`$/m)[1];
 const example=JSON.parse(prompt.match(/```json\n([\s\S]*?)\n```/)[1]);
 assert.equal(example.producer.prompt_version,version);
 example.proposed_at='2026-12-16T12:00:00Z';
 // Placeholders name no real loop: the shape is accepted, the claim is not.
 const r=evaluateLoops(triangle(),example);
 assert.deepEqual(r.rejected,[{loop:example.evaluations[0].loop,reason:'unknown loop'}]);
 assert.ok(prompt.includes('raw.githubusercontent.com/yamaguchiyoshito/vivia-reader/main/gardener/loop-brief.json'));
});
