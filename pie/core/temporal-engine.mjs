// A temporal profile is a reconstruction of evidence, not a record of inner states.
import {validateContract} from './validate.mjs';
import {MemoryEvidenceStore,registry} from './evidence.mjs';
import {hash,canonical,segments,supportClass,supportUnits,observedDate,verifyAnchor} from './graph-evidence.mjs';
import {deriveTimeline} from './temporal-policy.mjs';
export const VERSION='pie-temporal-v1';
const sorted=xs=>[...new Set(xs)].sort();
const day=86400000;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function validDate(x){return typeof x==='string'&&Number.isFinite(Date.parse(x))}
export function coverageForAbsence(sources,coverage,asOf,gapDays=90){
 // Current adapters do not supply complete dated history windows.
 // Completion of one request, RSS feed or selected export is never sufficient.
 const by=new Map((coverage??[]).map(c=>[c.source_id,c]));
 const enabled=sources.filter(s=>s.enabled),now=Date.parse(asOf),start=now-gapDays*day;
 const missing=[];
 for(const s of enabled){
  const c=by.get(s.source_id),w=c?.coverage?.verified_history_window;
  if(c?.status!=='complete'||!validDate(c.last_success_at)||Date.parse(c.last_success_at)>now||!w||w.complete!==true||w.full_relevant_content!==true||!validDate(w.from)||!validDate(w.until)||Date.parse(w.from)>start||Date.parse(w.until)<now)missing.push(s.source_id);
 }
 return {sufficient:enabled.length>0&&missing.length===0,missing:sorted(missing)};
}
export function buildTemporalProfile({evidence,sources,graph,dividual,coverage=[],asOf,gapDays=90,previous=null}){
 if(!Array.isArray(evidence)||!Array.isArray(sources)||!Array.isArray(coverage)||!validDate(asOf)||!Number.isInteger(gapDays)||gapDays<1||gapDays>3650)throw Error('Invalid temporal input');
 asOf=new Date(asOf).toISOString();
 for(const s of sources)if(!validateContract('source',s))throw Error('Invalid source');
 const sm=registry(sources),people=sorted(sources.filter(s=>s.enabled).map(s=>s.person_id));
 if(people.length!==1)throw Error('Exactly one enabled person required');
 const store=new MemoryEvidenceStore(r=>validateContract('evidence',r));
 for(const e of evidence)store.put(e);
 const all=store.all().filter(e=>sm.get(e.source_id)?.enabled).sort((a,b)=>a.evidence_id.localeCompare(b.evidence_id));
 const corpus_hash=hash(canonical(all.map(e=>e.evidence_id)));
 if(!graph||graph.privacy!=='private'||graph.engine_version!=='pie-graph-v1'||graph.corpus_hash!==corpus_hash||graph.person_ref!==people[0]||!validDate(graph.generated_at)||Date.parse(graph.generated_at)>Date.parse(asOf)||!Array.isArray(graph.nodes)||!plain(graph.observations))throw Error('Stale or invalid interest graph');
 if(!dividual||dividual.privacy!=='private'||dividual.engine_version!=='pie-dividual-v1'||dividual.person_ref!==people[0]||dividual.corpus_hash!==corpus_hash||dividual.parent_graph_hash!==hash(canonical(graph))||!validDate(dividual.generated_at)||Date.parse(dividual.generated_at)>Date.parse(asOf)||!Array.isArray(dividual.dividuals)||!plain(dividual.dividual_observations))throw Error('Stale or invalid dividual graph');
 if(previous&&(previous.engine_version!==VERSION||previous.person_ref!==people[0]||!validDate(previous.observed_at)||Date.parse(previous.observed_at)>Date.parse(asOf)||!Array.isArray(previous.entities)||!Array.isArray(previous.relation_refs)))throw Error('Invalid previous temporal profile');
 const eligible=all.filter(e=>supportClass(e)!=='excluded'),byId=new Map(eligible.map(e=>[e.evidence_id,e])),bySeg=new Map(eligible.map(e=>[e.evidence_id,segments(e)])),units=supportUnits(eligible,bySeg);
 const coverageInfo=coverageForAbsence(sources,coverage,asOf,gapDays);
 const entities=[],ids=new Set();
 function add(id,type,label,refs,anchors,review){
  if(typeof id!=='string'||ids.has(id)||!Array.isArray(refs)||!Array.isArray(anchors)||!anchors.length||refs.some(r=>!byId.has(r)))throw Error('Invalid profile entity');
  for(const a of anchors)verifyAnchor(a,byId,bySeg);
  if(canonical(sorted(anchors.map(a=>a.evidence_id)))!==canonical(sorted(refs)))throw Error('Temporal provenance mismatch');
  ids.add(id);
  const direct=refs.filter(r=>{
   const e=byId.get(r);return supportClass(e)==='direct'&&(!e.authorship.author_ref||e.authorship.author_ref===sm.get(e.source_id).person_id);
  });
  const events=direct.map(r=>({unit_ref:units.get(r),evidence_ref:r,source_at:observedDate(byId.get(r))}));
  const timeline=deriveTimeline(events,asOf,{gapDays,coverageSufficient:coverageInfo.sufficient});
  // Missing dates and unverified authorship remain separate from observed activity.
  entities.push({entity_ref:id,entity_type:type,label,review_status:review,evidence_refs:sorted(refs),direct_evidence_refs:sorted(direct),source_families:sorted(refs.map(r=>sm.get(byId.get(r).source_id).provider)),timeline});
 }
 for(const n of graph.nodes){
  if(!validateContract('node',n))throw Error('Invalid graph node');
  add(n.node_id,n.node_type,n.label,n.evidence_refs,graph.observations[n.node_id]?.anchors,'hypothesis');
 }
 for(const d of dividual.dividuals){
  if(!validateContract('dividual',d)||d.review_status!=='hypothesis')throw Error('Invalid dividual hypothesis');
  add(d.dividual_id,'dividual',d.label,d.evidence_refs,dividual.dividual_observations[d.dividual_id]?.anchors,d.review_status);
 }
 entities.sort((a,b)=>a.entity_ref.localeCompare(b.entity_ref));
 const relation_refs=sorted([...(graph.relations??[]).map(r=>r.relation_id),...(dividual.relations??[]).map(r=>r.relation_id)]);
 const old=new Map((previous?.entities??[]).map(e=>[e.entity_ref,e]));
 const changes=[];
 for(const e of entities){
  const p=old.get(e.entity_ref);
  if(!p){changes.push({kind:previous?'candidate_added':'baseline_candidate',entity_ref:e.entity_ref});continue}
  if(p.timeline.state!==e.timeline.state)changes.push({kind:'observed_state_changed',entity_ref:e.entity_ref,from:p.timeline.state,to:e.timeline.state});
  if(p.label!==e.label)changes.push({kind:'label_changed',entity_ref:e.entity_ref,from:p.label,to:e.label});
  const added=e.evidence_refs.filter(id=>!p.evidence_refs.includes(id)),removed=p.evidence_refs.filter(id=>!e.evidence_refs.includes(id));
  if(added.length||removed.length)changes.push({kind:'support_changed',entity_ref:e.entity_ref,added,removed});
 }
 for(const id of old.keys())if(!ids.has(id))changes.push({kind:'candidate_not_emitted',entity_ref:id,meaning:'not_retired'});
 const priorRelations=new Set(previous?.relation_refs??[]);
 if(previous){
  for(const id of relation_refs)if(!priorRelations.has(id))changes.push({kind:'relation_candidate_added',relation_ref:id});
  for(const id of priorRelations)if(!relation_refs.includes(id))changes.push({kind:'relation_candidate_not_emitted',relation_ref:id});
 }
 return {schema_version:1,engine_version:VERSION,privacy:'private',scope:'observed_hypothesis_history_not_actual_mental_states',person_ref:people[0],observed_at:asOf,corpus_hash,parent_graph_hash:hash(canonical(graph)),parent_dividual_hash:hash(canonical(dividual)),policy:{gap_days:gapDays},coverage:{...coverageInfo,sources:coverage},entities,relation_refs,delta:{baseline:!previous,changes}};
}
export function appendTemporalProfile(history,profile){
 if(!profile||profile.schema_version!==1||profile.privacy!=='private'||profile.engine_version!==VERSION||!validDate(profile.observed_at)||!Array.isArray(profile.entities)||!Array.isArray(profile.relation_refs))throw Error('Invalid temporal profile');
 if(history?.schema_version!==1||!Array.isArray(history.snapshots)||history.snapshots.length>10000)throw Error('Invalid temporal history');
 let prior=null;
 const verify=s=>{
  if(!s||s.previous_id!==(prior?.snapshot_id??null)||s.snapshot_id!==hash(canonical([s.previous_id,s.profile]))||s.profile.person_ref!==profile.person_ref||!validDate(s.profile.observed_at)||prior&&Date.parse(s.profile.observed_at)<=Date.parse(prior.profile.observed_at))throw Error('Invalid temporal history chain');
  prior=s;
 };
 for(const s of history.snapshots)verify(s);
 if(prior&&canonical(prior.profile)===canonical(profile))return history;
 if(prior&&Date.parse(profile.observed_at)<=Date.parse(prior.profile.observed_at))throw Error('Temporal history requires increasing observation time');
 const previous_id=prior?.snapshot_id??null,snapshot_id=hash(canonical([previous_id,profile]));
 if(history.snapshots.length===10000)throw Error('History capacity reached; do not silently delete');
 return {schema_version:1,snapshots:[...history.snapshots,{snapshot_id,previous_id,profile}]};
}
