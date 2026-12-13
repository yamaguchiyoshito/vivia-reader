// M8.1: bitemporal, evidence-bound formation hypotheses. No I/O or model calls.
import {hash,canonical,segments,verifyAnchor,supportClass,observedDate} from './graph-evidence.mjs';
import {registry} from './evidence.mjs';
import {validateContract} from './validate.mjs';

export const VERSION='pie-formation-v1';
const eq=(a,b)=>canonical(a)===canonical(b);
const strict=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const person=x=>typeof x==='string'&&x.trim().length>0&&x.length<=240;
const eventId=(personRef,payload)=>'fe_'+hash(canonical([personRef,payload]));
const anchorKey=a=>canonical([a.evidence_id,a.segment_id,a.start,a.end]);

export function emptyFormationLedger(personRef){
 if(!person(personRef))throw Error('Invalid formation person');
 return {schema_version:1,engine_version:VERSION,privacy:'private',person_ref:personRef,entries:[]};
}
function checkedPayload(p){
 if(!validateContract('formation_event',p)||!p.explanation.trim()||p.explanation.length>4000||p.evidence_anchors.length>100||p.supersedes.length>100)throw Error('Invalid formation event');
 const t=p.valid_time;
 if([t.from,t.to].some(x=>x!==null&&!day(x))||t.from!==null&&t.to!==null&&t.from>t.to)throw Error('Invalid formation time interval');
 if(t.precision==='unknown'?(t.from!==null||t.to!==null||t.basis!=='unknown'):(t.from===null&&t.to===null||t.basis==='unknown'))throw Error('Invalid formation time precision');
 if(t.precision==='day'&&(t.from===null||t.from!==t.to))throw Error('Day precision requires one date');
 if((p.event_type==='EVIDENCE_OBSERVED')!==(p.assertion_type==='observation')||p.assertion_type==='observation'&&!['source_metadata','unknown'].includes(t.basis))throw Error('Formation interpretations must remain inferences');
 if(p.assertion_type==='inference'&&t.basis==='source_metadata')throw Error('Metadata alone cannot date a formation inference');
 const anchors=[...p.evidence_anchors].sort((a,b)=>anchorKey(a).localeCompare(anchorKey(b)));
 if(new Set(anchors.map(anchorKey)).size!==anchors.length)throw Error('Duplicate formation anchor');
 return {...structuredClone(p),evidence_anchors:anchors,supersedes:[...p.supersedes].sort()};
}
function checkTime(payload,recordedAt){
 if(!iso(recordedAt)||[payload.valid_time.from,payload.valid_time.to].some(x=>x!==null&&x>recordedAt.slice(0,10)))throw Error('Formation date is later than record time');
}
function checkSupersedes(payload,byId,retired){
 for(const id of payload.supersedes){
  const prior=byId.get(id);
  if(!prior||retired.has(id)||prior.payload.trajectory_ref!==payload.trajectory_ref)throw Error('Invalid formation supersession');
 }
}
function entryDigest(previousId,event_id,recorded_at,payload){
 return hash(canonical([previousId,event_id,recorded_at,payload]));
}
export function validateFormationLedger(ledger){
 if(!strict(ledger,['schema_version','engine_version','privacy','person_ref','entries'])||ledger.schema_version!==1||ledger.engine_version!==VERSION||ledger.privacy!=='private'||!person(ledger.person_ref)||!Array.isArray(ledger.entries))throw Error('Invalid formation ledger');
 const byId=new Map(),retired=new Set();let prior=null;
 for(const e of ledger.entries){
  if(!strict(e,['entry_id','previous_id','event_id','recorded_at','payload']))throw Error('Invalid formation entry');
  const p=checkedPayload(e.payload);checkTime(p,e.recorded_at);checkSupersedes(p,byId,retired);
  if(!eq(p,e.payload)||e.event_id!==eventId(ledger.person_ref,p)||byId.has(e.event_id)||e.previous_id!==(prior?.entry_id??null)||e.entry_id!==entryDigest(e.previous_id,e.event_id,e.recorded_at,p)||prior&&e.recorded_at<prior.recorded_at)throw Error('Invalid formation chain');
  byId.set(e.event_id,e);for(const id of p.supersedes)retired.add(id);prior=e;
 }
 return ledger;
}
// Text location is verified against exact original UTF-16 offsets. A conservative
// quote/fence guard cannot establish the author of pasted prose.
export function excludedFormationSpan(s,a){
 let fenced=false,offset=0;
 for(const line of s.text.split('\n')){
  const end=offset+line.length, fence=/^\s*(?:\x60{3,}|~{3,})/.test(line);
  if(a.start<=end&&a.end>offset&&(fenced||fence||/^\s*>/.test(line)))return true;
  if(fence)fenced=!fenced;
  if(offset>=a.end)break;
  offset=end+1;
 }
 return false;
}
function evidenceIndex(evidence){
 const records=new Map(evidence.map(e=>[e.evidence_id,e])),bySegments=new Map();
 return {records,bySegments};
}
function checkEvidence(payload,recordedAt,index,personRef,sources=null){
 const {records,bySegments}=index;
 for(const a of payload.evidence_anchors){
  const e=records.get(a.evidence_id);
  if(e&&!bySegments.has(a.evidence_id))bySegments.set(a.evidence_id,segments(e));
  const {evidence,segment}=verifyAnchor(a,records,bySegments);
  if(supportClass(evidence)!=='direct'||segment.kind==='metadata'||excludedFormationSpan(segment,a)||evidence.authorship.author_ref&&evidence.authorship.author_ref!==personRef)throw Error('Formation requires direct, non-metadata support');
  if(!Number.isFinite(Date.parse(evidence.time.observed_at))||Date.parse(evidence.time.observed_at)>Date.parse(recordedAt))throw Error('Evidence not available at recorded time');
  if(sources&&(!sources.get(evidence.source_id)?.enabled||sources.get(evidence.source_id).person_id!==personRef))throw Error('Formation source scope mismatch');
  if(payload.assertion_type==='observation'){
   const d=observedDate(evidence);
   const date=d&&Number.isFinite(Date.parse(d))?new Date(d).toISOString().slice(0,10):null;
   const t=payload.valid_time;
   if(date===null?(t.precision!=='unknown'):(t.precision!=='day'||t.from!==date||t.basis!=='source_metadata'))throw Error('Observation date must match source metadata');
  }
 }
}
export function verifyFormationEvidence(ledger,evidence){
 validateFormationLedger(ledger);
 const index=evidenceIndex(evidence);
 for(const e of ledger.entries)checkEvidence(e.payload,e.recorded_at,index,ledger.person_ref);
 return ledger;
}
// A replay of identical content is a no-op, even at a later recorded time.
// A correction must be a new payload that explicitly supersedes an active event.
export function appendFormationEvents({ledger,payloads,recordedAt,evidence,sources,dividualRefs=[]}){
 verifyFormationEvidence(ledger,evidence);
 if(!Array.isArray(payloads)||payloads.length>1000||!iso(recordedAt)||!Array.isArray(sources)||!sources.every(s=>validateContract('source',s)))throw Error('Invalid formation batch');
 const sourceMap=registry(sources),index=evidenceIndex(evidence),knownDividuals=new Set(dividualRefs);
 const byId=new Map(ledger.entries.map(e=>[e.event_id,e])),retired=new Set(ledger.entries.flatMap(e=>e.payload.supersedes));
 const entries=[...ledger.entries];let prior=entries.at(-1);
 for(const raw of payloads){
  const payload=checkedPayload(raw),id=eventId(ledger.person_ref,payload);
  if(byId.has(id))continue;
  checkTime(payload,recordedAt);checkSupersedes(payload,byId,retired);
  if(prior&&recordedAt<prior.recorded_at)throw Error('Formation recording time must not go backwards');
  if(payload.dividual_ref!==null&&!knownDividuals.has(payload.dividual_ref))throw Error('Unknown dividual reference');
  checkEvidence(payload,recordedAt,index,ledger.person_ref,sourceMap);
  const previous_id=prior?.entry_id??null;
  const e={entry_id:entryDigest(previous_id,id,recordedAt,payload),previous_id,event_id:id,recorded_at:recordedAt,payload};
  entries.push(e);byId.set(id,e);for(const old of payload.supersedes)retired.add(old);prior=e;
 }
 return entries.length===ledger.entries.length?ledger:{...ledger,entries};
}
// Knowledge-time projection: what PIE knew as of a recording timestamp.
// This is not a historical mental-state reconstruction.
export function projectFormation(ledger,asOf){
 validateFormationLedger(ledger);
 if(!iso(asOf))throw Error('Invalid formation projection time');
 const entries=ledger.entries.filter(e=>e.recorded_at<=asOf);
 const retired=new Set(entries.flatMap(e=>e.payload.supersedes));
 return structuredClone(entries.filter(e=>!retired.has(e.event_id)));
}
