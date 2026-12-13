// Cross-record association is a separate hypothesis overlay; never promotes M8 gates.
import {canonical,supportUnits} from './graph-evidence.mjs';
import {prepareFormationReconstruction} from './formation-reconstruction.mjs';
import {LINK_VERSION,digest,equal,sorted,iso,strict,text,signalRef,hex,localKey,signalKey,utcDay,allowedRelation,compileLinkRules,compileLinkProposals} from './formation-link-policy.mjs';

const MODES=['retrospective','known_at_cutoff'];
const MAX_ATTEMPTS=250000,MAX_LINKS=50000;
const order=(a,b)=>a.at-b.at||a.signal.signal_id.localeCompare(b.signal.signal_id);
function lowerBound(rows,day){
 let lo=0,hi=rows.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(utcDay(rows[mid].at)<day)lo=mid+1;else hi=mid}
 return lo;
}
function visibleIndex(prepared,cutoff,knowledge){
 const rows=prepared.rows.filter(r=>r.at!==null&&r.at<=Date.parse(cutoff)&&r.observed<=Date.parse(knowledge));
 const units=supportUnits(rows.map(r=>r.record),prepared.bySegments),byKey=new Map(),all=new Map();
 for(const r of rows)for(const s of [...r.entry.lexical,...r.entry.semantic]){
  const x={signal:s,at:r.at,observed:r.observed,unit:units.get(r.record.evidence_id)};
  all.set(s.signal_id,x);
  if(s.method!=='lexical_rule')continue;
  const k=signalKey(s);if(!byKey.has(k))byKey.set(k,[]);byKey.get(k).push(x);
 }
 for(const rs of byKey.values())rs.sort(order);
 return {rows,units,byKey,all};
}
function endpoint(x){
 return {signal_ref:x.signal.signal_id,signal_key:signalKey(x.signal),evidence_ref:x.signal.anchor.evidence_id,source_version_at:new Date(x.at).toISOString(),observed_at:new Date(x.observed).toISOString(),support_unit_ref:x.unit};
}
function makeEdge(person,scope,kind,a,b,provenance){
 if(a.signal.anchor.evidence_id===b.signal.anchor.evidence_id||utcDay(a.at)>=utcDay(b.at)||!allowedRelation(kind,signalKey(a.signal),signalKey(b.signal)))throw Error('Temporal association requires distinct dated records and compatible roles');
 const from=endpoint(a),to=endpoint(b),independence=from.support_unit_ref===to.support_unit_ref?'shared_or_unresolved_unit':'distinct_support_units';
 // Identity is exact endpoint pair and bridge/proposal origin. Changed
 // explanations or support grouping affect the revision, not identity.
 const link_ref='ftl_'+digest([person,scope,kind,from.signal_ref,to.signal_ref,provenance.type,provenance.bridge_key??null]);
 const body={link_ref,scope_key:scope,kind,from,to,gap_days:utcDay(b.at)-utcDay(a.at),independence,provenance,review_status:'hypothesis',meaning:'association_not_causation_or_formation_confirmation'};
 return {...body,revision_ref:'ftlr_'+digest(body)};
}
function addRuleEdges(prepared,rules,index,add,stats){
 for(const scope of rules.scopes)for(const rule of scope.bridges){
  const from=index.byKey.get(rule.from_key)??[],to=index.byKey.get(rule.to_key)??[];
  for(const b of to){
   const day=utcDay(b.at),start=lowerBound(from,day-rule.max_gap_days),end=lowerBound(from,day);
   // Same UTC day is intentionally not ordered, including day-only excerpts.
   const sameEnd=lowerBound(from,day+1);
   stats.same_day_unordered_pairs+=sameEnd-end;
   for(let i=start;i<end;i++){
    if(++stats.pair_attempts>MAX_ATTEMPTS)throw Error('Temporal link search capacity exceeded; narrow bridges or dates');
    const a=from[i];
    if(a.signal.anchor.evidence_id===b.signal.anchor.evidence_id)continue;
    add(makeEdge(prepared.personRef,scope.key,rule.kind,a,b,{type:'curated_bridge',bridge_key:rule.key,rationale:rule.rationale,max_gap_days:rule.max_gap_days}));
   }
  }
 }
}
function addProposalEdges(prepared,proposals,index,add){
 if(proposals===null)return;
 for(const p of proposals.links){
  const a=index.all.get(p.from_signal_ref),b=index.all.get(p.to_signal_ref);
  if(!a||!b)throw Error('Local semantic link proposal has unavailable or undated endpoint');
  if(Math.max(a.observed,b.observed)>Date.parse(proposals.proposed_at)||Math.max(a.at,b.at)>Date.parse(proposals.proposed_at))throw Error('Semantic link proposed before endpoints were available');
  add(makeEdge(prepared.personRef,p.scope_key,p.kind,a,b,{type:'semantic_proposal',bridge_key:null,rationale:p.explanation,producer:proposals.producer,proposed_at:proposals.proposed_at}));
 }
}
function scopeSummary(scopes,edges){
 return scopes.map(s=>{
  const links=edges.filter(e=>e.scope_key===s.key),endpoints=new Map();
  for(const e of links)for(const x of [e.from,e.to])endpoints.set(x.signal_ref,x);
  const parent=new Map([...endpoints.keys()].map(x=>[x,x]));
  const find=x=>{while(parent.get(x)!==x){parent.set(x,parent.get(parent.get(x)));x=parent.get(x)}return x};
  for(const e of links){const a=find(e.from.signal_ref),b=find(e.to.signal_ref);if(a!==b)parent.set(a<b?b:a,a<b?a:b)}
  const components=new Map();
  for(const x of endpoints.values()){
   const k=find(x.signal_ref);if(!components.has(k))components.set(k,[]);components.get(k).push(x);
  }
  const linkGroups=[...components.values()].map(xs=>({signal_refs:sorted(xs.map(x=>x.signal_ref)),axes:sorted(xs.map(x=>x.signal_key.split(':')[0])),evidence_refs:sorted(xs.map(x=>x.evidence_ref)),independent_units:new Set(xs.map(x=>x.support_unit_ref)).size})).sort((a,b)=>a.signal_refs[0].localeCompare(b.signal_refs[0]));
  return {scope_key:s.key,label:s.label,links:links.length,distinct_unit_links:links.filter(e=>e.independence==='distinct_support_units').length,shared_or_unresolved_links:links.filter(e=>e.independence==='shared_or_unresolved_unit').length,axes:sorted([...endpoints.values()].map(x=>x.signal_key.split(':')[0])),independent_units:new Set([...endpoints.values()].map(x=>x.support_unit_ref)).size,components:linkGroups,meaning:'connected_evidence_hypotheses_not_formation_or_execution_proof'};
 });
}
function buildView(prepared,snapshot,rules,proposals,cutoff,mode){
 const knowledge=mode==='known_at_cutoff'?cutoff:snapshot.as_of;
 const index=visibleIndex(prepared,cutoff,knowledge),edges=new Map(),stats={pair_attempts:0,same_day_unordered_pairs:0};
 const add=e=>{
  const prior=edges.get(e.link_ref);
  if(prior&&!equal(prior,e))throw Error('Conflicting temporal link');
  edges.set(e.link_ref,e);if(edges.size>MAX_LINKS)throw Error('Temporal link capacity exceeded; narrow bridges or dates');
 };
 addRuleEdges(prepared,rules,index,add,stats);
 // Semantic proposals are a present-day interpretation; do not feed them
 // into either historical replay or the known-at-cutoff view.
 const includeProposals=mode==='retrospective'&&cutoff===snapshot.as_of;
 if(includeProposals)addProposalEdges(prepared,proposals,index,add);
 const links=[...edges.values()].sort((a,b)=>a.from.source_version_at.localeCompare(b.from.source_version_at)||a.to.source_version_at.localeCompare(b.to.source_version_at)||a.link_ref.localeCompare(b.link_ref));
 return {mode,source_cutoff:cutoff,knowledge_cutoff:knowledge,coverage:{visible_records:index.rows.length,independent_units:new Set(index.units.values()).size,semantic_proposals_included:includeProposals&&proposals!==null,absence_inference_allowed:false,...stats},links,scopes:scopeSummary(rules.scopes,links)};
}
export function buildFormationTemporalLinks({snapshot,evidence,sources,rules,proposals=null,cutoff=snapshot?.as_of}){
 const prepared=prepareFormationReconstruction({snapshot,evidence,sources});
 if(!iso(cutoff)||cutoff>snapshot.as_of)throw Error('Invalid temporal link cutoff');
 const compiled=compileLinkRules(rules),semantic=compileLinkProposals(proposals,compiled.scopes,snapshot.as_of);
 // Validate imported proposal endpoints against the current visible evidence
 // even when building a historical view; historical views never show them.
 if(semantic!==null&&cutoff!==snapshot.as_of){
  const current=visibleIndex(prepared,snapshot.as_of,snapshot.as_of);
  addProposalEdges(prepared,semantic,current,()=>{});
 }
 const views=Object.fromEntries(MODES.map(mode=>[mode,buildView(prepared,snapshot,compiled,semantic,cutoff,mode)]));
 const refs=new Set(MODES.flatMap(m=>views[m].links.flatMap(e=>[e.from.signal_ref,e.to.signal_ref])));
 const catalog=[...refs].sort().map(id=>prepared.catalog.get(id));
 const profile={schema_version:1,engine_version:LINK_VERSION,privacy:'private',scope:'cross_record_association_hypotheses_not_personality_assessment',person_ref:prepared.personRef,as_of:snapshot.as_of,source_cutoff:cutoff,parent_signals_hash:digest(snapshot),rules_hash:digest(compiled),proposals_hash:semantic===null?null:digest(semantic),coverage:{undated_records:prepared.rows.filter(r=>r.at===null).length,future_version_records:prepared.rows.filter(r=>r.at!==null&&r.at>Date.parse(snapshot.as_of)).length,absence_inference_allowed:false},views,signal_catalog:catalog};
 return validateTemporalLinkProfile(profile);
}
function validateEndpoint(e,catalog,view){
 const s=catalog.get(e?.signal_ref);
 if(!strict(e,['signal_ref','signal_key','evidence_ref','source_version_at','observed_at','support_unit_ref'])||!s||signalKey(s)!==e.signal_key||s.anchor.evidence_id!==e.evidence_ref||!iso(e.source_version_at)||!iso(e.observed_at)||e.source_version_at>view.source_cutoff||e.observed_at>view.knowledge_cutoff||!/^unit_[a-f0-9]{64}$/.test(e.support_unit_ref))throw Error('Invalid temporal link endpoint');
}
function validateView(view,mode,profile,catalog){
 if(!strict(view,['mode','source_cutoff','knowledge_cutoff','coverage','links','scopes'])||view.mode!==mode||view.source_cutoff!==profile.source_cutoff||view.knowledge_cutoff!==(mode==='retrospective'?profile.as_of:profile.source_cutoff)||view.coverage?.absence_inference_allowed!==false||!Array.isArray(view.links)||view.links.length>MAX_LINKS||!Array.isArray(view.scopes))throw Error('Invalid temporal link view');
 const scopes=new Set(view.scopes.map(s=>s.scope_key)),ids=new Set();
 for(const e of view.links){
  if(!strict(e,['link_ref','scope_key','kind','from','to','gap_days','independence','provenance','review_status','meaning','revision_ref'])||!scopes.has(e.scope_key)||ids.has(e.link_ref)||e.review_status!=='hypothesis'||e.meaning!=='association_not_causation_or_formation_confirmation')throw Error('Invalid temporal link');
  validateEndpoint(e.from,catalog,view);validateEndpoint(e.to,catalog,view);
  const {revision_ref,...body}=e,p=e.provenance,from=catalog.get(e.from.signal_ref),to=catalog.get(e.to.signal_ref);
  const gap=utcDay(Date.parse(e.to.source_version_at))-utcDay(Date.parse(e.from.source_version_at));
  if(!allowedRelation(e.kind,e.from.signal_key,e.to.signal_key)||e.from.evidence_ref===e.to.evidence_ref||gap<=0||e.gap_days!==gap||e.independence!==(e.from.support_unit_ref===e.to.support_unit_ref?'shared_or_unresolved_unit':'distinct_support_units')||revision_ref!=='ftlr_'+digest(body)||e.link_ref!=='ftl_'+digest([profile.person_ref,e.scope_key,e.kind,e.from.signal_ref,e.to.signal_ref,p?.type,p?.bridge_key??null]))throw Error('Invalid temporal link identity or time');
  if(p?.type==='curated_bridge'){
   if(!strict(p,['type','bridge_key','rationale','max_gap_days'])||!localKey(p.bridge_key)||!text(p.rationale,2000)||!Number.isSafeInteger(p.max_gap_days)||gap>p.max_gap_days||from.method!=='lexical_rule'||to.method!=='lexical_rule')throw Error('Invalid curated link proof');
  }else if(p?.type==='semantic_proposal'){
   if(mode!=='retrospective'||profile.source_cutoff!==profile.as_of||!view.coverage.semantic_proposals_included||!strict(p,['type','bridge_key','rationale','producer','proposed_at'])||p.bridge_key!==null||!text(p.rationale,4000)||!strict(p.producer,['name','model_version','prompt_version'])||!Object.values(p.producer).every(v=>text(v,240))||!iso(p.proposed_at)||p.proposed_at>profile.as_of||[e.from,e.to].some(x=>x.observed_at>p.proposed_at||x.source_version_at>p.proposed_at))throw Error('Invalid semantic link proof');
  }else throw Error('Unknown temporal link provenance');
  ids.add(e.link_ref);
 }
 if(scopes.size!==view.scopes.length||view.scopes.some(s=>!localKey(s.scope_key)||!text(s.label,240))||!equal(view.scopes,scopeSummary(view.scopes.map(s=>({key:s.scope_key,label:s.label})),view.links)))throw Error('Invalid temporal link scope summary');
 return view;
}
export function validateTemporalLinkProfile(p){
 if(!strict(p,['schema_version','engine_version','privacy','scope','person_ref','as_of','source_cutoff','parent_signals_hash','rules_hash','proposals_hash','coverage','views','signal_catalog'])||p.schema_version!==1||p.engine_version!==LINK_VERSION||p.privacy!=='private'||p.scope!=='cross_record_association_hypotheses_not_personality_assessment'||!text(p.person_ref,240)||!iso(p.as_of)||!iso(p.source_cutoff)||p.source_cutoff>p.as_of||![p.parent_signals_hash,p.rules_hash].every(hex)||p.proposals_hash!==null&&!hex(p.proposals_hash)||p.coverage?.absence_inference_allowed!==false||!strict(p.views,MODES)||!Array.isArray(p.signal_catalog))throw Error('Invalid temporal link profile');
 const catalog=new Map();
 for(const s of p.signal_catalog){
  if(!signalRef(s?.signal_id)||catalog.has(s.signal_id)||s.review_status!=='hypothesis'||!s.anchor||typeof s.anchor.quote!=='string')throw Error('Invalid temporal link signal catalog');
  const {signal_id,...body}=s;
  if(signal_id!=='fs_'+digest([p.person_ref,body]))throw Error('Invalid temporal link signal ID');
  catalog.set(signal_id,s);
 }
 for(const mode of MODES)validateView(p.views[mode],mode,p,catalog);
 const refs=new Set(MODES.flatMap(m=>p.views[m].links.flatMap(e=>[e.from.signal_ref,e.to.signal_ref])));
 if(refs.size!==catalog.size)throw Error('Unexpected temporal link catalog entry');
 return p;
}
export function emptyTemporalLinkHistory(){return {schema_version:1,engine_version:LINK_VERSION,privacy:'private',snapshots:[]}}
export function validateTemporalLinkHistory(h){
 if(!strict(h,['schema_version','engine_version','privacy','snapshots'])||h.schema_version!==1||h.engine_version!==LINK_VERSION||h.privacy!=='private'||!Array.isArray(h.snapshots)||h.snapshots.length>1000)throw Error('Invalid temporal link history');
 let prior=null;
 for(const s of h.snapshots){
  if(!strict(s,['snapshot_id','previous_id','recorded_at','profile'])||!iso(s.recorded_at)||s.previous_id!==(prior?.snapshot_id??null)||s.snapshot_id!==digest([s.previous_id,s.recorded_at,s.profile])||s.recorded_at<s.profile.as_of||prior&&(prior.recorded_at>=s.recorded_at||prior.profile.person_ref!==s.profile.person_ref))throw Error('Invalid temporal link history chain');
  validateTemporalLinkProfile(s.profile);prior=s;
 }
 return h;
}
export function appendTemporalLinkHistory(history,profile,recordedAt){
 validateTemporalLinkHistory(history);validateTemporalLinkProfile(profile);
 if(!iso(recordedAt)||recordedAt<profile.as_of)throw Error('Invalid temporal link record time');
 const prior=history.snapshots.at(-1);
 if(prior&&equal(prior.profile,profile))return history;
 if(history.snapshots.length===1000)throw Error('Temporal link history capacity reached');
 const previous_id=prior?.snapshot_id??null,entry={snapshot_id:digest([previous_id,recordedAt,profile]),previous_id,recorded_at:recordedAt,profile};
 return validateTemporalLinkHistory({...history,snapshots:[...history.snapshots,entry]});
}
