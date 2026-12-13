// Reconstruct dated observations, never the unobserved mental state.
// Earliest dated evidence per independent support unit; missing coverage is not dormancy.
export function deriveTimeline(events,asOf,{gapDays=90,coverageSufficient=false}={}){
 const day=86400000,now=Date.parse(asOf);
 if(!Number.isFinite(now)||!Number.isInteger(gapDays)||gapDays<1||gapDays>3650||typeof coverageSufficient!=='boolean'||!Array.isArray(events))throw Error('Invalid timeline inputs');
 const unitMap=new Map(),undated=new Set();
 for(const e of events){
  if(typeof e?.unit_ref!=='string'||!e.unit_ref||typeof e.evidence_ref!=='string'||!e.evidence_ref)throw Error('Invalid temporal event');
  if(e.source_at===null){undated.add(e.unit_ref);continue}
  const t=Date.parse(e.source_at);
  if(!Number.isFinite(t))throw Error('Invalid source timestamp');
  if(t>now)continue;
  const old=unitMap.get(e.unit_ref);
  if(!old||t<old.t||t===old.t&&e.evidence_ref<old.evidence_ref)unitMap.set(e.unit_ref,{t,unit_ref:e.unit_ref,evidence_ref:e.evidence_ref});
 }
 const ordered=[...unitMap.values()].sort((a,b)=>a.t-b.t||a.unit_ref.localeCompare(b.unit_ref));
 const days=xs=>new Set(xs.map(e=>new Date(e.t).toISOString().slice(0,10))).size;
 const changes=ordered.map((e,i)=>({kind:i===0?'first_dated_evidence':e.t-ordered[i-1].t>=gapDays*day?'renewed_evidence_after_gap':'recurrence',source_at:new Date(e.t).toISOString(),unit_ref:e.unit_ref,evidence_ref:e.evidence_ref,gap_days:i===0?null:Math.floor((e.t-ordered[i-1].t)/day)}));
 const recent=ordered.filter(e=>now-e.t<gapDays*day);
 const last=ordered.at(-1),age=last?Math.floor((now-last.t)/day):null;
 let state='unknown_coverage';
 if(recent.length>=3&&days(recent)>=2)state='active_candidate';
 else if(recent.length)state=ordered.length===1?'seed':'exploring_candidate';
 else if(last&&age>=gapDays&&coverageSufficient)state='dormant_candidate';
 const undatedOnly=[...undated].filter(u=>!unitMap.has(u)).length;
 return {state,first_source_at:ordered.length?new Date(ordered[0].t).toISOString():null,last_source_at:last?new Date(last.t).toISOString():null,dated_support_units:ordered.length,undated_support_units:undatedOnly,recent_support_units:recent.length,distinct_recent_days:days(recent),days_since_last_evidence:age,coverage_sufficient_for_absence:coverageSufficient,events:changes};
}
