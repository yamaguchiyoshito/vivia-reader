// Deterministic knowledge maintenance over the public seed snapshot.
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const day=86400;
const key=s=>s.normalize('NFKC').replace(/_/g,' ').trim().toLowerCase();
const sorted=x=>[...x].sort();
const round=x=>Math.round(x*1000)/1000;
const pair=(a,b)=>JSON.stringify(sorted([a,b]));
// Count only pairs that share at least two distinct normalized features.
// Per-row counters bound auxiliary storage to O(N + total postings), not O(N^2).
// Posting lists and yielded candidates use the original sorted article order.
export function* indexedPairs(ids,features,diagnostics={}){
 const postings=new Map();
 for(let i=0;i<ids.length;i++){
  const terms=features.get(ids[i]);
  if(terms.size<2)continue;
  for(const term of terms){
   if(!postings.has(term))postings.set(term,[]);
   postings.get(term).push(i);
  }
 }
 const n=ids.length,counts=new Uint8Array(n);
 diagnostics.totalPairs=n*(n-1)/2;diagnostics.postingEntries=0;diagnostics.postingVisits=0;diagnostics.candidatePairs=0;
 for(const list of postings.values())diagnostics.postingEntries+=list.length;
 function upperBound(list,index){
  let lo=0,hi=list.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(list[mid]<=index)lo=mid+1;else hi=mid}
  return lo;
 }
 for(let i=0;i<n;i++){
  const terms=features.get(ids[i]);
  if(terms.size<2)continue;
  const touched=[],qualified=[];
  for(const term of terms){
   const list=postings.get(term);
   if(list.length<2)continue;
   for(let k=upperBound(list,i);k<list.length;k++){
    const j=list[k];diagnostics.postingVisits++;
    if(counts[j]===0){counts[j]=1;touched.push(j)}
    else if(counts[j]===1){counts[j]=2;qualified.push(j)}
   }
  }
  qualified.sort((a,b)=>a-b);
  for(const j of qualified){diagnostics.candidatePairs++;yield [ids[i],ids[j]]}
  for(const j of touched)counts[j]=0;
 }
}

export function analyze(state,previous=null,{diagnostics={}}={}){
 if(!Number.isFinite(state?.asOf)||!state.pages||!Object.keys(state.pages).length)throw Error('Invalid/empty seed snapshot');
 const pages=Object.values(state.pages).sort((a,b)=>a.id.localeCompare(b.id));
 const ids=pages.map(p=>p.id), byId=new Map(), titles=new Map(), graph=new Map(), edges=new Set(), unresolved=[];
 for(const p of pages){
  if(!p.id||typeof p.title!=='string'||!Array.isArray(p.links)||!Array.isArray(p.terms)||!Array.isArray(p.tags)||typeof p.sourceHash!=='string'||!Number.isFinite(p.updated)||byId.has(p.id)||state.pages[p.id]!==p)throw Error('Invalid page record');
  byId.set(p.id,p);graph.set(p.id,new Set());
  const k=key(p.title);titles.set(k,titles.has(k)?null:p.id);
 }
 for(const p of pages)for(const title of new Set(p.links)){
  const t=titles.get(key(title));
  if(!t){unresolved.push({source:p.id,title});continue}
  if(t===p.id)continue;
  edges.add(JSON.stringify([p.id,t]));graph.get(p.id).add(t);graph.get(t).add(p.id);
 }
 const components=[],seen=new Set();
 for(const id of ids)if(!seen.has(id)){
  const q=[id];seen.add(id);
  for(let i=0;i<q.length;i++)for(const n of graph.get(q[i]))if(!seen.has(n)){seen.add(n);q.push(n)}
  components.push(sorted(q));
 }
 components.sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0]));
 const snapshot={schemaVersion:1,sourceAsOf:state.asOf,pages:Object.fromEntries(pages.map(p=>[p.id,{title:p.title,updated:p.updated,hash:p.sourceHash}])),edges:sorted(edges)};
 const before=previous?.pages??{},oldEdges=new Set(previous?.edges??[]);
 const added=ids.filter(id=>!before[id]),removed=Object.keys(before).filter(id=>!byId.has(id)).sort();
 const changed=ids.filter(id=>before[id]&&(before[id].hash!==byId.get(id).sourceHash||before[id].title!==byId.get(id).title||before[id].updated!==byId.get(id).updated));
 if(previous&&(previous.schemaVersion!==1||previous.sourceAsOf>state.asOf))throw Error('Invalid or newer previous snapshot');
 const delta={baseline:!previous,previousAsOf:previous?.sourceAsOf??null,added:previous?added:[],removed:previous?removed:[],changed:previous?changed:[],edgesAdded:previous?sorted([...edges].filter(e=>!oldEdges.has(e))).map(e=>JSON.parse(e)):[],edgesRemoved:previous?sorted([...oldEdges].filter(e=>!edges.has(e))).map(e=>JSON.parse(e)):[]};
 const features=new Map(),df=new Map();
 for(const p of pages){
  const f=new Set([...p.terms,...p.tags].map(key).filter(Boolean));features.set(p.id,f);
  for(const t of f)df.set(t,(df.get(t)??0)+1);
 }
 const weight=t=>Math.log((pages.length+1)/(df.get(t)+1))+1;
 const norms=new Map(ids.map(id=>[id,Math.sqrt([...features.get(id)].reduce((s,t)=>s+weight(t)**2,0))]));
 const componentOf=new Map(components.flatMap((c,i)=>c.map(id=>[id,i])));
 const candidates=[];
 for(const [a,b] of indexedPairs(ids,features,diagnostics)){
  if(graph.get(a).has(b)||!norms.get(a)||!norms.get(b))continue;
  const shared=[...features.get(a)].filter(t=>features.get(b).has(t)).sort((a,b)=>weight(b)-weight(a)||a.localeCompare(b));
  if(shared.length<2)continue;
  const similarity=shared.reduce((s,t)=>s+weight(t)**2,0)/(norms.get(a)*norms.get(b));
  if(similarity<0.18)continue;
  const disconnected=componentOf.get(a)!==componentOf.get(b),twoHop=[...graph.get(a)].some(n=>graph.get(b).has(n));
  const distance=disconnected?1:twoHop?0.35:0.7;
  const ageA=Math.max(0,(state.asOf-byId.get(a).updated)/day),ageB=Math.max(0,(state.asOf-byId.get(b).updated)/day);
  const recent=Math.min(ageA,ageB)<=7, dormant=Math.max(ageA,ageB)>=30;
  const type=recent&&dormant?'rediscovery':'connection';
  const score=0.65*similarity+0.25*distance+0.1*Number(recent);
  candidates.push({id:pair(a,b),type,articles:[a,b].map(id=>({id,title:byId.get(id).title,updated:byId.get(id).updated})),sharedTerms:shared.slice(0,8),lexicalSimilarity:round(similarity),structuralBand:disconnected?'disconnected':twoHop?'two-hop':'three-or-more',score:round(score)});
 }
 candidates.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
 const bridges=candidates.filter(c=>c.structuralBand==='disconnected').slice(0,30);
 const result={schemaVersion:1,sourceAsOf:state.asOf,source:'editorial/seed-state.json',scope:'eligible public source pages; lexical proxy, not semantic proof',metrics:{articles:pages.length,directedEdges:edges.size,isolated:ids.filter(id=>graph.get(id).size===0).length,components:components.length,largestComponent:components[0]?.length??0,unresolvedReferences:unresolved.length},delta,candidates:{connection:candidates.filter(c=>c.type==='connection').slice(0,40),rediscovery:candidates.filter(c=>c.type==='rediscovery').slice(0,40),bridge:bridges},unresolvedReferences:unresolved.slice(0,100)};
 return {snapshot,result};
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const readOptional=path=>{try{return readFileSync(path)}catch(e){if(e.code==='ENOENT')return null;throw e}};
const parse=bytes=>bytes===null?null:JSON.parse(bytes);
const receiptFile='analysis-receipt.json';
const runtimeIdentity=()=>({node:process.version,icu:process.versions.icu,locale:Intl.DateTimeFormat().resolvedOptions().locale,implementation:digest(readFileSync(new URL(import.meta.url)))});
const encode=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const validPrior=(snapshot,latest)=>snapshot?.schemaVersion===1&&latest?.schemaVersion===1&&
 Number.isFinite(snapshot.sourceAsOf)&&snapshot.sourceAsOf===latest.sourceAsOf&&
 snapshot.pages&&Array.isArray(snapshot.edges)&&latest.delta&&
 ['added','removed','changed','edgesAdded','edgesRemoved'].every(k=>Array.isArray(latest.delta[k]));
function atomic(path,bytes){writeFileSync(path+'.tmp',bytes);renameSync(path+'.tmp',path)}

export function runGardener(input,output,{compute=analyze,identity=runtimeIdentity()}={}){
 const started=performance.now(),source=readFileSync(input),sourceHash=digest(source),state=JSON.parse(source);
 const key=digest(JSON.stringify({version:1,sourceHash,identity}));
 const priorSnapshot=readOptional(output+'/snapshot.json'),priorLatest=readOptional(output+'/latest.json');
 const previous=parse(priorSnapshot),latest=parse(priorLatest);
 let receipt=null;try{receipt=parse(readOptional(output+'/'+receiptFile))}catch(e){if(!(e instanceof SyntaxError))throw e}
 const verified=receipt?.version===1&&priorSnapshot!==null&&priorLatest!==null&&
  receipt.snapshotHash===digest(priorSnapshot)&&receipt.latestHash===digest(priorLatest)&&validPrior(previous,latest);
 if(verified&&receipt.key===key&&receipt.sourceHash===sourceHash&&previous.sourceAsOf===state.asOf){
  return {decision:'reuse',key,sourceAsOf:state.asOf,ms:performance.now()-started};
 }
 if((previous===null)!==(latest===null)||previous&&!validPrior(previous,latest))throw Error('Incomplete prior Gardener state');
 const {snapshot,result}=compute(state,previous);
 if(previous?.sourceAsOf===snapshot.sourceAsOf){
  // A new implementation may recompute ranking on the same observation, but
  // it must not replace the last observed delta with an empty self-diff.
  if(JSON.stringify(previous)!==JSON.stringify(snapshot)||
     (receipt?.sourceHash&&receipt.sourceHash!==sourceHash)||
     (receipt?.version===1&&!verified))throw Error('Conflicting or damaged same-time Gardener state; require a newer source snapshot');
  result.delta=latest.delta;
 }
 const snapshotBytes=encode(snapshot),latestBytes=encode(result);
 const nextReceipt={version:1,key,sourceHash,sourceAsOf:state.asOf,snapshotHash:digest(snapshotBytes),latestHash:digest(latestBytes)};
 mkdirSync(output,{recursive:true});
 atomic(output+'/snapshot.json',snapshotBytes);
 atomic(output+'/latest.json',latestBytes);
 atomic(output+'/'+receiptFile,encode(nextReceipt));
 return {decision:'analyze',key,sourceAsOf:state.asOf,ms:performance.now()-started,metrics:result.metrics};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [input='editorial/seed-state.json',output='gardener']=process.argv.slice(2);
 const result=runGardener(input,output);
 if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'decision='+result.decision+'\n',{flag:'a'});
 console.log('GARDENER_TASK '+JSON.stringify(result));
}
