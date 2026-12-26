import test from 'node:test';
import assert from 'node:assert/strict';
import {SECTION,articleFacts,previewFacts,linkIndex,standing,layerWords,layerTone,stratumDepth,sectionHeight,sectionFit,gapHeight,SECTION_FIT,SEAM,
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
test('links resolve by exact or folded unique title',()=>{
  const records=[page(1,10,'A',['b','missing']),page(2,20,'B',['A']),page(3,30,'c',['A','C']),page(4,40,'D',[])];
  const links=linkIndex(records);
  assert.deepEqual([...links.get(id(1))],[id(2)]);assert.deepEqual([...links.get(id(3))],[id(1)]);
});
test('a page is stood on once per later layer; links within a layer or to newer pages do not count',()=>{
  const h=6000,records=[page(1,1,'A',['D']),page(2,60,'B',['A']),page(3,h,'C',['A','B']),page(4,h+60,'D',['A']),
    page(5,2*h,'E',['A','C']),page(6,3*h,'F',[])];
  const {groups,owners,pages}=groupStrata(records),stand=standing(records,pages,owners),layers=groups.get(SECTION);
  // A: layers 2 and 3 (two pages of layer 2 count once). B: layer 2. C: layer 3. A→D points at a newer page.
  assert.equal(stand.total,4);assert.equal(stand.citedPages,3);assert.equal(stand.max,3);
  assert.deepEqual(stand.returning.map(r=>[r.page.title,r.layers.length]),[['A',2]]);
  assert.deepEqual(layers.map(g=>stand.cited.get(g)||0),[0,0,1,3]);
  assert.equal(stand.weight(layers[3]),1);assert.equal(stand.weight(layers[0]),0);
  assert.ok(stand.weight(layers[2])>0&&stand.weight(layers[2])<1);
  assert.equal(standing(records,pages,owners,0).returning.length,0);
  // No links: nothing is stood on and every weight is zero.
  const bare=records.map(r=>({...r,links:[]})),g=groupStrata(bare),none=standing(bare,g.pages,g.owners);
  assert.equal(none.total,0);assert.equal(none.weight(g.groups.get(SECTION)[0]),0);
});
test('a layer has a word only when its titles repeat it and it belongs to that layer',()=>{
  const h=6000,records=[page(1,1,'分人の定義'),page(2,60,'分人と他者'),page(3,120,'分人の境界'),page(4,180,'散歩'),
    page(5,h,'散歩の記録'),page(6,h+60,'別の話'),page(7,h+120,'分人')];
  const {groups,pages}=groupStrata(records),layers=groups.get(SECTION),words=layerWords(layers,pages);
  assert.deepEqual(words.get(layers[1]),{word:'分人',count:3});assert.equal(words.has(layers[0]),false);
  // Three titles are needed, and most of the word's titles have to be in the layer.
  const spread=groupStrata(records.map((r,i)=>({...r,created:1+i*h})));
  assert.equal(layerWords(spread.groups.get(SECTION),spread.pages).size,0);
});
test('display scales are bounded and monotonic',()=>{
  assert.equal(sectionHeight(1),5.6);assert.ok(sectionHeight(100)>sectionHeight(10));
  assert.equal(sectionHeight(4,.5),4.1);
  // The section is fitted to its room: everything shrinks together down to a floor, and never grows.
  const counts=[1,4,9],full=counts.reduce((sum,n)=>sum+sectionHeight(n),0)+SEAM*2,fit=sectionFit(full/2,counts);
  assert.ok(Math.abs(fit-.5)<1e-9);
  assert.ok(Math.abs(counts.reduce((sum,n)=>sum+sectionHeight(n,fit),0)+SEAM*fit*2-full/2)<1e-9);
  assert.equal(sectionFit(1,counts),SECTION_FIT.min);assert.equal(sectionFit(1e6,counts),SECTION_FIT.max);
  assert.equal(sectionFit(0,counts),SECTION_FIT.max);
  // A long silence is visibly longer than a short one, and bounded.
  assert.equal(gapHeight(0),12);assert.ok(gapHeight(21*3600)>=3*gapHeight(1.5*3600));
  assert.ok(gapHeight(7*3600)>gapHeight(3*3600));assert.equal(gapHeight(1e9),gapHeight(72*3600));
  assert.equal(layerTone(0),4);assert.equal(layerTone(1),58);assert.equal(layerTone(9),58);assert.ok(layerTone(.5)>layerTone(.2));
  assert.equal(stratumDepth(4,0),.875);assert.equal(stratumDepth(4,3),.125);
  const up=anchorPlan(-12.4,100);assert.deepEqual([up.before,up.after,up.scroll],[12,0,0]);assert.ok(Math.abs(up.fraction-.4)<1e-9);
  assert.deepEqual(anchorPlan(130,100),{before:0,after:30,scroll:130,fraction:0});
});
test('records join shelf, rail and facts; an invalid index only removes the facts',()=>{
  const shelf=[{id:id(1),title:'A',created:10,excerpt:''},{id:id(2),title:'B',created:20,excerpt:''}];
  const rail=[{id:id(1),title:'A',links:['B']}],index={schemaVersion:1,facts:{[id(1)]:[5,1,0]}};
  assert.equal(validStrata(index),true);assert.equal(validStrata({schemaVersion:1,facts:{[id(1)]:[5,2,0]}}),false);
  assert.deepEqual(strataRecords(shelf,rail,index),[
    {id:id(1),title:'A',created:10,links:['B'],facts:{image:true,short:false}},{id:id(2),title:'B',created:20,links:[],facts:null}]);
  assert.ok(strataRecords(shelf,rail,{schemaVersion:2}).every(r=>r.facts===null));
});
