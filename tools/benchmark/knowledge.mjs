// Synthetic public-safe load fixtures only; no network, private store or actual Evidence.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { synchronize } from '../../scripts/sync-scrapbox.mjs';
import { analyze } from '../../scripts/knowledge-gardener.mjs';
import { normalize } from '../../pie/core/evidence.mjs';
import { generateGraph } from '../../pie/core/interest-graph.mjs';
import { environment, report, sha, stats } from './shared.mjs';

const full=process.argv.includes('--full'), path=process.argv[2]??'benchmark-results/knowledge.json';
const now=1800000000, day=86400, at='2026-01-01T00:00:00Z', asOf='2026-01-02T00:00:00Z';
const id=i=>i.toString(16).padStart(24,'0');
const title=i=>'Synthetic article '+i;
function corpus(n,changes=0){
  return Array.from({length:n},(_,i)=>{
    const changed=i<changes,updated=now-day*(1+i%90)+Number(changed);
    const p={id:id(i+1),title:title(i),created:now-day*100,updated,commitId:'c'+updated};
    return {p,links:i&&i%5===0?[title(i-1)]:[],
      lines:[p.title,'構造を比較すると異なる関係を観測することができます。',changed?'更新された内容から新しい接続を検討します。':'時間の変化を観測するための合成文章です。','#group'+i%97]};
  });
}
function mock(rows){
  const calls={list:0,links:0,body:0,delayMs:0},byTitle=new Map(rows.map(r=>[r.p.title,r]));
  return {calls,wait:async ms=>{calls.delayMs+=ms},get:async path=>{
    if(path.startsWith('/api/pages/vivia?')){
      calls.list++;const skip=Number(new URL(path,'https://fixture.invalid').searchParams.get('skip'));
      return {data:{count:rows.length,pages:rows.slice(skip,skip+100).map(r=>r.p)}};
    }
    if(path.startsWith('/api/pages/vivia/search/titles')){
      calls.links++;return {data:rows.map(r=>({...r.p,links:r.links})),following:null};
    }
    if(path.startsWith('/api/pages/v2/vivia/')){
      calls.body++;const row=byTitle.get(decodeURIComponent(path.split('/').at(-1)));
      if(!row)throw Error('Unknown fixture body');return {data:{...row.p,lines:row.lines}};
    }
    throw Error('Unexpected fixture request');
  }};
}
const sync=[];
for(const n of full?[500,1000,5000,10000]:[500,1000]){
  let previous=null;
  for(const [scenario,changed] of [['initial',0],['unchanged',0],['one-change',1],['ten-percent',Math.ceil(n*.1)]]){
    const fixture=mock(corpus(n,changed));
    const start=performance.now();
    const result=await synchronize(previous,{...fixture,now:()=>now});
    const ms=performance.now()-start,expected=scenario==='initial'?n:scenario==='unchanged'?0:scenario==='one-change'?1:changed-1;
    assert.equal(fixture.calls.body,expected,scenario);assert.equal(result.stats.changed,expected);
    sync.push({n,scenario,wallMs:ms,requests:fixture.calls,changed:result.stats.changed,stateDigest:sha(JSON.stringify(result.state))});
    previous=result.state;
  }
}
const gardener=[];
for(const n of full?[500,1000,5000,10000]:[500,1000,5000]){
  const pages=Object.fromEntries(Array.from({length:n},(_,i)=>{
    const p={id:id(i+1),title:title(i),links:i&&i%5===0?[title(i-1)]:[],tags:[],terms:['topic'+i%97,'sub'+i%97,'cross'+i%53],updated:now-day*(1+i%90),sourceHash:id(i+1)};
    return [p.id,p];
  }));
  const state={asOf:now,pages},raw=[];let digest;
  for(let i=0;i<(full?5:2);i++){
    const start=performance.now(),r=analyze(state);raw.push(performance.now()-start);
    const hash=sha(JSON.stringify(r));if(digest)assert.equal(hash,digest);digest=hash;
  }
  gardener.push({n,enumeratedPairUpperBound:n*(n-1)/2,rawMs:raw,ms:stats(raw),digest});
}
const pie=[],source={source_id:'fixture',provider:'github',account_id:'synthetic-account',person_id:'synthetic-person',adapter_id:'fixture',scope:'public',enabled:true,capabilities:{delta:false,deletion:false}};
const rules={schema_version:1,terms:[{key:'systems',node_type:'interest',label:'自己組織化',aliases:['自己組織化']},{key:'comparison',node_type:'practice',label:'構造比較',aliases:['構造比較']}]};
for(const n of full?[1000,10000,50000]:[1000,10000]){
  const start=performance.now(),evidence=Array.from({length:n},(_,i)=>normalize({external_id:'synthetic:'+i,title:'Synthetic evidence',item_type:'document',created_at:at,text:'自己組織化と構造比較の合成文章 '+i,authorship:{kind:'self_authored',author_ref:'synthetic-person',ai_contribution:'none'},origin:'human'},source,asOf));
  const normalizeMs=performance.now()-start,raw=[];
  let digest,nodeCount;
  for(let i=0;i<(full?5:2);i++){
    const t=performance.now(),g=generateGraph({evidence,sources:[source],rules,asOf});raw.push(performance.now()-t);
    const h=sha(JSON.stringify(g));if(digest)assert.equal(h,digest);digest=h;nodeCount=g.nodes.length;
  }
  pie.push({n,normalizeMs,graphMs:stats(raw),rawMs:raw,nodeCount,digest});
}
const value={schemaVersion:1,mode:full?'full':'quick',environment:environment(),method:{sync:'mock API; wallMs excludes actual network and throttling, delayMs counts requested waits',gardener:'deterministic sparse synthetic vocabulary',pie:'synthetic normalization and interest graph only; no private data or output graph persisted'},sync,gardener,pie};
report(path,value);
console.log('KNOWLEDGE_BASELINE '+JSON.stringify({sync,gardener,pie}));
