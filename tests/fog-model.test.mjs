import test from 'node:test';
import assert from 'node:assert/strict';
import {extractFogPassage,createFogDisclosure,loadFogBatch,FOG_REQUEST_LIMIT} from '../apps/reader/src/experiences/fog/model.js';
import {tileNoise,fogLayerState,FOG_LAYERS,FOG_DURATION,createFogTween,fogEase} from '../apps/reader/src/experiences/fog/motion.js';
const makePage=(n,lines)=>({id:n.toString(16).padStart(24,'0'),title:'記事'+n,lines:['記事'+n,...lines].map(text=>({text}))});
const excerpt=lines=>lines[1].text.trim();
const phrases=['この言葉が生まれる条件を考えます。','同じ言葉でも異なる文脈では異なる認識が形成されます。','その後に別の解釈を見いだすことができます。'];
test('fog extracts only contiguous source sentences and requires both contexts',()=>{
  const page=makePage(1,phrases);
  assert.deepEqual(extractFogPassage(page,excerpt,()=>.1),{before:phrases[0],fragment:phrases[1],after:phrases[2]});
  assert.equal(extractFogPassage(makePage(1,phrases.slice(0,2)),excerpt),null);
  assert.equal(extractFogPassage(makePage(1,[phrases[0],'table:test',' A   B',phrases[1],phrases[2]]),excerpt),null);
  assert.equal(extractFogPassage(makePage(1,[phrases[0],'FIG.1 Figure',phrases[1],phrases[2]]),excerpt),null);
});
test('disclosure order is independently selectable and retreat restores the prior state',()=>{
  const f=createFogDisclosure();f.select('id');
  f.reveal('after');assert.deepEqual(f.state,{before:false,after:true,title:false});
  f.reveal('before');assert.deepEqual(f.state,{before:true,after:true,title:false});
  f.retreat();assert.deepEqual(f.state,{before:false,after:true,title:false});
  f.clear();assert.deepEqual(f.state,{before:true,after:true,title:true});
  f.retreat();assert.deepEqual(f.state,{before:false,after:true,title:false});
  f.retreat();f.retreat();assert.equal(f.selection,null);
  f.select('id2');f.clear();assert.equal(f.state.title,true);f.reset();assert.equal(f.selection,null);
});
test('batch requests no more than twenty articles with at most four in flight; previous articles deprioritized',async()=>{
  const pages=Array.from({length:40},(_,i)=>makePage(i+1,phrases));
  let count=0,inflight=0,peak=0;
  const batch=await loadFogBatch(pages,{signal:new AbortController().signal,random:()=>.5,excluded:new Set([pages[0].id]),routeExcerpt:excerpt,readPage:async id=>{count++;inflight++;peak=Math.max(peak,inflight);await Promise.resolve();inflight--;return pages.find(p=>p.id===id)}});
  assert.equal(batch.length,4);assert.equal(count,4);assert.equal(peak,4);assert.ok(batch.every(p=>p.id!==pages[0].id));
  count=0;const empty=await loadFogBatch(pages,{signal:new AbortController().signal,routeExcerpt:excerpt,readPage:async()=>{count++;return {lines:[]}}});
  assert.deepEqual(empty,[]);assert.equal(count,FOG_REQUEST_LIMIT);
});
test('fog smooth periodic noise tiles; speed and deformation periods are independent',()=>{
  for(const layer of FOG_LAYERS){
    assert.ok(Math.abs(tileNoise(.27,.43,layer.scale,layer.seed)-tileNoise(1.27,-.57,layer.scale,layer.seed))<1e-12);
    const a=fogLayerState(layer,20);assert.equal(a.offsetX,layer.speed*20/1440);
    const near=fogLayerState(layer,layer.period-1e-6),next=fogLayerState(layer,layer.period);
    assert.equal(next.index,1);assert.ok(near.blend>.9999);assert.equal(next.blend,0);
  }
  assert.deepEqual(FOG_LAYERS.map(l=>l.speed),[.5,1.4,2.8]);
});
test('fog tween interrupts continuously and settles immediately when requested',()=>{
  const t=createFogTween();t.transition({focus:1},0,FOG_DURATION.focus);
  const middle=t.sample(300).focus;assert.ok(middle>0&&middle<1);
  t.transition({focus:0,before:1},300,FOG_DURATION.context);assert.equal(t.sample(300).focus,middle);
  assert.equal(t.sample(1100).before,1);assert.equal(t.sample(1100).focus,0);
  t.transition({clear:1},1200,0);assert.equal(t.sample(1200).clear,1);
  assert.equal(fogEase(0),0);assert.equal(fogEase(1),1);
});
