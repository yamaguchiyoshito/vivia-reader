// M9.5-B: explicit self judgments over exact temporal-link revisions.
import {digest,equal,iso,strict,text,sorted,hex} from './formation-link-policy.mjs';
import {validateTemporalLinkHistory} from './formation-temporal-linking.mjs';

export const LINK_REVIEW_VERSION='pie-formation-link-review-v1';
const statuses=Object.freeze({accept:'accepted_by_self',revise:'revision_requested',hold:'held',reject:'rejected'});
const identity=x=>typeof x==='string'&&/^ftl_[a-f0-9]{64}$/.test(x);
const revision=x=>typeof x==='string'&&/^ftlr_[a-f0-9]{64}$/.test(x);
export function emptyLinkReviewLedger(){return {schema_version:1,engine_version:LINK_REVIEW_VERSION,privacy:'private',events:[]}}
function snapshotIndex(history){
 validateTemporalLinkHistory(history);
 return new Map(history.snapshots.map(s=>[s.snapshot_id,{snapshot:s,links:new Map(s.profile.views.retrospective.links.map(e=>[e.link_ref,e]))}]));
}
function cleanSubmission(s,index){
 if(!strict(s,['schema_version','snapshot_ref','submission_id','reviewed_at','actor','link_ref','revision_ref','decision','note','correction'])||s.schema_version!==1||!hex(s.snapshot_ref)||!text(s.submission_id,200)||!iso(s.reviewed_at)||s.actor!=='self'||!identity(s.link_ref)||!revision(s.revision_ref)||!Object.hasOwn(statuses,s.decision)||s.note!==null&&!text(s.note,4000)||s.correction!==null&&!text(s.correction,4000)||(s.decision==='revise')!==(s.correction!==null))throw Error('Invalid explicit temporal link review');
 const p=index.get(s.snapshot_ref);
 if(!p||p.snapshot.profile.source_cutoff!==p.snapshot.profile.as_of||s.reviewed_at<p.snapshot.recorded_at||p.links.get(s.link_ref)?.revision_ref!==s.revision_ref)throw Error('Review does not match the exact saved temporal link revision');
 return structuredClone(s);
}
function eventId(previous,at,submission){return digest([previous,at,submission])}
function validateWithIndex(ledger,index){
 if(!strict(ledger,['schema_version','engine_version','privacy','events'])||ledger.schema_version!==1||ledger.engine_version!==LINK_REVIEW_VERSION||ledger.privacy!=='private'||!Array.isArray(ledger.events)||ledger.events.length>100000)throw Error('Invalid temporal link review ledger');
 const ids=new Set(),dates=new Map();let previous=null;
 for(const e of ledger.events){
  if(!strict(e,['event_id','previous_id','recorded_at','submission'])||!iso(e.recorded_at)||!equal(e.submission,cleanSubmission(e.submission,index))||e.recorded_at<e.submission.reviewed_at||previous&&e.recorded_at<previous.recorded_at||ids.has(e.submission.submission_id)||e.previous_id!==(previous?.event_id??null)||e.event_id!==eventId(e.previous_id,e.recorded_at,e.submission))throw Error('Invalid temporal link review chain');
  const k=e.submission.revision_ref,last=dates.get(k);
  if(last&&last>e.submission.reviewed_at)throw Error('Temporal link review date goes backwards for revision');
  dates.set(k,e.submission.reviewed_at);ids.add(e.submission.submission_id);previous=e;
 }
 return ledger;
}
export function validateLinkReviewLedger(ledger,history){return validateWithIndex(ledger,snapshotIndex(history))}
export function applyLinkReview(ledger,history,submission,recordedAt){
 const index=snapshotIndex(history);validateWithIndex(ledger,index);
 const s=cleanSubmission(submission,index);
 if(!iso(recordedAt)||recordedAt<s.reviewed_at)throw Error('Invalid temporal link recording time');
 const prior=ledger.events.find(e=>e.submission.submission_id===s.submission_id);
 if(prior){if(!equal(prior.submission,s))throw Error('Conflicting temporal link submission ID');return ledger}
 if(history.snapshots.at(-1)?.snapshot_id!==s.snapshot_ref)throw Error('Historical temporal link snapshots are read-only');
 const previous_id=ledger.events.at(-1)?.event_id??null;
 const event={event_id:eventId(previous_id,recordedAt,s),previous_id,recorded_at:recordedAt,submission:s};
 return validateWithIndex({...ledger,events:[...ledger.events,event]},index);
}
function selfReport(e){
 const s=e.submission;return {event_ref:e.event_id,snapshot_ref:s.snapshot_ref,revision_ref:s.revision_ref,status:statuses[s.decision],note:s.note,correction:s.correction,reviewed_at:s.reviewed_at,recorded_at:e.recorded_at,provenance:'explicit_self_report'};
}
// Current retrospective views may show later feedback explicitly. A historical
// snapshot is frozen at recording time; known-at-cutoff never uses future reviews.
export function projectLinkReview(ledger,history,snapshotRef,{mode='retrospective',through='latest'}={}){
 const index=snapshotIndex(history);validateWithIndex(ledger,index);
 const pair=index.get(snapshotRef);
 if(!pair||!['retrospective','known_at_cutoff'].includes(mode))throw Error('Invalid temporal link review view');
 const s=pair.snapshot,p=s.profile,view=p.views[mode];
 if(through!=='latest'&&!iso(through))throw Error('Invalid temporal link review cutoff');
 const bound=mode==='known_at_cutoff'?view.knowledge_cutoff:snapshotRef!==history.snapshots.at(-1)?.snapshot_id?s.recorded_at:null;
 const horizon=through==='latest'?bound:bound&&bound<through?bound:through;
 const latest=new Map(),exact=new Map();
 for(const e of ledger.events){
  if(horizon&&e.recorded_at>horizon)continue;
  latest.set(e.submission.link_ref,selfReport(e));
  exact.set(e.submission.revision_ref,selfReport(e));
 }
 const current=new Set(view.links.map(e=>e.link_ref));
 const entries=view.links.map(link=>{
  const prior=latest.get(link.link_ref)??null,match=exact.get(link.revision_ref)??null;
  return {link_ref:link.link_ref,revision_ref:link.revision_ref,scope_key:link.scope_key,link,status:match?match.status:prior?'needs_revalidation':'unreviewed',latest_review:prior,review_of_current_revision:match};
 });
 const counts={};for(const e of entries)counts[e.status]=(counts[e.status]??0)+1;
 const not_emitted=mode==='retrospective'&&p.source_cutoff===p.as_of?[...latest].filter(([id])=>!current.has(id)).map(([link_ref,report])=>({link_ref,latest_review:report})).sort((a,b)=>a.link_ref.localeCompare(b.link_ref)):[];
 return {snapshot_ref:snapshotRef,mode,source_cutoff:view.source_cutoff,review_through:horizon??'latest',counts,entries,not_emitted,meaning:'exact_revision_self_judgment_not_causal_or_formation_confirmation'};
}
// Build connected components using accepted edges only. Components are grouped
// by explicitly configured scope; no automatic identity or gate promotion.
export function acceptedLinkComponents(projection){
 const accepted=projection.entries.filter(e=>e.status==='accepted_by_self').map(e=>e.link);
 const groups=new Map();
 for(const e of accepted){if(!groups.has(e.scope_key))groups.set(e.scope_key,[]);groups.get(e.scope_key).push(e)}
 const out=[];
 for(const [scope_key,links] of groups){
  const parent=new Map(),endpoints=new Map();
  for(const e of links)for(const n of [e.from,e.to]){
   if(endpoints.has(n.signal_ref)&&!equal(endpoints.get(n.signal_ref),n))throw Error('Inconsistent accepted temporal link endpoint');
   endpoints.set(n.signal_ref,n);if(!parent.has(n.signal_ref))parent.set(n.signal_ref,n.signal_ref);
  }
  const find=x=>{while(parent.get(x)!==x){parent.set(x,parent.get(parent.get(x)));x=parent.get(x)}return x};
  for(const e of links){const a=find(e.from.signal_ref),b=find(e.to.signal_ref);if(a!==b)parent.set(a<b?b:a,a<b?a:b)}
  const components=new Map();
  for(const e of links){const k=find(e.from.signal_ref);if(!components.has(k))components.set(k,[]);components.get(k).push(e)}
  for(const es of components.values()){
   const ns=[...new Map(es.flatMap(e=>[e.from,e.to]).map(n=>[n.signal_ref,n])).values()];
   const signal_refs=sorted(ns.map(n=>n.signal_ref));
   out.push({component_ref:'ftc_'+digest([scope_key,signal_refs]),scope_key,signal_refs,link_refs:sorted(es.map(e=>e.link_ref)),evidence_refs:sorted(ns.map(n=>n.evidence_ref)),axes:sorted(ns.map(n=>n.signal_key.split(':')[0])),independent_units:new Set(ns.map(n=>n.support_unit_ref)).size,distinct_unit_links:es.filter(e=>e.independence==='distinct_support_units').length,shared_or_unresolved_links:es.filter(e=>e.independence==='shared_or_unresolved_unit').length,first_version_at:ns.map(n=>n.source_version_at).sort()[0],last_version_at:ns.map(n=>n.source_version_at).sort().at(-1),meaning:'accepted_associations_only_not_independent_recurrence_or_formation_gate'});
  }
 }
 return out.sort((a,b)=>a.first_version_at.localeCompare(b.first_version_at)||a.component_ref.localeCompare(b.component_ref));
}
