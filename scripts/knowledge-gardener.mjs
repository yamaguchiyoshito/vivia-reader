// Deterministic knowledge maintenance over the public seed snapshot.
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const day=86400;
const key=s=>s.normalize('NFKC').replace(/_/g,' ').trim().toLowerCase();
const sorted=x=>[...x].sort();
const round=x=>Math.round(x*1000)/1000;
const pair=(a,b)=>JSON.stringify(sorted([a,b]));
export function analyze(state,previous=null){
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
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
  let a=ids[i],b=ids[j];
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
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [input='editorial/seed-state.json',output='gardener']=process.argv.slice(2);
 const read=p=>JSON.parse(readFileSync(p,'utf8'));
 let previous=null;try{previous=read(output+'/snapshot.json')}catch(e){if(e.code!=='ENOENT')throw e}
 const {snapshot,result}=analyze(read(input),previous);
 if(previous?.sourceAsOf===snapshot.sourceAsOf){console.log('No new source snapshot; preserving last diff');process.exit(0)}
 mkdirSync(output,{recursive:true});
 for(const [name,data] of [['snapshot.json',snapshot],['latest.json',result]]){const p=output+'/'+name;writeFileSync(p+'.tmp',JSON.stringify(data,null,2)+'\n');renameSync(p+'.tmp',p)}
 console.log(JSON.stringify(result.metrics));
}
