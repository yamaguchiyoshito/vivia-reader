// Prefix reconstruction uses only dated, eligible lexical signals; no current profile.
import {canonical,hash,supportUnits} from './graph-evidence.mjs';
export const DAY_MS=86400000;
export const DEFAULT_POLICY=Object.freeze({minUnits:5,minSpanDays:90,minObjectiveUnits:2,minCommitmentUnits:2,windowDays:[30,90,365],minWindowUnits:2,minDivergence:0.25});
const sorted=xs=>[...new Set(xs)].sort();
const ref=x=>x.signal_id;
const key=x=>x.axis+':'+x.key;
const disjoint=(a,b)=>a.end<=b.start||b.end<=a.start;
const near=(a,b)=>a.segment_id===b.segment_id&&disjoint(a,b)&&Math.max(0,a.start-b.end,b.start-a.end)<=240;
const iso=t=>new Date(t).toISOString();
const digest=x=>hash(canonical(x));

export function formationPolicy(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(DEFAULT_POLICY,k)))throw Error('Invalid formation policy');
 const p={...DEFAULT_POLICY,...input};
 for(const k of ['minUnits','minSpanDays','minObjectiveUnits','minCommitmentUnits','minWindowUnits'])if(!Number.isSafeInteger(p[k])||p[k]<1||p[k]>(k==='minSpanDays'?36500:1000))throw Error('Invalid formation gate');
 if(p.minUnits<3||p.minObjectiveUnits<2||p.minCommitmentUnits<2||p.minWindowUnits<2||!Array.isArray(p.windowDays)||!p.windowDays.length||p.windowDays.length>10||p.windowDays.some(d=>!Number.isSafeInteger(d)||d<1||d>3650)||typeof p.minDivergence!=='number'||!Number.isFinite(p.minDivergence)||p.minDivergence<=0||p.minDivergence>1)throw Error('Invalid formation policy');
 return {...p,windowDays:[...new Set(p.windowDays)].sort((a,b)=>a-b)};
}
function group(xs,fn){
 const m=new Map();for(const x of xs){const k=fn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m;
}
function uniqueSignals(xs){return [...new Map(xs.map(s=>[ref(s),s])).values()]}
function support(rows){
 const byUnit=group(rows,r=>r.unit);
 const dates=[...byUnit.values()].map(rs=>rs.reduce((min,r)=>Math.min(min,r.at),Infinity)).sort((a,b)=>a-b);
 return {units:byUnit.size,distinct_days:sorted(dates.map(t=>iso(t).slice(0,10))).length,first_version_at:dates.length?iso(dates[0]):null,last_independent_version_at:dates.length?iso(dates.at(-1)):null,span_days:dates.length?Math.floor((dates.at(-1)-dates[0])/DAY_MS):0,evidence_refs:sorted(rows.map(r=>r.evidence_ref)),signal_refs:sorted(rows.flatMap(r=>r.signals.map(ref)))};
}
function objectives(rows){
 const indexed=group(rows.flatMap(r=>r.signals.filter(s=>s.axis==='objective').map(s=>({...r,signals:[s],objective:s}))),r=>key(r.objective));
 return [...indexed].map(([k,rs])=>({key:k,label:rs[0].objective.label,...support(rs)})).sort((a,b)=>a.first_version_at.localeCompare(b.first_version_at)||a.key.localeCompare(b.key));
}
function distribution(rows){
 const counts=new Map(),units=new Set();
 for(const [unit,rs] of group(rows,r=>r.unit)){
  const keys=sorted(rs.flatMap(r=>r.signals.filter(s=>s.axis==='objective').map(key)));
  if(!keys.length)continue;units.add(unit);
  // Equal weight per independent unit, even when multiple objectives are mentioned.
  for(const k of keys)counts.set(k,(counts.get(k)??0)+1/keys.length);
 }
 const values=[...counts].map(([k,v])=>({key:k,probability:v/units.size})).sort((a,b)=>a.key.localeCompare(b.key));
 return {units,values};
}
export function jensenShannon(before,after){
 const a=new Map(before.map(x=>[x.key,x.probability])),b=new Map(after.map(x=>[x.key,x.probability]));
 let result=0;
 for(const k of new Set([...a.keys(),...b.keys()])){
  const p=a.get(k)??0,q=b.get(k)??0,m=(p+q)/2;
  if(p>0)result+=0.5*p*Math.log2(p/m);
  if(q>0)result+=0.5*q*Math.log2(q/m);
 }
 return Math.max(0,Math.min(1,result));
}
function windowChanges(rows,cutoff,policy){
 const changes=[];
 const objectiveRows=rows.map(r=>({...r,signals:r.signals.filter(s=>s.axis==='objective')})).filter(r=>r.signals.length);
 for(const days of policy.windowDays){
  const mid=cutoff-days*DAY_MS,start=mid-days*DAY_MS;
  let before=objectiveRows.filter(r=>r.at>start&&r.at<=mid),after=objectiveRows.filter(r=>r.at>mid&&r.at<=cutoff);
  const bUnits=new Set(before.map(r=>r.unit)),aUnits=new Set(after.map(r=>r.unit));
  // A revision or conversation spanning both windows cannot be independent support for a shift.
  const shared=new Set([...bUnits].filter(u=>aUnits.has(u)));
  before=before.filter(r=>!shared.has(r.unit));after=after.filter(r=>!shared.has(r.unit));
  const a=distribution(before),b=distribution(after);
  if(a.units.size<policy.minWindowUnits||b.units.size<policy.minWindowUnits)continue;
  const divergence=jensenShannon(a.values,b.values);
  if(divergence<policy.minDivergence)continue;
  changes.push({kind:'objective_distribution_change_candidate',window_days:days,from_exclusive:iso(start),split_at:iso(mid),to_inclusive:iso(cutoff),divergence:Number(divergence.toFixed(6)),before:{distribution:a.values,...support(before)},after:{distribution:b.values,...support(after)},shared_units_excluded:shared.size,review_status:'hypothesis'});
 }
 return changes;
}
function pairRows(rows){
 const pairs=new Map();
 for(const r of rows){
  const contexts=r.signals.filter(s=>s.axis==='context'),methods=r.signals.filter(s=>s.axis==='method');
  for(const c of contexts)for(const m of methods){
   if(!near(c.anchor,m.anchor))continue;
   const k=canonical([key(c),key(m)]);
   const related=r.signals.filter(s=>s===r.object||s===c||s===m||near(s.anchor,c.anchor)&&near(s.anchor,m.anchor));
   if(!pairs.has(k))pairs.set(k,{context_key:key(c),method_key:key(m),rows:[]});
   pairs.get(k).rows.push({...r,signals:uniqueSignals(related)});
  }
 }
 return [...pairs.values()];
}
function formationCandidates(rows,policy,personRef,objectKey){
 return pairRows(rows).map(p=>{
  const stats=support(p.rows),obj=objectives(p.rows);
  const commitments=support(p.rows.map(r=>({...r,signals:r.signals.filter(s=>s.axis==='commitment')})).filter(r=>r.signals.length));
  const repeated=obj.filter(o=>o.units>=policy.minObjectiveUnits&&o.distinct_days>=2);
  const gates={recurrence:stats.units>=policy.minUnits,span:stats.span_days>=policy.minSpanDays,objective_recurrence:repeated.length>0,commitment:commitments.units>=policy.minCommitmentUnits&&commitments.distinct_days>=2,context_method:true};
  return {candidate_ref:'fc_'+digest([personRef,objectKey,p.context_key,p.method_key]),context_key:p.context_key,method_key:p.method_key,stage:Object.values(gates).every(Boolean)?'formation_candidate':'contextual_practice_candidate',gates,...stats,objectives:obj,commitments,review_status:'hypothesis'};
 }).sort((a,b)=>a.candidate_ref.localeCompare(b.candidate_ref));
}
function objectObservations(entries,units){
 const rows=[];
 for(const x of entries){
  const bySegment=group(x.entry.lexical,s=>s.anchor.segment_id);
  for(const signals of bySegment.values()){
   for(const object of signals.filter(s=>s.axis==='object')){
    const related=signals.filter(s=>s===object||near(object.anchor,s.anchor));
    rows.push({object,at:x.at,unit:units.get(x.record.evidence_id),evidence_ref:x.record.evidence_id,signals:uniqueSignals(related)});
   }
  }
 }
 return rows;
}
// Current rules are frozen for the replay. "known_at_cutoff" excludes evidence
// not ingested then; it does not claim the current extractor existed then.
export function reconstructPrefix(prepared,cutoff,knowledgeCutoff,mode,policy){
 const t=Date.parse(cutoff),knowledge=Date.parse(knowledgeCutoff);
 if(!['retrospective','known_at_cutoff'].includes(mode)||!Number.isFinite(t)||!Number.isFinite(knowledge)||t>knowledge)throw Error('Invalid formation prefix');
 const visible=prepared.rows.filter(x=>x.at!==null&&x.at<=t&&x.observed<=Math.min(knowledge,mode==='known_at_cutoff'?t:knowledge));
 // Recompute the equivalence classes inside this prefix. Future crossposts or
 // revisions must not merge units in an earlier historical slice.
 const units=supportUnits(visible.map(x=>x.record),prepared.bySegments);
 const groups=group(objectObservations(visible,units),r=>key(r.object));
 const tracks=[...groups].map(([object_key,rows])=>({
  track_ref:'ft_'+digest([prepared.personRef,object_key]),object_key,label:rows[0].object.label,stage:'interest_trajectory_hypothesis',...support(rows),
  objectives:objectives(rows),formation_candidates:formationCandidates(rows,policy,prepared.personRef,object_key),change_candidates:windowChanges(rows,t,policy)
 })).sort((a,b)=>a.track_ref.localeCompare(b.track_ref));
 return {source_cutoff:cutoff,knowledge_cutoff:mode==='known_at_cutoff'?cutoff:knowledgeCutoff,mode,coverage:{dated_eligible_records:visible.length,independent_units:new Set(units.values()).size,absence_inference_allowed:false},tracks};
}
