import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {SEED_SPEC as S,ageBand,classifySeed,createSeedSelector,loadSeedLibrary,validateSeedLibrary} from '../packages/knowledge/seeds/model.js';
import {extractPage,extractExcerpt,deduplicate,compileLibrary,sha,POLICY_VERSION} from '../scripts/seed-compiler.mjs';
import {buildBootstrap} from '../scripts/build-seeds.mjs';
import {synchronize,listPages} from '../scripts/sync-scrapbox.mjs';
import {buildGraph} from '../apps/reader/src/experiences/ripple/model/graph.js';
const A='000000000000000000000001',B='000000000000000000000002',C='000000000000000000000003',D='000000000000000000000004';
const now=1797000000,day=86400;
const meta=(id,title,age=1,updated=100)=>({id,title,created:now-age*day,updated,commitId:'c'+updated});
const first='同じ時刻にいることと、同じ時間を生きていることは違う。',second='変化しないものがあるから、変化に気づくことができる。';
const manual='未来の仕事のために今日の余力を使う';
const corpus=()=>[
 [meta(A,'時間の認識',2),['時間の認識',first,'#時間'],['過去の認識']],
 [meta(B,'過去の認識',40),['過去の認識',second,'#時間'],[]],
 [meta(C,'世界の余白',20),['世界の余白','余白は、まだ発生していない出来事のための空間でもある。'],[]],
 [meta(D,S.selection.explicitPage,1),[S.selection.explicitPage,manual],[]]
];
function library(){
 return compileLibrary({policyVersion:POLICY_VERSION,asOf:now,pages:Object.fromEntries(corpus().map(([p,l,links])=>[p.id,extractPage(p,l,{links})]))});
}
test('source text, offsets, tags, hashes; no rewriting or metadata/code/unfinished excerpts',()=>{
 const p=meta(A,'時間の認識'),lines=[p.title,'  '+first,'[* '+second+']','#時間','以下の図は構造を示している。','code:x',' '+first,'table:y',' '+second,'文章が途中で終わっているので','https://example.com','見出し'];
 const page=extractPage(p,lines);
 assert.deepEqual(page.seeds.map(s=>s.text),[first,second]);
 assert.deepEqual(page.tags,['時間']);
 for(const s of page.seeds){assert.equal(lines[s.line].slice(s.start,s.end),s.text);assert.equal(s.sourceHash,sha(JSON.stringify(lines)));assert.equal(s.articleId,p.id)}
 assert.equal(extractPage(p,[...lines,'#波紋対象外']).seeds.length,0);
 assert.equal(extractExcerpt(p,'文が終わっていない').seeds.length,0);
});
test('explicit seed page accepts unpunctuated independent text and prioritizes exact duplicate',()=>{
 const p=meta(D,S.selection.explicitPage),seed=extractPage(p,[p.title,manual]).seeds[0];
 assert.equal(seed.origin,'seeding');assert.equal(seed.text,manual);
 assert.equal(extractPage(meta(A,'通常記事'),['通常記事',manual]).seeds.length,0);
 const d=deduplicate([ {...seed,id:'seed-alt',origin:'extraction'},seed ]);
 assert.deepEqual(d,[seed]);
 const long=first.replace('違う','異なる'),a={...seed,id:'a',text:first,origin:'extraction'},b={...seed,id:'b',text:first.replace('。','！'),origin:'extraction'};
 assert.equal(deduplicate([a,b]).length,1);
 assert.equal(classifySeed('この認識は必ずしも正しいとは限らない。'),'inversion');
});
test('age bands are exclusive; four encounter modes use verifiable evidence and fallback',()=>{
 const l=library(),g=buildGraph(l.pages,l.connections),a=l.seeds.find(s=>s.articleId===A);
 const expected={seeded:D,recent:A,middle:C,old:B};
 for(const [band,id] of Object.entries(expected))assert.equal(ageBand(l.seeds.find(s=>s.articleId===id),g.byId.get(id),now),band);
 for(const [mode,r] of [['link',.01],['tag',.26],['time',.51],['random',.76]]){
  const q=createSeedSelector(l,g,()=>r).companion(a);
  assert.equal(q.reason.mode,mode);
  if(mode==='link')assert.deepEqual(q.paths,[[A,B]]);
  else assert.deepEqual(q.paths,[]);
  if(mode==='tag')assert.ok(q.reason.shared.length>0);
  if(mode==='time')assert.ok(q.reason.gapDays>=S.encounter.minAgeGapDays);
  assert.notEqual(q.seed.id,a.id);
 }
 const q=createSeedSelector(l,g,()=>0).companion(a,l.seeds.filter(s=>[A,B,C].includes(s.articleId)).map(s=>s.id));
 assert.equal(q.reason.mode,'random');assert.equal(q.seed.articleId,D);
});
test('seed identity is stable across source line moves and different for edited text',()=>{
 const p=meta(A,'時間の認識'),a=extractPage(p,[p.title,first]).seeds[0],b=extractPage(p,[p.title,'',first]).seeds[0],c=extractPage(p,[p.title,second]).seeds[0];
 assert.equal(a.id,b.id);assert.notEqual(a.line,b.line);assert.notEqual(a.id,c.id);
});
function fixture(rows,{fail=null,changeList=false}={}){
 let lists=0;const details=[];
 return {details,get:async path=>{
  if(path.startsWith('/api/pages/vivia?')){lists++;const pages=rows.map(([p])=>p);return {data:{count:pages.length,pages:changeList&&lists>1?pages.slice(0,-1):pages}}}
  if(path.includes('/search/titles'))return {data:rows.map(([p,l,links])=>({id:p.id,title:p.title,updated:p.updated,links})),following:null};
  const name=decodeURIComponent(path.split('/').at(-1));details.push(name);
  if(fail===name)throw Error('HTTP 503');
  const [p,lines]=rows.find(([p])=>p.title===name);
  return {data:{...p,lines:lines.map((text,i)=>({id:'line'+i,text}))}};
 }};
}
test('initial full sync, delta-only body retrieval, rename/update, deletion, and failure preservation',async()=>{
 const rows=corpus(),one=fixture(rows),options={wait:async()=>{},now:()=>now};
 const initial=await synchronize(null,{...options,get:one.get});assert.equal(one.details.length,4);assert.equal(initial.stats.changed,4);assert.deepEqual(initial.library,compileLibrary(initial.state));
 const unchanged=fixture(rows);const result=await synchronize(initial.state,{...options,get:unchanged.get});assert.equal(unchanged.details.length,0);assert.equal(result.stats.unchanged,4);
 const newer=[rows[0],[meta(B,'改名した認識',40,101),['改名した認識',second,'#時間'],[]],rows[3]];
 const delta=fixture(newer);const changed=await synchronize(initial.state,{...options,get:delta.get});
 assert.deepEqual(delta.details,['改名した認識']);assert.equal(changed.stats.removed,1);
 assert.equal(changed.state.pages[B].title,'改名した認識');assert.equal(changed.state.pages[C],undefined);
 const before=JSON.stringify(initial.state);
 await assert.rejects(synchronize(initial.state,{...options,get:fixture(newer,{fail:'改名した認識'}).get}));
 await assert.rejects(synchronize(initial.state,{...options,get:fixture(newer,{changeList:true}).get}));
 assert.equal(JSON.stringify(initial.state),before);
});
test('invalid/incomplete index cannot silently delete the source snapshot',async()=>{
 await assert.rejects(listPages(async()=>({data:{count:2,pages:[]}}),async()=>{}));
 const d=library();
 const recovered=await loadSeedLibrary(async()=>{throw Error('404')},async()=>d);
 assert.equal(recovered.mirror,true);assert.deepEqual(recovered.seeds,d.seeds);
 await assert.rejects(loadSeedLibrary(async()=>({}),async()=>({})));
 assert.throws(()=>validateSeedLibrary({...d,seeds:[...d.seeds,d.seeds[0]]}));
});
test('bootstrap from the real fixed snapshots is explicit and preserves raw substrings',()=>{
 const dir=fileURLToPath(new URL('../data/',import.meta.url)),l=buildBootstrap(dir);
 assert.equal(l.mode,'bootstrap');assert.ok(l.stats.seeds>100&&l.stats.body>0&&l.stats.excerpt>0);
 const pages=JSON.parse(readFileSync(new URL('../data/landscape.json',import.meta.url),'utf8')).pages;
 const byId=new Map(pages.map(p=>[p.id,p]));
 for(const s of l.seeds){
  const p=byId.get(s.articleId),raw=s.source==='stored-excerpt'?p.excerpt:JSON.parse(readFileSync(new URL('../data/'+p.id+'.json',import.meta.url),'utf8')).lines[s.line];
  assert.equal(raw.slice(s.start,s.end),s.text);
 }
 console.log('Bootstrap seeds',l.stats);
});

test('title whitespace is tolerated but a mismatched first line is excluded without rewriting source',()=>{
 const p=meta(A,'時間の認識');
 const ok=extractPage({...p,title:p.title+' '},[p.title,first]);assert.equal(ok.seeds.length,1);
 const excluded=extractPage(p,['別の先頭行',first]);assert.equal(excluded.seeds.length,0);assert.equal(excluded.excludedReason,'title-line-mismatch');
});
