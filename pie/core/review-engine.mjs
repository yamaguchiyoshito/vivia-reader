// Human review is an overlay on immutable observations, not a rewrite of a graph.
import {hash,canonical} from './graph-evidence.mjs';
export const VERSION='pie-review-v1';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const str=(x,n=240)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const divId=x=>typeof x==='string'&&/^div_[a-f0-9]{64}$/.test(x);
const evidenceId=x=>typeof x==='string'&&/^ev_[a-f0-9]{64}$/.test(x);
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&date(x+'T00:00:00Z')&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const sorted=xs=>[...new Set(xs)].sort();
const eq=(a,b)=>canonical(a)===canonical(b);
const states=new Set(['seed','exploring_candidate','active_candidate','unknown_coverage','dormant_candidate']);
const decisions=new Set(['accept','revise','hold','reject']);
const reviewStatus={accept:'confirmed',revise:'revision_requested',hold:'held',reject:'rejected'};
const strict=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k));
function candidate({review_id,dividual_id,label,evidence_refs,activity_state,support_units}){
 if(!str(review_id)||!divId(dividual_id)||!str(label,500)||!Array.isArray(evidence_refs)||!evidence_refs.length||evidence_refs.some(x=>!evidenceId(x))||!states.has(activity_state)||!Number.isSafeInteger(support_units)||support_units<0)throw Error('Invalid review candidate');
 return {review_id,dividual_id,label,evidence_refs:sorted(evidence_refs),activity_state,support_units};
}
function batchOf(input){
 const {source_kind,source_ref,source_digest,person_ref,observed_at,candidates}=input;
 if(!['temporal_snapshot','pilot_summary'].includes(source_kind)||!str(source_ref)||!hex(source_digest)||!(source_kind==='temporal_snapshot'?str(person_ref):person_ref===null)||!date(observed_at)||!Array.isArray(candidates)||candidates.length>500)throw Error('Invalid review batch');
 const rows=candidates.map(candidate).sort((a,b)=>a.review_id.localeCompare(b.review_id));
 if(new Set(rows.map(c=>c.review_id)).size!==rows.length||new Set(rows.map(c=>c.dividual_id)).size!==rows.length)throw Error('Duplicate review target');
 const body={schema_version:1,privacy:'private',source_kind,source_ref,source_digest,person_ref,observed_at:new Date(observed_at).toISOString(),candidates:rows};
 return {batch_id:'review_'+hash(canonical(body)),...body};
}
function checkedBatch(batch){
 if(!plain(batch)||!eq(batch,batchOf(batch)))throw Error('Invalid review batch digest or content');
 return batch;
}
export function batchFromTemporal(snapshot){
 if(!plain(snapshot)||!hex(snapshot.snapshot_id)||snapshot.previous_id!==null&&!hex(snapshot.previous_id)||snapshot.snapshot_id!==hash(canonical([snapshot.previous_id,snapshot.profile])))throw Error('Invalid temporal snapshot');
 const p=snapshot.profile;
 if(p?.privacy!=='private'||p.engine_version!=='pie-temporal-v1'||p.schema_version!==1||!Array.isArray(p.entities))throw Error('Unsupported temporal profile');
 const rows=p.entities.filter(e=>e.entity_type==='dividual').map(e=>{
  if(e.review_status!=='hypothesis')throw Error('Observation must remain a hypothesis');
  return {review_id:e.entity_ref,dividual_id:e.entity_ref,label:e.label,evidence_refs:e.evidence_refs,activity_state:e.timeline.state,support_units:e.timeline.dated_support_units};
 });
 return batchOf({source_kind:'temporal_snapshot',source_ref:snapshot.snapshot_id,source_digest:snapshot.snapshot_id,person_ref:p.person_ref,observed_at:p.observed_at,candidates:rows});
}
// A retrieved pilot summary is not a full authenticated temporal snapshot. Its
// reviews are isolated from production person scope until explicitly reconciled.
export function batchFromPilot(report){
 if(report?.schema_version!==1||report.privacy!=='private'||!str(report.review_batch)||!date(report.observed_at)||!Array.isArray(report.candidates)||!Array.isArray(report.evidence)||!Array.isArray(report.review_events)||report.review_events.length)throw Error('Expected unreviewed private pilot summary');
 const refs=new Map(),ids=new Set();
 for(const e of report.evidence){
  if(!str(e.id)||!evidenceId(e.evidence_id)||refs.has(e.id)||ids.has(e.evidence_id))throw Error('Invalid pilot evidence mapping');
  refs.set(e.id,e.evidence_id);ids.add(e.evidence_id);
 }
 const rows=report.candidates.map(c=>{
  if(c.status!=='hypothesis'||!Array.isArray(c.evidence_ids)||c.evidence_ids.some(id=>!refs.has(id)))throw Error('Invalid pilot candidate');
  return {review_id:c.review_id,dividual_id:c.dividual_id,label:c.label,evidence_refs:c.evidence_ids.map(id=>refs.get(id)),activity_state:c.current,support_units:c.support_units};
 });
 return batchOf({source_kind:'pilot_summary',source_ref:report.review_batch,source_digest:hash(canonical(report)),person_ref:null,observed_at:report.observed_at,candidates:rows});
}
export function emptyReviewLedger(){return {schema_version:1,engine_version:VERSION,privacy:'private',batches:[],events:[]}}
function scope(b){return b.source_kind==='temporal_snapshot'?canonical(['person',b.person_ref]):canonical(['pilot',b.source_ref,b.source_digest])}
function cleanSubmission(request,batch){
 if(!strict(request,['schema_version','batch_id','submission_id','reviewed_on','actor','decisions'])||request.schema_version!==1||request.batch_id!==batch.batch_id||!str(request.submission_id,200)||!day(request.reviewed_on)||request.actor!=='self'||!Array.isArray(request.decisions)||!request.decisions.length||request.decisions.length>batch.candidates.length)throw Error('Invalid explicit human review submission');
 // Calendar date only: allow a one-day timezone offset from the observation's UTC date.
 if(Date.parse(request.reviewed_on+'T00:00:00Z')+86400000<Date.parse(batch.observed_at.slice(0,10)+'T00:00:00Z'))throw Error('Review predates observation');
 const seen=new Set();
 const rows=request.decisions.map(d=>{
  if(!strict(d,['review_id','dividual_id','decision','display_label','note'])||!decisions.has(d.decision)||seen.has(d.review_id))throw Error('Invalid review decision');
  const c=batch.candidates.find(c=>c.review_id===d.review_id&&c.dividual_id===d.dividual_id);
  if(!c)throw Error('Decision does not match the reviewed candidate ID');
  if(d.display_label!==undefined&&!str(d.display_label,500)||d.note!==undefined&&!str(d.note,2000)||d.decision==='revise'&&!d.note&&!d.display_label)throw Error('Invalid review correction');
  seen.add(d.review_id);
  return {review_id:d.review_id,dividual_id:d.dividual_id,decision:d.decision,display_label:d.display_label??null,note:d.note??null};
 }).sort((a,b)=>a.review_id.localeCompare(b.review_id));
 return {schema_version:1,batch_id:batch.batch_id,submission_id:request.submission_id,reviewed_on:request.reviewed_on,actor:'self',decisions:rows};
}
function reparseSubmission(s,b){
 return cleanSubmission({...s,decisions:s.decisions.map(d=>({...d,display_label:d.display_label??undefined,note:d.note??undefined}))},b);
}
export function validateReviewLedger(ledger){
 if(!strict(ledger,['schema_version','engine_version','privacy','batches','events'])||ledger.schema_version!==1||ledger.engine_version!==VERSION||ledger.privacy!=='private'||!Array.isArray(ledger.batches)||!Array.isArray(ledger.events)||ledger.batches.length>10000||ledger.events.length>10000)throw Error('Invalid review ledger');
 const batches=new Map(),keys=new Set();let previous=null;
 for(const b of ledger.batches){checkedBatch(b);if(batches.has(b.batch_id))throw Error('Duplicate batch');batches.set(b.batch_id,b)}
 for(const e of ledger.events){
  const b=batches.get(e?.submission?.batch_id);
  if(!b||!strict(e,['event_id','previous_id','submission'])||!eq(e.submission,reparseSubmission(e.submission,b))||keys.has(e.submission.submission_id)||e.previous_id!==previous||e.event_id!==hash(canonical([previous,e.submission])))throw Error('Invalid review event chain');
  keys.add(e.submission.submission_id);previous=e.event_id;
 }
 return ledger;
}
export function registerReviewBatch(ledger,batch){
 validateReviewLedger(ledger);checkedBatch(batch);
 const old=ledger.batches.find(b=>b.batch_id===batch.batch_id);
 if(old){if(!eq(old,batch))throw Error('Batch collision');return ledger}
 const next={...ledger,batches:[...ledger.batches,structuredClone(batch)]};return validateReviewLedger(next);
}
export function applyReview(ledger,request){
 validateReviewLedger(ledger);
 const b=ledger.batches.find(b=>b.batch_id===request?.batch_id);
 if(!b)throw Error('Review batch not registered');
 const s=cleanSubmission(request,b),prior=ledger.events.find(e=>e.submission.submission_id===s.submission_id);
 if(prior){if(!eq(prior.submission,s))throw Error('Conflicting reuse of submission ID');return ledger}
 // A late-arriving review of an older observation is allowed, but the human
 // decision date cannot go backwards for the same target.
 const byBatch=new Map(ledger.batches.map(b=>[b.batch_id,b]));
 for(const e of ledger.events){
  if(scope(byBatch.get(e.submission.batch_id))!==scope(b))continue;
  if(e.submission.reviewed_on>s.reviewed_on&&e.submission.decisions.some(d=>s.decisions.some(n=>n.dividual_id===d.dividual_id)))throw Error('Review date precedes an existing decision');
 }
 const previous_id=ledger.events.at(-1)?.event_id??null;
 const event={event_id:hash(canonical([previous_id,s])),previous_id,submission:s};
 return validateReviewLedger({...ledger,events:[...ledger.events,event]});
}
export function projectReview(ledger,batchId,{through='latest'}={}){
 validateReviewLedger(ledger);
 const b=ledger.batches.find(b=>b.batch_id===batchId);if(!b)throw Error('Unknown review batch');
 const index=through==='latest'?ledger.events.length-1:through==='baseline'?-1:ledger.events.findIndex(e=>e.event_id===through);
 if(index===-1&&!['baseline','latest'].includes(through))throw Error('Unknown historical review event');
 const latest=new Map(),byBatch=new Map(ledger.batches.map(x=>[x.batch_id,x]));
 for(const e of ledger.events.slice(0,index+1)){
  const reviewed=byBatch.get(e.submission.batch_id);
  if(scope(reviewed)!==scope(b))continue;
  for(const d of e.submission.decisions){
   const c=reviewed.candidates.find(c=>c.dividual_id===d.dividual_id);
   latest.set(d.dividual_id,{d,c,e,reviewed});
  }
 }
 const current=new Map(b.candidates.map(c=>[c.dividual_id,c]));
 const entries=sorted([...current.keys(),...latest.keys()]).map(id=>{
  const c=current.get(id),review=latest.get(id),last=review?.d;
  const historical=last?reviewStatus[last.decision]:'unreviewed';
  const changed=Boolean(c&&review&&c.label!==review.c.label);
  return {dividual_id:id,review_id:c?.review_id??review.c.review_id,observed_label:c?.label??review.c.label,display_label:last?.display_label??c?.label??review.c.label,review_status:changed?'needs_revalidation':historical,last_review_status:historical,last_reviewed_on:review?.e.submission.reviewed_on??null,last_review_event_id:review?.e.event_id??null,confirmed_on:last?.decision==='accept'?review.e.submission.reviewed_on:null,reviewed_batch_id:review?.reviewed.batch_id??null,observation_status:c?'emitted':'not_emitted',activity_state:c?.activity_state??null,support_units:c?.support_units??null,evidence_refs:c?.evidence_refs??review.c.evidence_refs,support_changed_since_review:Boolean(c&&review&&!eq(c.evidence_refs,review.c.evidence_refs)),review_note:last?.note??null};
 });
 entries.sort((a,b)=>a.review_id.localeCompare(b.review_id));
 return {schema_version:1,engine_version:VERSION,privacy:'private',batch_id:b.batch_id,source_kind:b.source_kind,source_ref:b.source_ref,observation_at:b.observed_at,through_event_id:ledger.events[index]?.event_id??null,entries,counts:{confirmed:entries.filter(e=>e.review_status==='confirmed').length,needs_revalidation:entries.filter(e=>e.review_status==='needs_revalidation').length,unreviewed:entries.filter(e=>e.review_status==='unreviewed').length,not_emitted:entries.filter(e=>e.observation_status==='not_emitted').length}};
}
export function assertReviewExtension(old,next){
 validateReviewLedger(old);validateReviewLedger(next);
 for(const k of ['batches','events'])if(next[k].length<old[k].length||old[k].some((x,i)=>!eq(x,next[k][i])))throw Error('Review history is append-only');
 return next;
}
