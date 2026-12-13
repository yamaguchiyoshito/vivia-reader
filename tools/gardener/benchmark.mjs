// Paired exact-equivalence comparison: no private corpus, no network, no persisted analysis.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {analyze} from '../../scripts/knowledge-gardener.mjs';
import {analyze as reference} from '../../tests/fixtures/gardener-brute-force.mjs';
import {environment,report,sha,stats} from '../benchmark/shared.mjs';
const now=1800000000,day=86400,id=i=>i.toString(16).padStart(24,'0'),title=i=>'Synthetic article '+i;
function fixture(n,dense=false){
 const pages=Object.fromEntries(Array.from({length:n},(_,i)=>{
  const p={id:id(i+1),title:title(i),links:i&&i%5===0?[title(i-1)]:[],tags:[],
   terms:dense?['shared-one','shared-two','topic'+i%97]:['topic'+i%97,'sub'+i%97,'cross'+i%53],
   updated:now-day*(1+i%90),sourceHash:id(i+1)};
  return [p.id,p];
 }));
 return {asOf:now,pages};
}
reference(fixture(100));analyze(fixture(100));
const publicState=JSON.parse(readFileSync('editorial/seed-state.json','utf8'));
const scenarios=[['public',publicState],...([500,1000,5000,10000].map(n=>['sparse-'+n,fixture(n)])),['dense-500',fixture(500,true)]];
const rows=[];
for(const [scenario,state] of scenarios){
 const before=[],after=[],diagnostics={};
 let digest;
 for(let round=0;round<3;round++){
  let a,b;
  const baseline=()=>{const t=performance.now();a=reference(state);before.push(performance.now()-t)};
  const candidate=()=>{const t=performance.now();b=analyze(state,null,{diagnostics});after.push(performance.now()-t)};
  if(round%2===0){baseline();candidate()}else{candidate();baseline()}
  const expected=sha(JSON.stringify(a)),actual=sha(JSON.stringify(b));
  assert.equal(actual,expected,scenario+' exact output equivalence');if(digest)assert.equal(actual,digest);digest=actual;
 }
 const a=stats(before),b=stats(after),n=Object.keys(state.pages).length;
 const row={scenario,n,sourceDigest:sha(JSON.stringify(state)),outputDigest:digest,baseline:a,candidate:b,rawMs:{before,after},diagnostics:{...diagnostics},speedup:a.p50/b.p50,savedPercent:100*(1-b.p50/a.p50)};
 rows.push(row);console.log('GARDENER_COMPARISON '+JSON.stringify({scenario,n,beforeMs:a.p50,afterMs:b.p50,totalPairs:diagnostics.totalPairs,candidatePairs:diagnostics.candidatePairs,postingVisits:diagnostics.postingVisits,speedup:row.speedup,savedPercent:row.savedPercent,exact:true}));
}
report(process.argv[2]??'benchmark-results/gardener-comparison.json',{schemaVersion:1,referenceCommit:'3f249e29e27097024a2f654b5cbe7168dff046a7',environment:environment(),method:'same-process alternating runs, 3 repetitions, median; exact JSON digest equality; diagnostics count index work, not all CPU operations',rows});
