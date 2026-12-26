import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {synchronizeLibrary,appendHistory,landscapeSummary,articleBody,readPrevious,writeLibrary,validateLibrary,version} from '../scripts/sync-library.mjs';

const id=n=>n.toString(16).padStart(24,'0'),A=id(1),B=id(2),C=id(3),D=id(4),S=id(5);
const figure='https://scrapbox.io/files/0123456789abcdef01234567.png';
// title, updated, body lines after the title, list descriptions
function corpus(){
  return new Map([
    [A,{title:'時間の認識',updated:100,lines:['[過去の認識]は現在から組み立てられる。','['+figure+']','元のChatGPT会話 https://chatgpt.com/c/x'],descriptions:['時間の認識','[過去の認識]は現在から組み立てられる。']}],
    [B,{title:'過去の認識',updated:100,lines:['時間の認識から続く。'],descriptions:[]}],
    [C,{title:'世界の余白',updated:100,lines:['余白は #時間の認識 のための空間。'],descriptions:['世界の余白','余白は空間。']}],
    [S,{title:'settings',updated:100,lines:['x'],descriptions:[]}]
  ]);
}
const links={[A]:['過去の認識','存在しない頁'],[B]:[],[C]:['時間の認識'],[S]:[]};
const detailPrefix='/api/pages/v2/vivia/';
function cosense(pages,{mutate}={}){
  const calls=[];let lists=0;
  const get=async path=>{
    calls.push(path);
    if(path.startsWith('/api/pages/vivia?')&&++lists===2)mutate?.(pages);
    const entries=[...pages].map(([pid,p],i)=>({id:pid,title:p.title,created:1000+i,updated:p.updated,commitId:'c'+p.updated,descriptions:p.descriptions,linked:pid===A||pid===B?1:0}));
    if(path.startsWith('/api/pages/vivia?'))return {data:{count:entries.length,pages:entries}};
    if(path.startsWith('/api/pages/vivia/search/titles'))return {data:entries.map(e=>({id:e.id,title:e.title,links:links[e.id]??[]}))};
    assert.ok(path.startsWith(detailPrefix),path);
    const title=decodeURIComponent(path.slice(detailPrefix.length)),found=[...pages].find(([,p])=>p.title===title);
    const [pid,p]=found;
    return {data:{id:pid,title,updated:p.updated,lines:[title,...p.lines].map((text,i)=>({id:pid.slice(0,20)+String(i).padStart(4,'0'),text}))}};
  };
  return {get,calls,details:()=>calls.filter(c=>!c.includes('?')&&!c.includes('/search/')).map(c=>decodeURIComponent(c.split('/').at(-1)))};
}
const empty=()=>({state:null,shelf:null,connections:null,rail:null,history:{schemaVersion:1,entries:[]},railHistory:{schemaVersion:1,entries:[]},catalog:[{id:A,title:'時間の認識',station:true,links:[]}],articles:{}});
const next=(result,previous)=>({...previous,state:result.state,shelf:result.shelf,connections:result.connections,rail:result.rail,strata:result.strata,figures:result.figures,history:result.history,railHistory:result.railHistory,articles:{...previous.articles,...result.articles}});
// The named words are read by their own allowance; the tests of the rest keep it at zero.
const options=(api,now=2000)=>({get:api.get,wait:async()=>{},now:()=>now,namedLimit:0});

test('first run builds shelf, cited connections, landscape history and reviewed article bodies',async()=>{
  const api=cosense(corpus()),result=await synchronizeLibrary(empty(),options(api));
  assert.deepEqual(result.shelf.map(b=>b.title),['時間の認識','過去の認識','世界の余白']);
  // An empty list description falls back to the opening lines of the page.
  assert.equal(result.shelf[0].excerpt,'過去の認識は現在から組み立てられる。');
  // The rail index lists every shelf page with the titles it links to, in shelf order.
  assert.deepEqual(result.rail.map(p=>p.id),result.shelf.map(b=>b.id));
  assert.deepEqual(result.rail[0],{id:result.shelf[0].id,title:result.shelf[0].title,links:[...new Set(links[result.shelf[0].id]??[])]});
  assert.equal(result.shelf[1].excerpt,'時間の認識から続く。');
  assert.deepEqual(Object.keys(result.connections.edges).sort(),[A,C]);
  assert.deepEqual(result.connections.edges[A][B],[A.slice(0,20)+'0001','','過去の認識','は現在から組み立てられる。']);
  assert.equal(result.connections.edges[C][A][2],'時間の認識');
  assert.deepEqual(result.connections.linked,[A,B]);
  assert.deepEqual(Object.keys(result.articles),[A]);
  assert.deepEqual(result.articles[A],{title:'時間の認識',lines:['時間の認識','[過去の認識]は現在から組み立てられる。','['+figure+']'],image:figure});
  assert.deepEqual(result.state.pages[A],['時間の認識',1000,100,'c100']);
  assert.ok(!Object.hasOwn(result.state.pages,D)&&Object.hasOwn(result.state.pages,S));
  assert.equal(result.history.entries.length,1);assert.equal(result.history.entries[0].asOf,2000);
  // The first rail record has nothing to compare with.
  assert.deepEqual(result.railHistory.entries,[{asOf:2000,stations:3,connected:3,sections:2,networks:[['時間の認識',3,2]],change:null}]);
  assert.deepEqual(api.details().sort(),['世界の余白','時間の認識','過去の認識'].sort());
  assert.equal(result.stats.articles.refreshed,1);
  // 堆層 facts per page version: [updated, embeds an image, one short sentence].
  assert.deepEqual(result.strata,{schemaVersion:1,facts:{[A]:[100,1,1],[B]:[100,0,1],[C]:[100,0,1]}});
  assert.deepEqual(result.stats.strata,{known:3,decided:3,waiting:0});
  // The fixture list carries no image, so no figure is published.
  assert.deepEqual(result.figures,{schemaVersion:1,images:{}});assert.equal(result.stats.figures,0);
  // The 壁 lengths come from the page list; the fixture list carries none, so none is stored.
  assert.deepEqual(result.volumes,{schemaVersion:1,chars:{}});
});

test('堆層 facts wait for a later run beyond the per-run body limit',async()=>{
  const pages=corpus(),first=await synchronizeLibrary(empty(),{...options(cosense(pages)),strataLimit:0});
  // Bodies already read for the shelf, connections or articles are still used.
  assert.deepEqual(first.stats.strata,{known:3,decided:3,waiting:0});
  pages.set(D,{title:'存在しない頁',updated:300,lines:['新しい頁。'],descriptions:['存在しない頁','新しい頁。']});
  const api=cosense(pages),held=await synchronizeLibrary(next(first,empty()),{...options(api,3000),strataLimit:0});
  assert.equal(Object.hasOwn(held.strata.facts,D),false);assert.equal(held.stats.strata.waiting,1);
  const later=await synchronizeLibrary(next(held,empty()),options(cosense(pages),4000));
  assert.deepEqual(later.strata.facts[D],[300,0,1]);assert.equal(later.stats.strata.waiting,0);
});

test('unchanged pages are not fetched again and keep byte-identical output',async()=>{
  const pages=corpus(),first=await synchronizeLibrary(empty(),options(cosense(pages)));
  const api=cosense(pages),second=await synchronizeLibrary(next(first,empty()),options(api,3000));
  assert.deepEqual(api.details(),[]);
  for(const key of ['state','shelf','connections','landscape','rail','strata','figures','history','railHistory'])assert.equal(JSON.stringify(second[key]),JSON.stringify(first[key]));
  assert.deepEqual(second.articles,{});assert.equal(second.stats.articles.kept,1);assert.equal(second.stats.landscape.recorded,false);assert.equal(second.stats.rail.recorded,false);
});

test('only changed sources, new link targets and new pages are fetched',async()=>{
  const pages=corpus(),previous=next(await synchronizeLibrary(empty(),options(cosense(pages))),empty());
  pages.get(C).updated=200;pages.get(C).lines=['余白は[過去の認識]にもある。'];links[C]=['過去の認識'];
  pages.set(D,{title:'存在しない頁',updated:300,lines:['新しい頁。'],descriptions:['存在しない頁','新しい頁。']});
  try{
    const api=cosense(pages),result=await synchronizeLibrary(previous,options(api,3000));
    // A is unchanged but its formerly unresolved link now has a target, so its lines are needed.
    // The new page is read once for its 堆層 facts; unchanged B keeps the facts it had.
    assert.deepEqual(api.details().sort(),['世界の余白','時間の認識','存在しない頁'].sort());
    assert.deepEqual(result.strata.facts[B],previous.strata.facts[B]);assert.deepEqual(result.strata.facts[D],[300,0,1]);
    assert.deepEqual(Object.keys(result.connections.edges[A]).sort(),[B,D]);
    assert.equal(result.connections.edges[A][D],null);
    assert.deepEqual(Object.keys(result.connections.edges[C]),[B]);
    assert.equal(result.shelf.length,4);assert.equal(result.shelf.find(b=>b.id===B).excerpt,'時間の認識から続く。');
    // The catalog article is fetched for its citations, but its unchanged body is kept.
    assert.deepEqual(result.articles,{});assert.equal(result.stats.articles.kept,1);
  }finally{links[C]=['時間の認識']}
});

test('deleted pages leave the shelf; renamed or missing catalog articles keep their prior body',async()=>{
  const pages=corpus(),previous=next(await synchronizeLibrary(empty(),options(cosense(pages))),empty());
  pages.delete(C);pages.get(A).title='時間の再認識';pages.get(A).updated=400;pages.get(A).descriptions=['時間の再認識','本文。'];
  const result=await synchronizeLibrary(previous,options(cosense(pages),3000));
  assert.deepEqual(result.shelf.map(b=>b.id),[A,B]);assert.ok(!Object.hasOwn(result.connections.edges,C));
  assert.deepEqual(result.articles,{});assert.equal(result.stats.articles.renamed,1);
  pages.delete(A);
  const gone=await synchronizeLibrary(previous,options(cosense(pages),3000));
  assert.equal(gone.stats.articles.missing,1);assert.deepEqual(gone.shelf.map(b=>b.id),[B]);
});

test('inconsistent or moving public snapshots are refused',async()=>{
  const moving=cosense(corpus(),{mutate:pages=>{pages.get(B).updated=999}});
  await assert.rejects(synchronizeLibrary(empty(),options(moving)),/snapshot changed during collection/);
  const pages=corpus(),api=cosense(pages),stale=async path=>{
    const response=await api.get(path);
    if(!path.includes('?')&&!path.includes('/search/'))response.data.updated=1;
    return response;
  };
  await assert.rejects(synchronizeLibrary(empty(),{...options(api),get:stale}),/Changed or inconsistent source/);
  const none=async path=>path.includes('/search/')?{data:[]}:api.get(path);
  await assert.rejects(synchronizeLibrary(empty(),{...options(api),get:none}),/Title index\/list mismatch/);
  const vacant=async path=>path.includes('?')?{data:{count:0,pages:[]}}:api.get(path);
  await assert.rejects(synchronizeLibrary(empty(),{...options(api),get:vacant}),/refusing deletion/);
});

test('landscape history records only structural change and never moves backwards',()=>{
  const landscape={mappedCount:3,pages:[{},{},{},{}],tags:[{name:'時間',ids:[0,1]},{name:'余白',ids:[1,2]}],groups:[[0,1]],branches:[[[0,1]]]};
  const entry=landscapeSummary(landscape,10);
  assert.deepEqual(entry,{asOf:10,pages:4,mapped:3,islands:[{articles:3,topics:[{name:'時間',articles:2},{name:'余白',articles:2}]}]});
  const history=appendHistory({schemaVersion:1,entries:[]},entry);
  assert.equal(appendHistory(history,{...entry,asOf:20}),history);
  assert.equal(appendHistory(history,{...entry,asOf:20,mapped:4}).entries.length,2);
  assert.throws(()=>appendHistory(history,{...entry,asOf:10,mapped:4}),/advance in time/);
  assert.throws(()=>appendHistory({entries:[]},entry),/Invalid landscape history/);
});

test('article bodies drop private conversation links; invalid output is refused before writing',()=>{
  assert.deepEqual(articleBody('t',[{text:'t'},{text:'元のChatGPT会話'},{text:'a'}]),{title:'t',lines:['t','a'],image:null});
  assert.deepEqual(version({title:'t',created:1,updated:2}),['t',1,2,null]);
  const valid={shelf:[{id:A,title:'a',excerpt:''}],connections:{edges:{},linked:[]},landscape:{pages:[{}],tags:[],groups:[],branches:[]},rail:[{id:A,title:'a',links:[]}],articles:{}};
  validateLibrary(valid,[]);
  assert.throws(()=>validateLibrary({...valid,shelf:[]},[]),/Invalid shelf/);
  assert.throws(()=>validateLibrary({...valid,connections:{edges:{[A]:{[B]:null}},linked:[]}},[]),/outside the shelf/);
  assert.throws(()=>validateLibrary({...valid,landscape:{pages:[{}],tags:[{ids:[5]}],groups:[[0]],branches:[[]]}},[]),/Invalid landscape/);
  assert.throws(()=>validateLibrary({...valid,rail:[]},[]),/Invalid rail index/);
  assert.throws(()=>validateLibrary({...valid,rail:[{id:A,title:'other',links:[]}]},[]),/Invalid rail index/);
  assert.throws(()=>validateLibrary({...valid,articles:{[A]:{title:'a',lines:['a']}}},[]),/Invalid article body/);
});

test('files round-trip through the repository layout',async()=>{
  const root=mkdtempSync(join(tmpdir(),'vivia-library-'));
  try{
    mkdirSync(join(root,'data'));mkdirSync(join(root,'editorial'));
    writeFileSync(join(root,'data/catalog.json'),JSON.stringify(empty().catalog));
    writeFileSync(join(root,'editorial/landscape-history.json'),JSON.stringify({schemaVersion:1,entries:[]}));
    writeFileSync(join(root,'editorial/railway-history.json'),JSON.stringify({schemaVersion:1,entries:[]}));
    const pages=corpus(),first=await synchronizeLibrary(readPrevious(root),options(cosense(pages)));
    writeLibrary(root,first);
    assert.equal(readFileSync(join(root,'data/shelf.json'),'utf8'),JSON.stringify(first.shelf)+'\n');
    assert.equal(readFileSync(join(root,'editorial/railway-history.json'),'utf8'),JSON.stringify(first.railHistory)+'\n');
    const api=cosense(pages),second=await synchronizeLibrary(readPrevious(root),options(api,3000));
    assert.deepEqual(api.details(),[]);assert.equal(JSON.stringify(second.shelf),JSON.stringify(first.shelf));
  }finally{rmSync(root,{recursive:true,force:true})}
});

test('the named words follow the sync: changed pages are read, a few each run, and an unchanged run reads none',async()=>{
  const pages=corpus();
  pages.get(B).lines=['これを「遅れて届く理解」と呼びたい。'];pages.get(C).lines=['遅れて届く理解は #時間の認識 にも要る。'];
  const run=(previous,limit,now)=>{const api=cosense(pages);return synchronizeLibrary(previous,{...options(api,now),namedLimit:limit}).then(result=>({result,api}))};
  const carry=(result,previous)=>({...next(result,previous),named:result.named,namedState:result.namedState});
  const first=await run(empty(),60,2000);
  assert.deepEqual(first.result.named.words,[{term:'遅れて届く理解',en:'',sentence:'これを「遅れて届く理解」と呼びたい。',page:B,uses:[C]}]);
  assert.deepEqual(first.result.stats.named,{words:1,used:1,read:3,waiting:0});
  // The private line of the first page never reaches the stored state.
  assert.doesNotMatch(JSON.stringify(first.result.namedState),/chatgpt/i);
  const second=await run(carry(first.result,empty()),60,3000);
  assert.deepEqual(second.api.details(),[]);assert.deepEqual(second.result.named.words,first.result.named.words);
  assert.deepEqual(second.result.namedState,first.result.namedState);
  // One page stops using the word; the page that named it is not read again.
  pages.get(C).updated=500;pages.get(C).lines=['余白は #時間の認識 のための空間。'];
  const third=await run(carry(second.result,empty()),60,4000);
  assert.ok(third.api.details().includes('世界の余白')&&!third.api.details().includes('過去の認識'));assert.deepEqual(third.result.named.words[0].uses,[]);
  // A body the sync reads for another reason costs the named words nothing: the page stops naming, the word goes.
  pages.get(B).updated=600;pages.get(B).lines=['時間の認識から続く。'];
  const last=await run(carry(third.result,empty()),0,5000);
  assert.deepEqual(last.result.named.words,[]);assert.equal(last.result.stats.named.waiting,0);
});
