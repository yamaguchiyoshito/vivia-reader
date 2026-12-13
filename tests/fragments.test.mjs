import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {FRAGMENT_SPEC as S,extractBodyFragments,extractExcerptFragments,fragmentHold,fragmentLifetime,fragmentOpacity,charCount,pickFragment} from '../packages/knowledge/fragments/index.js';
import {buildFragmentIndex} from '../scripts/build-fragments.mjs';

const article={id:'000000000000000000000001',title:'時間と記憶'};
const sentence='同じ時刻にいることと、同じ時間を生きていることは違う。';
const second='人間が受け取った認識は、時間を経て異なる形で展開される。';
test('complete raw sentences preserve punctuation and exact source offsets; skip markup, code, metadata and partial lines',()=>{
 const lines=[article.title,'  '+sentence+' '+second,'[* '+sentence+']','code:js',' '+second,'#タグ','[https://example.com]','> '+sentence,'これは途中で途切れた文章のため提示できません','出典：'+second,'table:x',' '+sentence];
 const result=extractBodyFragments(article,lines);
 assert.deepEqual(result.map(x=>x.text),[sentence,second]);
 for(const x of result){assert.equal(lines[x.line].slice(x.start,x.end),x.text);assert.equal(x.source,'stored-body')}
 assert.ok(result.every(x=>charCount(x.text)>=18&&charCount(x.text)<=60));
});
test('excerpt is a complete exact substring with explicit unknown full-body location',()=>{
 const page={...article,excerpt:sentence+' '+second+' 次の文章は途中で…'};
 const result=extractExcerptFragments(page);
 assert.deepEqual(result.map(x=>x.text),[sentence,second]);
 for(const x of result){assert.equal(page.excerpt.slice(x.start,x.end),x.text);assert.equal(x.line,null);assert.equal(x.source,'stored-excerpt')}
 assert.deepEqual(extractExcerptFragments({...article,excerpt:'記事名だけで本文の文章がない'}),[]);
});
test('adaptive reading time and smooth bounded opacity',()=>{
 const short='あ'.repeat(18),long='あ'.repeat(60);
 assert.equal(fragmentHold(short),4.8);assert.equal(fragmentHold(long),10);
 assert.ok(Math.abs(fragmentLifetime(long)-17.5)<1e-8);
 assert.ok(Math.abs(fragmentLifetime(short)-12.3)<1e-8);
 assert.equal(fragmentOpacity(0,long),0);assert.equal(fragmentOpacity(2.3,long),1);
 assert.equal(fragmentOpacity(12,long),1);assert.ok(fragmentOpacity(15,long)<1);
 assert.ok(fragmentOpacity(fragmentLifetime(long),long)<1e-8);
});
test('variable manifestation avoids recent fragments but can repeat when necessary',()=>{
 const a={id:'a'},b={id:'b'};
 assert.equal(pickFragment([a,b],['a'],()=>0),b);assert.equal(pickFragment([a],['a'],()=>0),a);
 assert.equal(pickFragment([]),null);
});
test('full published snapshot: all indexed passages are complete unchanged substrings with correct identity',()=>{
 const dir=fileURLToPath(new URL('../data/',import.meta.url));
 const index=buildFragmentIndex(dir);
 const pages=JSON.parse(readFileSync(join(dir,'landscape.json'),'utf8')).pages;
 const byId=new Map(pages.map(p=>[p.id,p]));const ids=new Set();
 assert.ok(index.stats.eligibleArticles>0&&index.stats.eligibleArticles<=pages.length);
 assert.ok(index.stats.bodyArticles>0);assert.ok(index.stats.excerptArticles>0);
 let n=0;
 for(const [id,fragments] of Object.entries(index.entries)){
  const page=byId.get(id);assert.ok(page);
  const body=fragments[0].source==='stored-body'?JSON.parse(readFileSync(join(dir,id+'.json'),'utf8')):null;
  for(const f of fragments){
   assert.equal(f.articleId,id);assert.ok(!ids.has(f.id));ids.add(f.id);n++;
   const raw=body?body.lines[f.line]:page.excerpt;
   assert.equal(raw.slice(f.start,f.end),f.text);
   assert.ok(charCount(f.text)>=S.selection.minChars&&charCount(f.text)<=S.selection.maxChars);
   assert.match(f.text,/[。！？!?\.][」』”’）)]*$/u);
  }
 }
 assert.equal(n,index.stats.total);
 const time=pages.find(p=>p.title==='時間的共在');
 assert.ok(index.entries[time.id].some(f=>f.text===sentence&&f.source==='stored-body'));
 console.log('Verified fragment index',index.stats);
});

test('missing or invalid published index recovers from stored excerpts without inventing a sentence',async()=>{
 const {loadFragmentIndex,validateFragmentIndex}=await import('../packages/knowledge/fragments/index.js');
 const pages=[{...article,excerpt:sentence+' '+second}];
 for(const load of [()=>Promise.reject(Error('HTTP 404')),async()=>({entries:{}})]){
  const index=await loadFragmentIndex(pages,load);
  assert.equal(index.fallback,true);
  assert.deepEqual(index.entries[article.id].map(x=>x.text),[sentence,second]);
 }
 const good={entries:{[article.id]:extractExcerptFragments(pages[0])}};
 assert.equal((await loadFragmentIndex(pages,async()=>good)).fallback,undefined);
 assert.throws(()=>validateFragmentIndex(pages,{entries:{[article.id]:[{id:'invalid',text:'wrong',articleId:article.id}]}}));
});
test('presentation module and conservative excerpt fallback work without Intl.Segmenter',async()=>{
 const native=Intl.Segmenter;
 try{
  Intl.Segmenter=undefined;
  const mod=await import('../packages/knowledge/fragments/index.js?legacy-test');
  assert.equal(mod.fragmentHold(sentence),Math.max(4.8,Array.from(sentence).length/6));
  const index=mod.excerptFallbackIndex([{...article,excerpt:sentence+' '+second}]);
  assert.deepEqual(index.entries[article.id].map(x=>x.text),[sentence,second]);
 }finally{Intl.Segmenter=native}
});
