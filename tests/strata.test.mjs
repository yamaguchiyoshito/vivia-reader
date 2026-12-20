import test from 'node:test';
import assert from 'node:assert/strict';
import {SECTION,articleFacts,previewFacts,linkIndex,textureModel,traceIndex,createTitlePicker,stratumDepth,sectionHeight,seamStrength,
  groupStrata,anchorPlan,validStrata,strataRecords} from '../apps/reader/src/experiences/strata/model.js';

const id=n=>n.toString(16).padStart(24,'0');
const image='https://scrapbox.io/files/0123456789abcdef01234567.png';
const page=(n,created,title='p'+n,links=[])=>({id:id(n),title,created,links});

test('a body is short only as one sentence of at most 60 graphemes; images are real embeds',()=>{
  assert.deepEqual(articleFacts({lines:['題','短い一文だけ。']}),{image:false,short:true});
  assert.deepEqual(articleFacts({lines:['題','一つ目。','二つ目。']}),{image:false,short:false});
  assert.deepEqual(articleFacts({lines:['題','あ'.repeat(61)]}),{image:false,short:false});
  assert.deepEqual(articleFacts({lines:['題','['+image+']','[強調 '+image+'] の説明。']}),{image:true,short:true});
  // Code blocks, inline code and tags are neither prose nor embeds; an empty body is not short.
  assert.deepEqual(articleFacts({lines:['題','code:a.js',' ['+image+']','`['+image+']` #tag']}),{image:false,short:false});
  // A trailing comma joins the next line into the same sentence.
  assert.deepEqual(articleFacts({lines:['題','前半、','後半。']}),{image:false,short:true});
  assert.deepEqual(articleFacts({lines:[{text:'題'},{text:'行オブジェクト。'}]}),{image:false,short:true});
  assert.throws(()=>articleFacts({}),/本文の形式/);
});
test('the list preview decides only when it proves an image and a long body',()=>{
  assert.deepEqual(previewFacts({image,descriptions:['['+image+']','あ'.repeat(61)]}),{image:true,short:false});
  assert.equal(previewFacts({image,descriptions:['['+image+']','短い。']}),null);
  assert.equal(previewFacts({image:null,descriptions:['あ'.repeat(61)]}),null);
});
test('a gap of 90 minutes starts a layer and 15 minutes a finer one; newest first',()=>{
  const t=1_800_000_000,input=[page(1,t),page(2,t+600),page(3,t+600+900),page(4,t+600+900+5400),page(5,null)];
  const {groups,owners,pages,missing}=groupStrata(input);
  assert.equal(missing,1);assert.equal(pages.length,4);
  assert.deepEqual(groups.get(90).map(g=>g.pages.map(p=>p.title)),[['p4'],['p1','p2','p3']]);
  assert.deepEqual(groups.get(15).map(g=>g.pages.map(p=>p.title)),[['p4'],['p3'],['p1','p2']]);
  assert.equal(groups.get(SECTION),groups.get(90));
  assert.equal(owners.get(pages[0])[SECTION],owners.get(pages[2])[90]);
  // Bands are the fine layers inside a standard layer.
  assert.deepEqual(groups.get(90)[1].bands.map(b=>b.pages.length),[2,1]);
});
test('links resolve by exact or folded unique title; texture marks grains, runs and veins',()=>{
  const records=[page(1,10,'A',['b','missing']),page(2,20,'B',['A']),page(3,30,'c',['A','C']),page(4,40,'D',[])];
  const links=linkIndex(records);
  assert.deepEqual([...links.get(id(1))],[id(2)]);assert.deepEqual([...links.get(id(3))],[id(1)]);
  const facts=new Map([[id(1),{image:true,short:true}],[id(2),{image:false,short:true}],[id(3),{image:false,short:true}]]);
  const model=textureModel(records,p=>facts.get(p.id),links);
  assert.deepEqual(model.grains,[0]);assert.deepEqual(model.lines,[0,1,2]);
  assert.deepEqual([...model.targets],[[id(2),[0]],[id(1),[1,2]]]);
  // Two short pages are not a run; unknown facts add no mark.
  assert.deepEqual(textureModel(records.slice(0,2),p=>facts.get(p.id),null).lines,[]);
  assert.deepEqual(textureModel(records,()=>null,links).grains,[]);
  const {owners,pages}=groupStrata(records),trace=traceIndex(records,pages,owners);
  assert.equal(trace.byTarget.get(id(1)).sources.length,2);
});
test('display scales are bounded and monotonic',()=>{
  assert.equal(sectionHeight(1),31);assert.ok(sectionHeight(100)>sectionHeight(10));
  assert.ok(Math.abs(seamStrength(5400)-.14)<1e-9);assert.ok(seamStrength(86400)>seamStrength(7200));assert.ok(seamStrength(1e12)<.94);
  assert.equal(stratumDepth(4,0),.875);assert.equal(stratumDepth(4,3),.125);
  const up=anchorPlan(-12.4,100);assert.deepEqual([up.before,up.after,up.scroll],[12,0,0]);assert.ok(Math.abs(up.fraction-.4)<1e-9);
  assert.deepEqual(anchorPlan(130,100),{before:0,after:30,scroll:130,fraction:0});
});
test('the title picker visits every layer and page before repeating',()=>{
  const a={},b={},pick=createTitlePicker(()=>0),options=new Map([[a,[1,2]],[b,[3]]]);
  const seen=[pick(options),pick(options),pick(options)];
  assert.deepEqual(seen.map(([g])=>g),[a,b,a]);assert.deepEqual(seen.map(([,p])=>p),[1,3,2]);
  assert.equal(pick(new Map()),null);
});
test('records join shelf, rail and facts; an invalid index only removes texture',()=>{
  const shelf=[{id:id(1),title:'A',created:10,excerpt:''},{id:id(2),title:'B',created:20,excerpt:''}];
  const rail=[{id:id(1),title:'A',links:['B']}],index={schemaVersion:1,facts:{[id(1)]:[5,1,0]}};
  assert.equal(validStrata(index),true);assert.equal(validStrata({schemaVersion:1,facts:{[id(1)]:[5,2,0]}}),false);
  assert.deepEqual(strataRecords(shelf,rail,index),[
    {id:id(1),title:'A',created:10,links:['B'],facts:{image:true,short:false}},{id:id(2),title:'B',created:20,links:[],facts:null}]);
  assert.ok(strataRecords(shelf,rail,{schemaVersion:2}).every(r=>r.facts===null));
});
