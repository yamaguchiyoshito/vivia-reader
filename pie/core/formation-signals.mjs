// M8.2: evidence-bound seven-axis hypotheses, local rule/proposal extraction.
// No network. Cache entries are derived from authenticated local store snapshots.
import {hash,canonical,segments,verifyAnchor,anchor,supportClass,supportUnits} from './graph-evidence.mjs';
import {excludedFormationSpan} from './formation-ledger.mjs';
import {registry,MemoryEvidenceStore} from './evidence.mjs';
import {validateContract} from './validate.mjs';

export const SIGNAL_VERSION='pie-formation-signals-v1';
export const AXES=Object.freeze(['object','question','objective','method','value','context','commitment']);
const eq=(a,b)=>canonical(a)===canonical(b);
const strict=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const str=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const keyOk=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,79}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const kind=x=>AXES.includes(x.axis)&&keyOk(x.key)&&str(x.label,240);
const labelKey=x=>x.axis+':'+x.key;
const digest=x=>hash(canonical(x));
const order=(a,b)=>canonical(a).localeCompare(canonical(b),'en');
const anchorKey=a=>canonical([a.evidence_id,a.segment_id,a.start,a.end]);

export function formationCorpusHash(evidence){
 return digest(evidence.map(e=>[e.evidence_id,e.time.observed_at]).sort(order));
}
function compileRules(rules){
 if(!strict(rules,['schema_version','rules'])||rules.schema_version!==1||!Array.isArray(rules.rules)||rules.rules.length>500)throw Error('Invalid formation signal rules');
 const labels=new Map(),aliases=new Set();
 const rows=rules.rules.map(r=>{
  if(!strict(r,['axis','key','label','aliases'])||!kind(r)||!Array.isArray(r.aliases)||!r.aliases.length||r.aliases.length>30||r.aliases.some(a=>!str(a,120)||a.trim().length<2||a!==a.trim()))throw Error('Invalid formation signal rule');
  const k=labelKey(r);if(labels.has(k))throw Error('Duplicate formation signal key');labels.set(k,r.label);
  for(const a of r.aliases){const k=canonical([r.axis,a.toLowerCase()]);if(aliases.has(k))throw Error('Ambiguous formation alias');aliases.add(k)}
  return {...r,aliases:[...r.aliases].sort()};
 }).sort(order);
 return {rows,labels,hash:digest(rows)};
}
// The current body may have been added in a revision long after creation.
// The newest source metadata date is only a conservative version bound, not an
// assertion that the referenced interest or intention emerged on that date.
export function formationSourceTime(e){
 const fields=['created_at','published_at','modified_at'];
 const raw=Object.fromEntries(fields.map(k=>[k,e.time[k]??null]));
 const dates=Object.values(raw).filter(x=>x!==null);
 const valid=dates.every(x=>Number.isFinite(Date.parse(x)));
 const bound=valid&&dates.length?new Date(Math.max(...dates.map(Date.parse))).toISOString():null;
 return {...raw,observed_at:new Date(e.time.observed_at).toISOString(),version_bound_at:bound,basis:bound?'source_version_metadata':'unknown'};
}
function eligibleRecord(e,sourceMap,personRef,asOf){
 const s=sourceMap.get(e.source_id);
 return s?.enabled&&s.person_id===personRef&&supportClass(e)==='direct'&&(!e.authorship.author_ref||e.authorship.author_ref===personRef)&&Date.parse(e.time.observed_at)<=Date.parse(asOf);
}
function checkAnchor(a,records,bySegments){
 if(!strict(a,['evidence_id','segment_id','start','end','quote']))throw Error('Invalid signal anchor fields');
 const {segment}=verifyAnchor(a,records,bySegments);
 if(segment.kind==='metadata'||excludedFormationSpan(segment,a))throw Error('Signal anchor must be non-metadata and outside quote/code regions');
 return a;
}
function signal(personRef,row){
 const body={...row,review_status:'hypothesis'};
 return {signal_id:'fs_'+digest([personRef,body]),...body};
}
function importProposals(proposals,labels,records,bySegments,personRef){
 const grouped=new Map();
 if(proposals===null)return grouped;
 if(!strict(proposals,['schema_version','producer','signals'])||proposals.schema_version!==1||!strict(proposals.producer,['name','model_version','prompt_version'])||!Object.values(proposals.producer).every(x=>str(x,240))||!Array.isArray(proposals.signals)||proposals.signals.length>100000)throw Error('Invalid formation signal proposals');
 for(const r of proposals.signals){
  if(!strict(r,['axis','key','label','anchor','explanation'])||!kind(r)||!str(r.explanation,4000))throw Error('Invalid semantic formation signal');
  const a=checkAnchor(r.anchor,records,bySegments);
  const k=labelKey(r);if(labels.has(k)&&labels.get(k)!==r.label)throw Error('Inconsistent signal label');labels.set(k,r.label);
  const row=signal(personRef,{axis:r.axis,key:r.key,label:r.label,anchor:a,method:'semantic_proposal',explanation:r.explanation,producer:structuredClone(proposals.producer)});
  const list=grouped.get(a.evidence_id)??[];list.push(row);grouped.set(a.evidence_id,list);
 }
 for(const [id,list] of grouped)grouped.set(id,uniqueSignals(list));
 return grouped;
}
function uniqueSignals(rows){
 return [...new Map(rows.map(r=>[r.signal_id,r])).values()].sort((a,b)=>a.signal_id.localeCompare(b.signal_id));
}
function matches(text,alias){
 const pattern=alias.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'),ascii=/^[a-zA-Z0-9_-]+$/.test(alias);
 const re=new RegExp(pattern,'giu'),out=[];
 for(const m of text.matchAll(re)){
  const start=m.index,end=start+m[0].length;
  if(ascii&&(/[A-Za-z0-9_]/.test(text[start-1]??'')||/[A-Za-z0-9_]/.test(text[end]??'')))continue;
  out.push([start,end]);if(out.length>2000)throw Error('Formation match limit exceeded');
 }
 return out;
}
function lexical(e,segs,rules,personRef){
 const rows=[];
 for(const s of segs){
  if(s.kind==='metadata')continue;
  for(const r of rules)for(const alias of r.aliases)for(const [start,end] of matches(s.text,alias)){
   const a=anchor(e,s,start,end);
   if(excludedFormationSpan(s,a))continue;
   rows.push(signal(personRef,{axis:r.axis,key:r.key,label:r.label,anchor:a,method:'lexical_rule',explanation:null,producer:null}));
   if(rows.length>10000)throw Error('Formation signals per revision limit exceeded');
  }
 }
 return uniqueSignals(rows);
}
function verifyCachedLexical(entry,personRef,records,bySegments,rules){
 if(!Array.isArray(entry.lexical)||entry.lexical.length>10000)throw Error('Invalid lexical cache');
 const ruleMap=new Map(rules.map(r=>[labelKey(r),r]));
 for(const row of entry.lexical){
  if(!strict(row,['signal_id','axis','key','label','anchor','method','explanation','producer','review_status'])||row.method!=='lexical_rule'||row.explanation!==null||row.producer!==null||row.review_status!=='hypothesis'||!kind(row)||row.anchor?.evidence_id!==entry.evidence_ref)throw Error('Invalid cached signal');
  checkAnchor(row.anchor,records,bySegments);
  const r=ruleMap.get(labelKey(row)),quote=row.anchor.quote;
  if(!r||r.label!==row.label||!r.aliases.some(a=>a.toLowerCase()===quote.toLowerCase()))throw Error('Cached signal does not match rule');
  const {signal_id,review_status,...body}=row;
  if(signal_id!==signal(personRef,body).signal_id)throw Error('Invalid cached signal ID');
 }
 if(!eq(entry.lexical,uniqueSignals(entry.lexical)))throw Error('Invalid cached signal order');
 return entry.lexical;
}
export function validateFormationSignalSnapshot(s){
 if(!strict(s,['schema_version','engine_version','privacy','person_ref','as_of','corpus_hash','source_registry_hash','rules_hash','entries','coverage'])||s.schema_version!==1||s.engine_version!==SIGNAL_VERSION||s.privacy!=='private'||!str(s.person_ref,240)||!iso(s.as_of)||![s.corpus_hash,s.source_registry_hash,s.rules_hash].every(hex)||!Array.isArray(s.entries)||!s.coverage||typeof s.coverage!=='object')throw Error('Invalid formation signal snapshot');
 const ids=new Set();
 for(const e of s.entries){
  if(!strict(e,['evidence_ref','lexical_key','analysis_key','source_time','support_unit_ref','lexical','semantic'])||!/^ev_[a-f0-9]{64}$/.test(e.evidence_ref)||ids.has(e.evidence_ref)||!hex(e.lexical_key)||!hex(e.analysis_key)||!/^unit_[a-f0-9]{64}$/.test(e.support_unit_ref)||!Array.isArray(e.lexical)||!Array.isArray(e.semantic))throw Error('Invalid formation signal entry');
  ids.add(e.evidence_ref);
 }
 return s;
}
export function buildFormationSignals({evidence,sources,rules,proposals=null,previous=null,asOf}){
 if(!iso(asOf)||!Array.isArray(evidence)||!Array.isArray(sources)||!sources.every(s=>validateContract('source',s)))throw Error('Invalid formation signal input');
 const sourceMap=registry(sources),people=[...new Set(sources.filter(s=>s.enabled).map(s=>s.person_id))];
 if(people.length!==1)throw Error('Exactly one enabled person required');
 const personRef=people[0],store=new MemoryEvidenceStore(e=>validateContract('evidence',e));
 for(const e of evidence)store.put(e);
 const all=store.all().sort((a,b)=>a.evidence_id.localeCompare(b.evidence_id));
 const direct=all.filter(e=>eligibleRecord(e,sourceMap,personRef,asOf));
 const records=new Map(direct.map(e=>[e.evidence_id,e])),bySegments=new Map(direct.map(e=>[e.evidence_id,segments(e)]));
 const unitMap=supportUnits(direct,bySegments),compiled=compileRules(rules);
 const semantic=importProposals(proposals,compiled.labels,records,bySegments,personRef);
 const old=new Map();
 if(previous!==null){
  validateFormationSignalSnapshot(previous);
  if(previous.person_ref!==personRef)throw Error('Formation signal cache scope mismatch');
  for(const e of previous.entries)old.set(e.evidence_ref,e);
 }
 let hits=0,misses=0,signals=0,undated=0;
 const entries=direct.map(e=>{
  const lexical_key=digest([SIGNAL_VERSION,personRef,e.evidence_id,e.revision_id,e.content.hash,compiled.hash]);
  const cached=old.get(e.evidence_id);
  const reuse=cached?.lexical_key===lexical_key;
  const lex=reuse?verifyCachedLexical(cached,personRef,records,bySegments,compiled.rows):lexical(e,bySegments.get(e.evidence_id),compiled.rows,personRef);
  if(reuse)hits++;else misses++;
  const sem=semantic.get(e.evidence_id)??[];
  const source_time=formationSourceTime(e);
  if(!source_time.version_bound_at)undated++;
  signals+=lex.length+sem.length;
  return {evidence_ref:e.evidence_id,lexical_key,analysis_key:digest([lexical_key,sem]),source_time,support_unit_ref:unitMap.get(e.evidence_id),lexical:lex,semantic:sem};
 });
 const snapshot={schema_version:1,engine_version:SIGNAL_VERSION,privacy:'private',person_ref:personRef,as_of:asOf,corpus_hash:formationCorpusHash(all),source_registry_hash:digest([...sourceMap.values()].sort(order)),rules_hash:compiled.hash,entries,coverage:{records:all.length,eligible_records:direct.length,excluded_or_unavailable:all.length-direct.length,undated_records:undated,independent_units:new Set(entries.map(e=>e.support_unit_ref)).size}};
 validateFormationSignalSnapshot(snapshot);
 return {snapshot,stats:{records:all.length,eligible_records:direct.length,signals,cache_hits:hits,cache_misses:misses,undated_records:undated}};
}
