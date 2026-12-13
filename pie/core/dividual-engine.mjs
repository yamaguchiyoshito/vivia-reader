// Context-bound expression hypotheses. No account-name or topic-only clustering.
// Deterministic lexical baseline plus anchored semantic observations; not a personality assessment.
import {validateContract} from './validate.mjs';
import {MemoryEvidenceStore,registry} from './evidence.mjs';
import {hash,canonical,segments,supportClass,supportUnits,observedDate,anchor,verifyAnchor} from './graph-evidence.mjs';
export const VERSION='pie-dividual-v1';
const sorted=xs=>[...new Set(xs)].sort();
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const keyPattern=/^[a-z][a-z0-9_-]{0,79}$/;
const dimensions=new Set(['activity','relationship','environment','audience']);
const norm=x=>x.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const same=(a,b)=>canonical(a)===canonical(b);
const stableId=(prefix,x)=>prefix+hash(canonical(x));
const anchorKey=a=>canonical([a.evidence_id,a.segment_id,a.start,a.end]);
const uniqueAnchors=xs=>[...new Map(xs.map(a=>[anchorKey(a),a])).values()].sort((a,b)=>anchorKey(a).localeCompare(anchorKey(b)));
const refs=xs=>sorted(xs.map(a=>a.evidence_id));
function assertContract(name,x){if(!validateContract(name,x))throw Error('Invalid '+name)}
function rulesOf(rules){
 if(!plain(rules)||rules.schema_version!==1||!Array.isArray(rules.contexts)||!Array.isArray(rules.expressions)||rules.contexts.length>100||rules.expressions.length>100||Object.keys(rules).some(k=>!['schema_version','contexts','expressions'].includes(k)))throw Error('Invalid dividual rules');
 const compile=(rows,type)=>{
  const ids=new Set(),aliases=new Set();
  return rows.map(r=>{
   const keys=type==='context'?['key','label','dimension','aliases']:['key','label','aliases'];
   if(!plain(r)||Object.keys(r).some(k=>!keys.includes(k))||!keyPattern.test(r.key??'')||!str(r.label,120)||!Array.isArray(r.aliases)||!r.aliases.length||r.aliases.length>30||r.aliases.some(a=>!str(a,120)||a.trim().length<2)||type==='context'&&!dimensions.has(r.dimension))throw Error('Invalid context or expression rule');
   const id=type+':'+r.key;if(ids.has(id))throw Error('Duplicate rule ID');ids.add(id);
   for(const a of r.aliases){const k=norm(a);if(aliases.has(k))throw Error('Ambiguous rule alias');aliases.add(k)}
   return {id,label:r.label,dimension:r.dimension??null,aliases:r.aliases.map(a=>a.trim())};
  }).sort((a,b)=>a.id.localeCompare(b.id));
 };
 return {contexts:compile(rules.contexts,'context'),expressions:compile(rules.expressions,'expression')};
}
function literal(text,alias){
 const re=new RegExp(alias.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'),'giu'),ascii=/^[A-Za-z0-9_-]+$/.test(alias),out=[];
 for(const m of text.matchAll(re)){
  const a=m.index,b=a+m[0].length;
  if(ascii&&(/[A-Za-z0-9_]/.test(text[a-1]??'')||/[A-Za-z0-9_]/.test(text[b]??'')))continue;
  out.push([a,b]);if(out.length>=20)break;
 }
 return out;
}
// A quote or fenced example is not a context observation. This lexical guard is
// deliberately conservative and does not claim to detect all quotations.
function excludedSpan(text,start,end){
 let fenced=false,offset=0;
 for(const line of text.split('\n')){
  const after=offset+line.length;
  const fence=/^\s*(?:\x60{3,}|~{3,})/.test(line);
  if(start<=after&&end>offset&&(fenced||fence||/^\s*>/.test(line)))return true;
  if(fence)fenced=!fenced;
  if(offset>=end)break;
  offset=after+1;
 }
 return false;
}
const near=(a,b)=>a.evidence_id===b.evidence_id&&a.segment_id===b.segment_id&&Math.max(0,a.start-b.end,b.start-a.end)<=240;
const direct=(e,sourceMap)=>supportClass(e)==='direct'&&(!e.authorship.author_ref||e.authorship.author_ref===sourceMap.get(e.source_id).person_id);
function unitDates(ids,byId,units,asOf){
 const map=new Map();
 for(const id of ids){
  const e=byId.get(id),d=observedDate(e);
  if(!d||!Number.isFinite(Date.parse(d))||Date.parse(d)>Date.parse(asOf))continue;
  const date=new Date(d).toISOString().slice(0,10),u=units.get(id);
  if(!map.has(u)||date<map.get(u))map.set(u,date);
 }
 return {dated_units:map.size,dates:sorted(map.values())};
}
function linkDetails(ids,byId,units,sourceMap,asOf){
 return {support_units:sorted(ids.map(id=>units.get(id))),source_families:sorted(ids.map(id=>sourceMap.get(byId.get(id).source_id).provider)),...unitDates(ids,byId,units,asOf)};
}
export function generateDividualGraph({evidence,sources,graph,rules,proposals=null,asOf}){
 if(!Array.isArray(evidence)||!Array.isArray(sources)||!str(asOf,40)||!Number.isFinite(Date.parse(asOf)))throw Error('Invalid dividual input');
 asOf=new Date(asOf).toISOString();
 for(const s of sources)assertContract('source',s);
 const sourceMap=registry(sources),people=sorted(sources.filter(s=>s.enabled).map(s=>s.person_id));
 if(people.length!==1)throw Error('Exactly one enabled person required');
 const checked=new MemoryEvidenceStore(e=>validateContract('evidence',e));for(const e of evidence)checked.put(e);
 const all=checked.all().filter(e=>sourceMap.get(e.source_id)?.enabled).sort((a,b)=>a.evidence_id.localeCompare(b.evidence_id));
 const corpusHash=hash(canonical(all.map(e=>e.evidence_id)));
 if(graph?.privacy!=='private'||graph.schema_version!==1||graph.engine_version!=='pie-graph-v1'||graph.person_ref!==people[0]||graph.corpus_hash!==corpusHash||!Array.isArray(graph.nodes)||!plain(graph.observations)||!Number.isFinite(Date.parse(graph.generated_at))||Date.parse(graph.generated_at)>Date.parse(asOf))throw Error('Interest graph missing, stale or incompatible; rebuild first');
 const eligible=all.filter(e=>supportClass(e)!=='excluded'),byId=new Map(eligible.map(e=>[e.evidence_id,e])),bySeg=new Map(eligible.map(e=>[e.evidence_id,segments(e)]));
 const units=supportUnits(eligible,bySeg),compiled=rulesOf(rules);
 const contexts=new Map(),features=new Map(),nodeAnchors=new Map(),nodesById=new Map();
 // All referenced spans, including graph-derived practices, must exist in the current corpus.
 const checkAnchor=(a,{nonMetadata=true}={})=>{
  const {segment:s}=verifyAnchor(a,byId,bySeg);
  if(nonMetadata&&(s.kind==='metadata'||excludedSpan(s.text,a.start,a.end)))throw Error('Context anchor must be non-metadata expression');
  return a;
 };
 for(const n of graph.nodes){
  assertContract('node',n);
  if(nodesById.has(n.node_id))throw Error('Duplicate parent graph node');
  const o=graph.observations[n.node_id];
  if(!plain(o)||!Array.isArray(o.anchors)||!o.anchors.length)throw Error('Missing parent graph provenance');
  for(const a of o.anchors)checkAnchor(a,{nonMetadata:false});
  if(!same(refs(o.anchors),sorted(n.evidence_refs)))throw Error('Parent graph provenance mismatch');
  nodesById.set(n.node_id,n);
  const aa=uniqueAnchors(o.anchors.filter(a=>{const s=bySeg.get(a.evidence_id).find(s=>s.id===a.segment_id);return s.kind!=='metadata'&&!excludedSpan(s.text,a.start,a.end)}));
  nodeAnchors.set(n.node_id,aa);
  if(n.node_type==='practice'&&aa.length)features.set(n.node_id,{id:n.node_id,label:n.label,type:'practice',anchors:aa,methods:new Set(['parent_graph'])});
 }
 const add=(map,id,label,type,dimension,aa,method)=>{
  if(!aa.length)return;
  let v=map.get(id);
  if(v&&(norm(v.label)!==norm(label)||v.type!==type||(v.dimension??null)!==dimension))throw Error('Conflicting context or expression label');
  if(!v){v={id,label,type,dimension,anchors:[],methods:new Set()};map.set(id,v)}
  v.anchors.push(...aa);v.methods.add(method);
 };
 for(const e of eligible)for(const s of bySeg.get(e.evidence_id)){
  if(s.kind==='metadata')continue;
  const scan=r=>literal(s.text,r).filter(([a,b])=>!excludedSpan(s.text,a,b)).map(([a,b])=>anchor(e,s,a,b));
  for(const r of compiled.contexts)add(contexts,r.id,r.label,'context',r.dimension,uniqueAnchors(r.aliases.flatMap(scan)),'literal_rule');
  for(const r of compiled.expressions)add(features,r.id,r.label,'expression',null,uniqueAnchors(r.aliases.flatMap(scan)),'literal_rule');
 }
 // A private analyst may propose additional grounded observations; no model invocation here.
 if(proposals!==null){
  if(!plain(proposals)||proposals.schema_version!==1||!str(proposals.producer,120)||!Array.isArray(proposals.contexts)||!Array.isArray(proposals.expressions)||proposals.contexts.length>200||proposals.expressions.length>200||Object.keys(proposals).some(k=>!['schema_version','producer','contexts','expressions'].includes(k)))throw Error('Invalid context proposals');
  for(const [type,rows,map] of [['context',proposals.contexts,contexts],['expression',proposals.expressions,features]]){
   for(const r of rows){
    if(!plain(r)||!keyPattern.test(r.key??'')||!str(r.label,120)||!str(r.explanation,1000)||!Array.isArray(r.anchors)||!r.anchors.length||r.anchors.length>100||type==='context'&&!dimensions.has(r.dimension))throw Error('Invalid observation proposal');
    for(const a of r.anchors)checkAnchor(a);
    add(map,type+':'+r.key,r.label,type,type==='context'?r.dimension:null,uniqueAnchors(r.anchors),'semantic_proposal:'+proposals.producer);
    map.get(type+':'+r.key).explanations??=[];
    map.get(type+':'+r.key).explanations.push(r.explanation);
   }
  }
 }
 const contextNodes=[],contextObservations={},expressionObservations={};
 for(const c of [...contexts.values()].sort((a,b)=>a.id.localeCompare(b.id))){
  c.anchors=uniqueAnchors(c.anchors);
  const ids=refs(c.anchors),d=linkDetails(ids,byId,units,sourceMap,asOf);
  const node={context_id:c.id,label:c.label,evidence_refs:ids,confidence:d.support_units.length>=3?0.45:d.support_units.length>=2?0.35:0.25};
  assertContract('context',node);contextNodes.push(node);
  contextObservations[c.id]={dimension:c.dimension,anchors:c.anchors,methods:sorted(c.methods),explanations:sorted(c.explanations??[]),...d,review_status:'hypothesis'};
 }
 for(const f of features.values()){
  f.anchors=uniqueAnchors(f.anchors);
  if(f.type==='expression')expressionObservations[f.id]={label:f.label,anchors:f.anchors,methods:sorted(f.methods),explanations:sorted(f.explanations??[])};
 }
 // Index by segment so same-document mentions at unrelated positions do not become a pair.
 const segmentKey=a=>canonical([a.evidence_id,a.segment_id]);
 const featureIndex=new Map();
 for(const f of features.values())for(const a of f.anchors){
  if(!direct(byId.get(a.evidence_id),sourceMap))continue;
  const k=segmentKey(a);if(!featureIndex.has(k))featureIndex.set(k,[]);
  featureIndex.get(k).push({f,a});
 }
 const pairs=new Map();
 for(const c of contexts.values())for(const a of c.anchors){
  if(!direct(byId.get(a.evidence_id),sourceMap))continue;
  for(const {f,a:b} of featureIndex.get(segmentKey(a))??[]){
   if(!near(a,b)||a.start<b.end&&b.start<a.end)continue; // distinct non-overlapping cues
   const k=canonical([c.id,f.id]);let p=pairs.get(k);
   if(!p){p={c,f,anchors:[],matches:[]};pairs.set(k,p)}
   p.anchors.push(a,b);p.matches.push({context_anchor:a,feature_anchor:b});
  }
 }
 const dividuals=[],observations={},membership=new Map(),review=[];
 const annotate=(p)=>{
  const aa=uniqueAnchors(p.anchors),ids=refs(aa),stats=linkDetails(ids,byId,units,sourceMap,asOf);
  return {aa,ids,stats};
 };
 for(const p of [...pairs.values()].sort((a,b)=>canonical([a.c.id,a.f.id]).localeCompare(canonical([b.c.id,b.f.id])))){
  const {aa,ids,stats}=annotate(p);
  // Recurrence gate: 3 distinct conservative units, 2 dates represented by different units.
  if(stats.support_units.length<3||stats.dated_units<2||stats.dates.length<2){
   review.push({kind:'insufficient_recurrence',context_ref:p.c.id,feature_ref:p.f.id,evidence_refs:ids,...stats});
   continue;
  }
  if(dividuals.length>=500)throw Error('Candidate limit exceeded; narrow rules');
  const id=stableId('div_',[people[0],p.c.id,p.f.id]);
  const node={dividual_id:id,label:p.c.label+' × '+p.f.label,context_refs:[p.c.id],evidence_refs:ids,review_status:'hypothesis',confidence:stats.source_families.length>=2?0.55:0.45};
  assertContract('dividual',node);dividuals.push(node);
  // Topic/question evidence is descriptive only and cannot create a dividual.
  const related=[];
  for(const n of nodesById.values()){
   if(n.node_type==='practice'&&n.node_id===p.f.id)continue;
   const supporting=uniqueAnchors((nodeAnchors.get(n.node_id)??[]).filter(x=>p.matches.some(m=>near(x,m.context_anchor)&&near(x,m.feature_anchor))));
   if(supporting.length)related.push({node_ref:n.node_id,node_type:n.node_type,evidence_refs:refs(supporting),anchors:supporting});
  }
  observations[id]={context_ref:p.c.id,feature_ref:p.f.id,feature_type:p.f.type,feature_label:p.f.label,anchors:aa,related_nodes:related.sort((a,b)=>a.node_ref.localeCompare(b.node_ref)),...stats,review_status:'hypothesis'};
  for(const e of ids){if(!membership.has(e))membership.set(e,[]);membership.get(e).push(id)}
 }
 dividuals.sort((a,b)=>a.dividual_id.localeCompare(b.dividual_id));
 // Suggestions only. Do not merge, split, confirm or impose exclusivity.
 const relations=[];
 for(let i=0;i<dividuals.length;i++)for(let j=i+1;j<dividuals.length;j++){
  const a=dividuals[i],b=dividuals[j],x=observations[a.dividual_id],y=observations[b.dividual_id],shared=x.support_units.filter(u=>y.support_units.includes(u));
  const overlap=shared.length/(new Set([...x.support_units,...y.support_units]).size);
  const both=sorted([...a.evidence_refs,...b.evidence_refs]);
  const relation=(kind)=>relations.push({relation_id:stableId('drel_',[kind,a.dividual_id,b.dividual_id]),kind,dividual_refs:[a.dividual_id,b.dividual_id],evidence_refs:both,shared_units:shared,review_status:'hypothesis'});
  if(shared.length)relation('overlap_candidate');
  if(x.context_ref!==y.context_ref&&x.feature_ref===y.feature_ref)relation('cross_context_reuse_candidate');
  if(x.context_ref===y.context_ref&&shared.length>=2&&overlap>=0.5)relation('merge_review');
  if(x.context_ref===y.context_ref&&!shared.length)relation('separation_review');
 }
 return {schema_version:1,engine_version:VERSION,privacy:'private',scope:'context_bound_expression_hypotheses_not_personality_assessment',person_ref:people[0],generated_at:asOf,corpus_hash:corpusHash,parent_graph_hash:hash(canonical(graph)),rules_hash:hash(canonical(rules)),proposals_hash:proposals===null?null:hash(canonical(proposals)),coverage:{records:all.length,eligible_records:eligible.length,direct_records:eligible.filter(e=>direct(e,sourceMap)).length,assigned_records:membership.size,unassigned_records:all.length-membership.size,observed_sources:sorted(all.map(e=>e.source_id)).length},contexts:contextNodes,dividuals,context_observations:contextObservations,expression_observations:expressionObservations,dividual_observations:observations,memberships:[...membership.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([evidence_ref,dividual_refs])=>({evidence_ref,dividual_refs:sorted(dividual_refs)})),unassigned_evidence_refs:all.filter(e=>!membership.has(e.evidence_id)).map(e=>e.evidence_id),relations,review_queue:review};
}
