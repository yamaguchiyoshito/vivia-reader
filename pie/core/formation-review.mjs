// Explicit self feedback overlays immutable formation claims; never mutates AI history.
import {canonical,hash} from './graph-evidence.mjs';
import {validateFormationReviewBatch} from './formation-review-claims.mjs';
export const FORMATION_REVIEW_VERSION='pie-formation-review-v1';
const digest=x=>hash(canonical(x));
const eq=(a,b)=>canonical(a)===canonical(b);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const str=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const strict=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const statuses={accept:'accepted_by_self',revise:'revision_requested',hold:'held',reject:'rejected'};
const sorted=xs=>[...new Set(xs)].sort();
export function emptyFormationReviewLedger(){return {schema_version:1,engine_version:FORMATION_REVIEW_VERSION,privacy:'private',batches:[],events:[]}}
function correctionOf(c,reviewedAt){
 if(c===null)return null;
 if(!strict(c,['statement','valid_time'])||!str(c.statement,4000))throw Error('Invalid human correction');
 const t=c.valid_time;
 if(t!==null){
  if(!strict(t,['from','to','precision'])||!['day','range','unknown'].includes(t.precision)||[t.from,t.to].some(d=>d!==null&&(!day(d)||d>reviewedAt.slice(0,10)))||t.from!==null&&t.to!==null&&t.from>t.to)throw Error('Invalid human correction interval');
  if(t.precision==='unknown'?(t.from!==null||t.to!==null):t.precision==='day'?(t.from===null||t.from!==t.to):t.from===null&&t.to===null)throw Error('Invalid human correction precision');
 }
 return structuredClone(c);
}
function cleanSubmission(request,batch){
 if(!strict(request,['schema_version','batch_id','submission_id','reviewed_at','actor','decisions'])||request.schema_version!==1||request.batch_id!==batch.batch_id||!str(request.submission_id,200)||request.actor!=='self'||!iso(request.reviewed_at)||request.reviewed_at<batch.observed_at||!Array.isArray(request.decisions)||!request.decisions.length||request.decisions.length>batch.claims.length)throw Error('Invalid explicit formation review submission');
 const claims=new Map(batch.claims.map(c=>[c.claim_id,c])),seen=new Set();
 const decisions=request.decisions.map(d=>{
  if(!strict(d,['claim_id','revision_id','decision','note','correction'])||!Object.hasOwn(statuses,d.decision)||seen.has(d.claim_id)||claims.get(d.claim_id)?.revision_id!==d.revision_id||d.note!==null&&!str(d.note,4000))throw Error('Invalid formation review decision');
  const correction=correctionOf(d.correction,request.reviewed_at);
  if(d.decision==='revise'&&correction===null||d.decision!=='revise'&&correction!==null)throw Error('Only revision decisions carry explicit human alternatives');
  seen.add(d.claim_id);
  return {...d,correction};
 }).sort((a,b)=>a.claim_id.localeCompare(b.claim_id));
 return {...request,decisions};
}
function eventHash(previous_id,recorded_at,submission){return digest([previous_id,recorded_at,submission])}
export function validateFormationReviewLedger(ledger){
 if(!strict(ledger,['schema_version','engine_version','privacy','batches','events'])||ledger.schema_version!==1||ledger.engine_version!==FORMATION_REVIEW_VERSION||ledger.privacy!=='private'||!Array.isArray(ledger.batches)||!Array.isArray(ledger.events)||ledger.batches.length>10000||ledger.events.length>100000)throw Error('Invalid formation review ledger');
 const batches=new Map(),ids=new Set(),lastDates=new Map();let previous=null,person=null;
 for(const b of ledger.batches){
  validateFormationReviewBatch(b);
  if(batches.has(b.batch_id)||person!==null&&b.person_ref!==person)throw Error('Duplicate or foreign formation review batch');
  person=b.person_ref;batches.set(b.batch_id,b);
 }
 for(const e of ledger.events){
  const b=batches.get(e?.submission?.batch_id);
  if(!b||!strict(e,['event_id','previous_id','recorded_at','submission'])||!iso(e.recorded_at)||e.recorded_at<e.submission.reviewed_at||previous&&e.recorded_at<previous.recorded_at||!eq(e.submission,cleanSubmission(e.submission,b))||ids.has(e.submission.submission_id)||e.previous_id!==(previous?.event_id??null)||e.event_id!==eventHash(e.previous_id,e.recorded_at,e.submission))throw Error('Invalid formation review event chain');
  for(const d of e.submission.decisions){
   const k=canonical([d.claim_id,d.revision_id]),last=lastDates.get(k);
   if(last&&last>e.submission.reviewed_at)throw Error('Formation review date goes backwards for revision');
   lastDates.set(k,e.submission.reviewed_at);
  }
  ids.add(e.submission.submission_id);previous=e;
 }
 return ledger;
}
export function registerFormationReviewBatch(ledger,batch){
 validateFormationReviewLedger(ledger);validateFormationReviewBatch(batch);
 const old=ledger.batches.find(b=>b.batch_id===batch.batch_id);
 if(old){if(!eq(old,batch))throw Error('Formation review batch collision');return ledger}
 return validateFormationReviewLedger({...ledger,batches:[...ledger.batches,structuredClone(batch)]});
}
export function applyFormationReview(ledger,request,recordedAt){
 validateFormationReviewLedger(ledger);
 const batch=ledger.batches.find(b=>b.batch_id===request?.batch_id);
 if(!batch)throw Error('Formation review batch not registered');
 const submission=cleanSubmission(request,batch),prior=ledger.events.find(e=>e.submission.submission_id===submission.submission_id);
 if(prior){if(!eq(prior.submission,submission))throw Error('Conflicting formation submission ID');return ledger}
 const previous_id=ledger.events.at(-1)?.event_id??null;
 const entry={event_id:eventHash(previous_id,recordedAt,submission),previous_id,recorded_at:recordedAt,submission};
 return validateFormationReviewLedger({...ledger,events:[...ledger.events,entry]});
}
export function assertFormationReviewExtension(old,next){
 validateFormationReviewLedger(old);validateFormationReviewLedger(next);
 for(const k of ['batches','events'])if(next[k].length<old[k].length||old[k].some((x,i)=>!eq(x,next[k][i])))throw Error('Formation review history is append-only');
 return next;
}
function reviewRecord(d,e,b,c){
 return {claim:c,decision:d.decision,status:statuses[d.decision],note:d.note,correction:d.correction,reviewed_at:e.submission.reviewed_at,recorded_at:e.recorded_at,event_ref:e.event_id,batch_ref:b.batch_id,provenance:'explicit_self_report'};
}
export function projectFormationReview(ledger,batchId,{through='latest'}={}){
 validateFormationReviewLedger(ledger);
 const b=ledger.batches.find(b=>b.batch_id===batchId);if(!b)throw Error('Unknown formation review batch');
 const end=through==='latest'?ledger.events.length-1:through==='baseline'?-1:ledger.events.findIndex(e=>e.event_id===through);
 if(end===-1&&!['baseline','latest'].includes(through))throw Error('Unknown formation review event');
 const byBatch=new Map(ledger.batches.map(x=>[x.batch_id,{batch:x,claims:new Map(x.claims.map(c=>[c.claim_id,c]))}]));
 const latest=new Map(),exact=new Map();
 for(const e of ledger.events.slice(0,end+1)){
  const {batch,claims}=byBatch.get(e.submission.batch_id);
  for(const d of e.submission.decisions){
   const r=reviewRecord(d,e,batch,claims.get(d.claim_id));
   latest.set(d.claim_id,r);exact.set(canonical([d.claim_id,d.revision_id]),r);
  }
 }
 const current=new Map(b.claims.map(c=>[c.claim_id,c]));
 const entries=sorted([...current.keys(),...latest.keys()]).map(id=>{
  const c=current.get(id),last=latest.get(id)??null,same=c?exact.get(canonical([id,c.revision_id]))??null:null;
  return {claim_id:id,observation_status:c?'emitted':'not_emitted',current_claim:c??null,review_status:!c?'not_emitted':same?same.status:last?'needs_revalidation':'unreviewed',review_of_current_revision:same,latest_review:last,meaning:'review_overlay_not_mutation_or_confirmed_causal_fact'};
 });
 const counts={};for(const e of entries)counts[e.review_status]=(counts[e.review_status]??0)+1;
 const queue=entries.filter(e=>['unreviewed','needs_revalidation'].includes(e.review_status)).map(e=>({claim_id:e.claim_id,revision_id:e.current_claim.revision_id,status:e.review_status,kind:e.current_claim.kind}));
 return {schema_version:1,engine_version:FORMATION_REVIEW_VERSION,privacy:'private',batch_id:b.batch_id,through_event_id:ledger.events[end]?.event_id??null,entries,queue,counts};
}
