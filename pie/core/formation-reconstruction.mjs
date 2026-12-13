// M8.3: reconstruct prefix paths, compare independent backward search hypotheses.
import {canonical,hash,segments,verifyAnchor,supportClass} from './graph-evidence.mjs';
import {formationCorpusHash,formationSourceTime,validateFormationSignalSnapshot,AXES} from './formation-signals.mjs';
import {excludedFormationSpan} from './formation-ledger.mjs';
import {registry,MemoryEvidenceStore} from './evidence.mjs';
import {validateContract} from './validate.mjs';
import {formationPolicy,reconstructPrefix} from './formation-prefix.mjs';

export const RECONSTRUCTION_VERSION='pie-formation-reconstruction-v1';
const digest=x=>hash(canonical(x));
const eq=(a,b)=>canonical(a)===canonical(b);
const sorted=xs=>[...new Set(xs)].sort();
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const str=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const strict=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const key=s=>s.axis+':'+s.key;
const order=(a,b)=>canonical(a).localeCompare(canonical(b),'en');
const eligible=(e,sm,personRef,asOf)=>sm.get(e.source_id)?.enabled&&sm.get(e.source_id).person_id===personRef&&supportClass(e)==='direct'&&(!e.authorship.author_ref||e.authorship.author_ref===personRef)&&Date.parse(e.time.observed_at)<=Date.parse(asOf);

function verifySignal(s,entry,personRef,records,bySegments,method){
 if(!strict(s,['signal_id','axis','key','label','anchor','method','explanation','producer','review_status'])||!AXES.includes(s.axis)||!/^[a-z][a-z0-9_-]{0,79}$/.test(s.key)||!str(s.label,240)||s.method!==method||s.review_status!=='hypothesis'||s.anchor?.evidence_id!==entry.evidence_ref)throw Error('Invalid reconstruction signal');
 const {signal_id,...body}=s;
 if(signal_id!=='fs_'+digest([personRef,body]))throw Error('Invalid reconstruction signal ID');
 const {segment}=verifyAnchor(s.anchor,records,bySegments);
 if(segment.kind==='metadata'||excludedFormationSpan(segment,s.anchor))throw Error('Ineligible reconstruction anchor');
}
export function prepareFormationReconstruction({snapshot,evidence,sources}){
 validateFormationSignalSnapshot(snapshot);
 if(!Array.isArray(evidence)||!Array.isArray(sources)||!sources.every(s=>validateContract('source',s)))throw Error('Invalid reconstruction inputs');
 const sm=registry(sources),people=sorted(sources.filter(s=>s.enabled).map(s=>s.person_id));
 if(people.length!==1||people[0]!==snapshot.person_ref||snapshot.source_registry_hash!==digest([...sm.values()].sort(order)))throw Error('Formation source registry changed; rebuild signals');
 const store=new MemoryEvidenceStore(r=>validateContract('evidence',r));for(const e of evidence)store.put(e);
 const all=store.all();
 if(snapshot.corpus_hash!==formationCorpusHash(all))throw Error('Stale formation signal snapshot');
 const direct=all.filter(e=>eligible(e,sm,snapshot.person_ref,snapshot.as_of)),records=new Map(direct.map(e=>[e.evidence_id,e])),bySegments=new Map(direct.map(e=>[e.evidence_id,segments(e)]));
 if(snapshot.entries.length!==direct.length)throw Error('Incomplete formation signal snapshot');
 const catalog=new Map();
 const rows=snapshot.entries.map(entry=>{
  const record=records.get(entry.evidence_ref);
  if(!record||!eq(entry.source_time,formationSourceTime(record)))throw Error('Invalid formation source time');
  for(const [method,signals] of [['lexical_rule',entry.lexical],['semantic_proposal',entry.semantic]])for(const s of signals){
   verifySignal(s,entry,snapshot.person_ref,records,bySegments,method);
   if(catalog.has(s.signal_id))throw Error('Duplicate reconstruction signal ID');
   catalog.set(s.signal_id,s);
  }
  return {entry,record,at:entry.source_time.version_bound_at===null?null:Date.parse(entry.source_time.version_bound_at),observed:Date.parse(record.time.observed_at)};
 });
 return {personRef:snapshot.person_ref,rows,bySegments,catalog,all,sm};
}
export function chooseCutoffs(prepared,asOf,cutoffs){
 if(cutoffs!==null){
  if(!Array.isArray(cutoffs)||!cutoffs.length||cutoffs.length>120||cutoffs.some(x=>!iso(x)||x>asOf)||new Set(cutoffs).size!==cutoffs.length)throw Error('Invalid reconstruction cutoffs');
  return [...cutoffs].sort();
 }
 const dates=prepared.rows.filter(x=>x.at!==null&&x.at<=Date.parse(asOf)).map(x=>x.at);
 if(!dates.length)return [asOf];
 const oldest=dates.reduce((a,b)=>Math.min(a,b)),start=new Date(oldest),end=new Date(asOf);
 const months=(end.getUTCFullYear()-start.getUTCFullYear())*12+end.getUTCMonth()-start.getUTCMonth();
 // Adaptive regular source-time grid, capped without dropping early history.
 const step=Math.max(1,Math.ceil((months+1)/119)),out=[];
 for(let i=step;i<=months+step;i+=step){
  const d=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1)-1).toISOString();
  if(d<asOf)out.push(d);else break;
 }
 return [...out,asOf];
}
function currentTargets(dividual,prepared,asOf){
 if(dividual===null)return [];
 const corpus=digest(prepared.all.filter(e=>prepared.sm.get(e.source_id)?.enabled).map(e=>e.evidence_id).sort());
 if(dividual?.privacy!=='private'||dividual.engine_version!=='pie-dividual-v1'||dividual.person_ref!==prepared.personRef||dividual.corpus_hash!==corpus||!iso(dividual.generated_at)||dividual.generated_at>asOf||!Array.isArray(dividual.dividuals))throw Error('Stale or invalid current dividual graph');
 const ids=new Set();
 for(const d of dividual.dividuals){
  if(!validateContract('dividual',d)||d.review_status!=='hypothesis'||ids.has(d.dividual_id)||d.evidence_refs.some(id=>!prepared.all.some(e=>e.evidence_id===id)))throw Error('Invalid reconstruction target');
  ids.add(d.dividual_id);
 }
 return [...dividual.dividuals].sort((a,b)=>a.dividual_id.localeCompare(b.dividual_id));
}
function backwardSearch(prepared,targets,asOf){
 const rows=prepared.rows.filter(x=>x.at!==null&&x.at<=Date.parse(asOf));
 const byEvidence=new Map(prepared.rows.map(x=>[x.record.evidence_id,x]));
 return targets.map(d=>{
  const seedIds=new Set(d.evidence_refs),seedSignals=[...seedIds].flatMap(id=>{
   const x=byEvidence.get(id);
   return x&&(x.at===null||x.at<=Date.parse(asOf))?[...x.entry.lexical,...x.entry.semantic]:[];
  });
  const seedKeys=new Set(seedSignals.map(key));
  const matches=[],undated_seed_refs=sorted(seedSignals.filter(s=>byEvidence.get(s.anchor.evidence_id).at===null).map(s=>s.anchor.evidence_id));
  for(const x of rows){
   const bySegment=new Map();
   for(const s of [...x.entry.lexical,...x.entry.semantic]){
    if(!seedKeys.has(key(s)))continue;
    const k=s.anchor.segment_id;if(!bySegment.has(k))bySegment.set(k,[]);bySegment.get(k).push(s);
   }
   for(const signals of bySegment.values()){
    const keys=sorted(signals.map(key)),axes=new Set(signals.map(s=>s.axis));
    const strong=axes.has('object')&&(axes.has('objective')||axes.has('context')||axes.has('method'))||axes.has('context')&&axes.has('method');
    const seed=seedIds.has(x.record.evidence_id);
    if(!seed&&!strong&&!axes.has('object'))continue;
    matches.push({evidence_ref:x.record.evidence_id,segment_id:signals[0].anchor.segment_id,source_version_at:new Date(x.at).toISOString(),kind:seed?'seed_evidence':strong?'multi_axis_candidate':'object_only_candidate',matched_keys:keys,signal_refs:sorted(signals.map(s=>s.signal_id))});
   }
  }
  matches.sort((a,b)=>a.source_version_at.localeCompare(b.source_version_at)||a.evidence_ref.localeCompare(b.evidence_ref)||a.segment_id.localeCompare(b.segment_id));
  return {dividual_ref:d.dividual_id,label:d.label,seed_signal_refs:sorted(seedSignals.map(s=>s.signal_id)),undated_seed_refs,matches,review_status:'hypothesis'};
 });
}
function reconcile(forward,backward){
 const rows=[],matched=new Set();
 for(const b of backward){
  const objects=sorted(b.matches.flatMap(m=>m.matched_keys.filter(k=>k.startsWith('object:'))));
  for(const object of objects){
   const hits=b.matches.filter(m=>m.matched_keys.includes(object)),f=forward.tracks.find(t=>t.object_key===object);
   const overlapping=f?sorted(hits.filter(h=>f.evidence_refs.includes(h.evidence_ref)).map(h=>h.evidence_ref)):[];
   // A shared topic is not enough: convergence requires evidence matching the
   // same context/method candidate, not a different practice on that topic.
   const candidates=f?.formation_candidates.filter(c=>c.stage==='formation_candidate')??[];
   const convergent=candidates.filter(c=>hits.some(h=>c.evidence_refs.includes(h.evidence_ref)&&h.matched_keys.includes(c.context_key)&&h.matched_keys.includes(c.method_key)));
   if(f)matched.add(f.track_ref);
   rows.push({dividual_ref:b.dividual_ref,object_key:object,forward_track_ref:f?.track_ref??null,forward_candidate_refs:candidates.map(c=>c.candidate_ref),convergent_candidate_refs:convergent.map(c=>c.candidate_ref),kind:!f?'backward_only':convergent.length?'convergent_candidate':'partial_or_competing_hypothesis',shared_evidence_refs:overlapping,backward_evidence_refs:sorted(hits.map(h=>h.evidence_ref)),review_status:'hypothesis'});
  }
  if(!objects.length)rows.push({dividual_ref:b.dividual_ref,object_key:null,forward_track_ref:null,forward_candidate_refs:[],convergent_candidate_refs:[],kind:'backward_unresolved',shared_evidence_refs:[],backward_evidence_refs:sorted(b.matches.map(m=>m.evidence_ref)),review_status:'hypothesis'});
 }
 for(const t of forward.tracks)if(!matched.has(t.track_ref))rows.push({dividual_ref:null,object_key:t.object_key,forward_track_ref:t.track_ref,forward_candidate_refs:t.formation_candidates.filter(c=>c.stage==='formation_candidate').map(c=>c.candidate_ref),convergent_candidate_refs:[],kind:'forward_only',shared_evidence_refs:[],backward_evidence_refs:[],review_status:'hypothesis'});
 return rows;
}
// The first evidence date is only an upper bound on a possible emergence.
// Proposals are not automatically appended to the authoritative event ledger.
function eventProposals(prefix,prepared){
 const catalog=prepared.catalog,dates=new Map(prepared.rows.map(r=>[r.record.evidence_id,r.at]));
 const out=[];
 for(const t of prefix.tracks){
  const add=(eventType,trajectory,refs,upper,explanation)=>{
   const anchors=[...new Map(refs.map(id=>catalog.get(id)).filter(s=>s&&dates.get(s.anchor.evidence_id)!==null&&dates.get(s.anchor.evidence_id)<=Date.parse(upper)).map(s=>[canonical([s.anchor.evidence_id,s.anchor.segment_id,s.anchor.start,s.anchor.end]),s.anchor])).values()];
   if(!anchors.length||!upper)return;
   // Large support sets remain inspectable on the track; do not truncate the
   // anchors of an event and silently imply the remaining set is sufficient.
   if(anchors.length>100)return;
   out.push({trajectory_ref:trajectory,dividual_ref:null,event_type:eventType,valid_time:{from:null,to:upper.slice(0,10),precision:'range',basis:'inferred'},assertion_type:'inference',explanation,evidence_anchors:anchors,supersedes:[]});
  };
  const objectRefs=t.signal_refs.filter(id=>catalog.get(id)?.axis==='object'&&catalog.get(id).key===t.object_key.slice(7));
  add('INTEREST_EMERGED',t.track_ref,objectRefs,t.first_version_at,'Earliest available object evidence; emergence date is not known.');
  for(const o of t.objectives)add('OBJECTIVE_EMERGED',t.track_ref,o.signal_refs,o.first_version_at,'Earliest available objective signal for this object; not a confirmed intention.');
  for(const c of t.formation_candidates.filter(c=>c.stage==='formation_candidate'))add('DIVIDUAL_FORMED',c.candidate_ref,c.signal_refs,prefix.source_cutoff,'Context-bound formation gate met by available independent evidence; candidate only.');
 }
 return out;
}
export function buildFormationReconstruction({snapshot,evidence,sources,dividual=null,coverage=[],cutoffs=null,policy:inputPolicy={}},{resolvePrefix=reconstructPrefix}={}){
 const prepared=prepareFormationReconstruction({snapshot,evidence,sources}),policy=formationPolicy(inputPolicy);
 const times=chooseCutoffs(prepared,snapshot.as_of,cutoffs);
 const prefixes=times.map(t=>({source_cutoff:t,retrospective:resolvePrefix(prepared,t,snapshot.as_of,'retrospective',policy),known_at_cutoff:resolvePrefix(prepared,t,snapshot.as_of,'known_at_cutoff',policy)}));
 // Backward search always uses the current source cutoff, even if an explicit
 // historical grid ended earlier; never feed its results into prefix analysis.
 const current=times.at(-1)===snapshot.as_of?prefixes.at(-1).retrospective:resolvePrefix(prepared,snapshot.as_of,snapshot.as_of,'retrospective',policy);
 const targets=currentTargets(dividual,prepared,snapshot.as_of),backward=backwardSearch(prepared,targets,snapshot.as_of);
 if(!Array.isArray(coverage)||coverage.some(c=>!c||typeof c.source_id!=='string'||!prepared.sm.get(c.source_id)?.enabled))throw Error('Invalid reconstruction coverage');
 const catalog=[...prepared.catalog.values()].sort((a,b)=>a.signal_id.localeCompare(b.signal_id));
 return {schema_version:1,engine_version:RECONSTRUCTION_VERSION,privacy:'private',scope:'formation_hypotheses_not_actual_mental_states',person_ref:prepared.personRef,as_of:snapshot.as_of,parent_signals_hash:digest(snapshot),parent_dividual_hash:dividual===null?null:digest(dividual),policy,coverage:{sources:structuredClone(coverage),undated_records:prepared.rows.filter(x=>x.at===null).length,future_version_records:prepared.rows.filter(x=>x.at!==null&&x.at>Date.parse(snapshot.as_of)).length,absence_inference_allowed:false},prefixes,current,backward,reconciliation:reconcile(current,backward),signal_catalog:catalog,event_proposals:eventProposals(current,prepared)};
}
export function emptyFormationHistory(){return {schema_version:1,engine_version:RECONSTRUCTION_VERSION,privacy:'private',snapshots:[]}}
export function validateFormationHistory(history){
 if(!strict(history,['schema_version','engine_version','privacy','snapshots'])||history.schema_version!==1||history.engine_version!==RECONSTRUCTION_VERSION||history.privacy!=='private'||!Array.isArray(history.snapshots)||history.snapshots.length>1000)throw Error('Invalid formation reconstruction history');
 let prior=null;
 for(const s of history.snapshots){
  const p=s?.profile;
  if(!strict(s,['snapshot_id','previous_id','recorded_at','profile'])||p?.schema_version!==1||p.engine_version!==RECONSTRUCTION_VERSION||p.privacy!=='private'||!str(p.person_ref,240)||!iso(p.as_of)||!iso(s.recorded_at)||s.recorded_at<p.as_of||s.previous_id!==(prior?.snapshot_id??null)||s.snapshot_id!==digest([s.previous_id,s.recorded_at,p])||prior&&(prior.recorded_at>=s.recorded_at||prior.profile.person_ref!==p.person_ref))throw Error('Invalid formation reconstruction history chain');
  prior=s;
 }
 return history;
}
export function appendFormationReconstruction(history,profile,recordedAt){
 validateFormationHistory(history);
 const prior=history.snapshots.at(-1);
 if(prior&&eq(prior.profile,profile))return history;
 if(history.snapshots.length===1000)throw Error('Formation history capacity reached; do not silently delete');
 const previous_id=prior?.snapshot_id??null;
 const entry={snapshot_id:digest([previous_id,recordedAt,profile]),previous_id,recorded_at:recordedAt,profile};
 return validateFormationHistory({...history,snapshots:[...history.snapshots,entry]});
}
