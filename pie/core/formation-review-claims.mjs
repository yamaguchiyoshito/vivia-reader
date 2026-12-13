// Claims are versioned independently of the reconstruction and genealogy snapshots.
import {canonical,hash} from './graph-evidence.mjs';
import {RECONSTRUCTION_VERSION} from './formation-reconstruction.mjs';
import {GENEALOGY_VERSION} from './formation-genealogy.mjs';
import {validateGenealogyView} from './formation-genealogy-graph.mjs';

const digest=x=>hash(canonical(x));
const sorted=xs=>[...new Set(xs)].sort();
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const eq=(a,b)=>canonical(a)===canonical(b);
const strict=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const kinds=new Set(['interest_origin','objective_origin','formation_gate','objective_change','lineage_relation','identity_continuity','branch_candidate','merge_candidate','profile_link']);
const identifier=x=>typeof x==='string'&&x.length>0&&x.length<=300;
const refs=(xs,pattern)=>Array.isArray(xs)&&xs.length>0&&xs.every(x=>typeof x==='string'&&pattern.test(x))&&eq(xs,sorted(xs));
const claimId=(person,kind,target)=>'frc_'+digest([person,kind,target]);
const revisionId=(id,assertion,signalRefs,evidenceRefs)=>'frr_'+digest([id,assertion,signalRefs,evidenceRefs]);

export function validateFormationClaim(c,person){
 if(!strict(c,['claim_id','revision_id','kind','target','assertion','signal_refs','evidence_refs'])||!kinds.has(c.kind)||!Array.isArray(c.target)||!c.target.length||c.target.length>8||!c.target.every(identifier)||!c.assertion||typeof c.assertion!=='object'||Array.isArray(c.assertion)||!refs(c.signal_refs,/^fs_[a-f0-9]{64}$/)||!refs(c.evidence_refs,/^ev_[a-f0-9]{64}$/)||c.claim_id!==claimId(person,c.kind,c.target)||c.revision_id!==revisionId(c.claim_id,c.assertion,c.signal_refs,c.evidence_refs))throw Error('Invalid formation review claim');
 return c;
}
function makeClaim(person,kind,target,assertion,signalRefs,catalog){
 const signal_refs=sorted(signalRefs),signals=signal_refs.map(id=>catalog.get(id));
 if(signals.some(s=>!s||s.review_status!=='hypothesis'||!s.anchor?.evidence_id))throw Error('Formation claim has unresolved signal references');
 const evidence_refs=sorted(signals.map(s=>s.anchor.evidence_id)),claim_id=claimId(person,kind,target);
 return validateFormationClaim({claim_id,revision_id:revisionId(claim_id,assertion,signal_refs,evidence_refs),kind,target,assertion:structuredClone(assertion),signal_refs,evidence_refs},person);
}
function checkedParent(s,version){
 const p=s?.profile;
 if(!p||p.schema_version!==1||p.engine_version!==version||p.privacy!=='private'||!identifier(p.person_ref)||!iso(p.as_of)||!iso(s.recorded_at)||s.recorded_at<p.as_of||!hex(s.snapshot_id)||s.snapshot_id!==digest([s.previous_id,s.recorded_at,p]))throw Error('Invalid formation review parent');
 return p;
}
export function validateFormationReviewBatch(batch){
 if(!strict(batch,['schema_version','privacy','person_ref','reconstruction_ref','genealogy_ref','observed_at','claims','batch_id'])||batch.schema_version!==1||batch.privacy!=='private'||!identifier(batch.person_ref)||!hex(batch.reconstruction_ref)||!hex(batch.genealogy_ref)||!iso(batch.observed_at)||!Array.isArray(batch.claims)||batch.claims.length>50000)throw Error('Invalid formation review batch');
 const {batch_id,...body}=batch;
 if(batch_id!=='frb_'+digest(body))throw Error('Formation review batch digest mismatch');
 const ids=new Set();let last='';
 for(const c of batch.claims){
  validateFormationClaim(c,batch.person_ref);
  if(ids.has(c.claim_id)||c.claim_id<last)throw Error('Duplicate or unordered formation claim');
  ids.add(c.claim_id);last=c.claim_id;
 }
 return batch;
}
function collectTrajectoryClaims(p,add,catalog){
 const current=p.current,earliest=new Map(),changes=new Map();
 const prefixes=[...p.prefixes.map(x=>x.retrospective)];
 if(prefixes.at(-1)?.source_cutoff!==current.source_cutoff)prefixes.push(current);
 const currentCandidates=new Map(current.tracks.flatMap(t=>t.formation_candidates).map(c=>[c.candidate_ref,c]));
 // Origins are bounds on earliest source versions, not dates of mental emergence.
 for(const t of current.tracks){
  const objectSignals=t.signal_refs.filter(id=>{
   const s=catalog.get(id);return s&&s.axis+':'+s.key===t.object_key;
  });
  add('interest_origin',[t.track_ref],{object_key:t.object_key,label:t.label,earliest_version_at:t.first_version_at,meaning:'earliest_available_evidence_not_onset'},objectSignals);
  for(const o of t.objectives)add('objective_origin',[t.track_ref,o.key],{object_key:t.object_key,objective_key:o.key,label:o.label,earliest_version_at:o.first_version_at,meaning:'earliest_available_objective_signal_not_onset'},o.signal_refs);
 }
 for(const prefix of prefixes)for(const t of prefix.tracks){
  for(const c of t.formation_candidates)if(c.stage==='formation_candidate'&&!earliest.has(c.candidate_ref))earliest.set(c.candidate_ref,{t,c,cutoff:prefix.source_cutoff});
  for(const change of t.change_candidates){
   const k=canonical([t.track_ref,change.window_days,change.split_at]);
   changes.set(k,{t,change});
  }
 }
 for(const {t,c,cutoff} of earliest.values())add('formation_gate',[c.candidate_ref],{object_key:t.object_key,context_key:c.context_key,method_key:c.method_key,earliest_evaluated_cutoff:cutoff,meaning:'first_sampled_gate_pass_not_personality_onset',gates:c.gates,policy:p.policy,independent_units:c.units,span_days:c.span_days,current_gate_met:currentCandidates.get(c.candidate_ref)?.stage==='formation_candidate'},c.signal_refs);
 for(const {t,change:c} of changes.values())add('objective_change',[t.track_ref,String(c.window_days),c.split_at],{object_key:t.object_key,window_days:c.window_days,from_exclusive:c.from_exclusive,split_at:c.split_at,to_inclusive:c.to_inclusive,divergence:c.divergence,before:c.before.distribution,after:c.after.distribution,shared_units_excluded:c.shared_units_excluded,meaning:'distribution_change_not_cause_or_replacement'},[...c.before.signal_refs,...c.after.signal_refs]);
}
function collectGenealogyClaims(view,add){
 const edges=new Map(view.edges.map(e=>[e.edge_ref,e]));
 const nodes=new Map(view.nodes.map(n=>[n.node_ref,n]));
 const proofRefs=e=>[...e.proof.from.signal_refs,...e.proof.to.signal_refs];
 for(const e of view.edges){
  if(e.kind==='trajectory_progression')continue;
  const a=nodes.get(e.from_node_ref),b=nodes.get(e.to_node_ref),target=[e.kind,e.from_identity_ref,e.to_identity_ref];
  const assertion={relation_kind:e.kind,from_identity_ref:e.from_identity_ref,to_identity_ref:e.to_identity_ref,from_keys:[a.object_key,a.context_key,a.method_key],to_keys:[b.object_key,b.context_key,b.method_key],proof:e.proof,meaning:'candidate_relation_not_causal_fact'};
  add('lineage_relation',target,assertion,proofRefs(e));
  // Reviewing a relation is independent of deciding whether two key-scoped
  // trajectories represent continuity of the same dividual.
  if(e.kind!=='interest_antecedent_candidate')add('identity_continuity',target,{...assertion,meaning:'possible_same_dividual_across_keys_no_automatic_merge'},proofRefs(e));
 }
 for(const g of view.relation_groups){
  const related=g.edge_refs.map(r=>edges.get(r));
  if(related.some(e=>!e?.proof))throw Error('Invalid review group proof');
  const relations=related.map(e=>({kind:e.kind,from_identity_ref:e.from_identity_ref,to_identity_ref:e.to_identity_ref,proof:e.proof})).sort((a,b)=>canonical(a).localeCompare(canonical(b),'en'));
  add(g.kind,[g.identity_ref],{identity_ref:g.identity_ref,peer_identity_refs:g.peer_identity_refs,independent_endpoint_units:g.independent_endpoint_units,relations,meaning:'candidate_group_not_confirmed_ancestry'},related.flatMap(proofRefs));
 }
}
function collectProfileLinks(p,add,catalog){
 const tracks=new Map(p.current.tracks.map(t=>[t.track_ref,t]));
 const backward=new Map(p.backward.map(b=>[b.dividual_ref,b]));
 for(const r of p.reconciliation){
  if(!r.dividual_ref||!r.forward_track_ref)continue;
  const t=tracks.get(r.forward_track_ref),b=backward.get(r.dividual_ref);
  if(!t||!b)throw Error('Unresolved profile link');
  const evidence=new Set(r.backward_evidence_refs);
  const signals=b.matches.filter(m=>evidence.has(m.evidence_ref)&&m.matched_keys.includes(r.object_key)).flatMap(m=>m.signal_refs);
  const forward=t.signal_refs.filter(id=>r.shared_evidence_refs.includes(catalog.get(id)?.anchor.evidence_id));
  if(!signals.length)continue;
  add('profile_link',[r.dividual_ref,r.forward_track_ref],{dividual_ref:r.dividual_ref,track_ref:r.forward_track_ref,object_key:r.object_key,comparison:r.kind,forward_candidate_refs:r.forward_candidate_refs,convergent_candidate_refs:r.convergent_candidate_refs,meaning:'M5_link_hypothesis_not_profile_acceptance'},[...signals,...forward]);
 }
}
export function batchFromFormation(reconstruction,genealogy){
 const p=checkedParent(reconstruction,RECONSTRUCTION_VERSION),g=checkedParent(genealogy,GENEALOGY_VERSION);
 if(g.person_ref!==p.person_ref||g.as_of!==p.as_of||g.parent_reconstruction_ref!==reconstruction.snapshot_id||g.parent_signals_hash!==p.parent_signals_hash||genealogy.recorded_at<reconstruction.recorded_at||!Array.isArray(p.signal_catalog)||!Array.isArray(p.prefixes)||!Array.isArray(p.current?.tracks))throw Error('Formation review parent mismatch');
 const view=validateGenealogyView(g.views.retrospective);
 if(view.mode!=='retrospective')throw Error('Expected retrospective genealogy');
 const catalog=new Map(p.signal_catalog.map(s=>[s.signal_id,s])),claims=new Map();
 if(catalog.size!==p.signal_catalog.length)throw Error('Duplicate formation signal catalog');
 const add=(kind,target,assertion,signalRefs)=>{
  const c=makeClaim(p.person_ref,kind,target,assertion,signalRefs,catalog);
  const prior=claims.get(c.claim_id);
  if(prior&&!eq(prior,c))throw Error('Conflicting formation claims');
  claims.set(c.claim_id,c);
  if(claims.size>50000)throw Error('Formation review claim capacity exceeded; narrow scope');
 };
 collectTrajectoryClaims(p,add,catalog);
 collectGenealogyClaims(view,add);
 collectProfileLinks(p,add,catalog);
 const body={schema_version:1,privacy:'private',person_ref:p.person_ref,reconstruction_ref:reconstruction.snapshot_id,genealogy_ref:genealogy.snapshot_id,observed_at:genealogy.recorded_at,claims:[...claims.values()].sort((a,b)=>a.claim_id.localeCompare(b.claim_id))};
 return validateFormationReviewBatch({...body,batch_id:'frb_'+digest(body)});
}
