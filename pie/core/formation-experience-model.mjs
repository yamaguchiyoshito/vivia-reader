// M8.7 local-only projections. All private data comes from authenticated history.
import {canonical,hash} from './graph-evidence.mjs';
import {projectFormationReview} from './formation-review.mjs';
import {prioritizeFormationReview} from './formation-review-priority.mjs';
import {currentTrackLinkOverlay} from './formation-link-experience.mjs';
const modes=['retrospective','known_at_cutoff'];
const sorted=xs=>[...new Set(xs)].sort();
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const page=(rows,offset=0,limit=30)=>{
 if(!Number.isSafeInteger(offset)||offset<0||offset>rows.length||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Invalid experience page');
 return {items:rows.slice(offset,offset+limit),total:rows.length,offset,limit};
};
const kindLabels={interest_origin:'関心の起源',objective_origin:'目的の萌芽',formation_gate:'形成条件の成立',objective_change:'目的の分布変化',lineage_relation:'系譜関係',identity_continuity:'同一性',branch_candidate:'分岐',merge_candidate:'融合',profile_link:'現行分人との対応'};
const keyOf=s=>s.axis+':'+s.key;
const labelsOf=p=>new Map(p.signal_catalog.map(s=>[keyOf(s),s.label]));
const label=(labels,k)=>k===null?null:labels.get(k)??k;
const identityRef=(person,track)=>'gi_'+hash(canonical([person,track]));
function prefixes(p,mode){
 if(!modes.includes(mode))throw Error('Invalid experience clock');
 const rows=p.prefixes.map(x=>x[mode]);
 if(rows.at(-1)?.source_cutoff!==p.as_of)rows.push({...p.current,mode,knowledge_cutoff:p.as_of});
 return rows;
}
function currentState(store){
 const rh=store.readFormationHistory({allowStale:true}),gh=store.readFormationGenealogyHistory({allowStale:true});
 const byId=new Map(rh.snapshots.map(r=>[r.snapshot_id,r]));
 const pairs=gh.snapshots.map(g=>{
  const r=byId.get(g.profile.parent_reconstruction_ref);
  if(!r||r.profile.person_ref!==g.profile.person_ref||r.profile.as_of!==g.profile.as_of||r.profile.parent_signals_hash!==g.profile.parent_signals_hash)throw Error('Invalid experience history parents');
  return {r,g};
 });
 let fresh=false;
 if(pairs.length){
  try{
   const current=store.readFormationGenealogyHistory().snapshots.at(-1);
   fresh=current?.snapshot_id===pairs.at(-1).g.snapshot_id;
  }catch(e){
   if(!/^Stale /.test(e.message))throw e;
  }
 }
 return {pairs,fresh};
}
function select(store,id){
 if(!hex(id))throw Error('Invalid experience snapshot');
 const {pairs,fresh}=currentState(store),pair=pairs.find(x=>x.g.snapshot_id===id);
 if(!pair)throw Error('Unknown experience snapshot');
 return {...pair,writable:fresh&&pairs.at(-1).g.snapshot_id===id};
}
export function experienceCatalog(store){
 const {pairs,fresh}=currentState(store);
 return {snapshots:pairs.map(({r,g})=>({snapshot_ref:g.snapshot_id,recorded_at:g.recorded_at,as_of:r.profile.as_of,cutoffs:sorted([...r.profile.prefixes.map(x=>x.source_cutoff),r.profile.as_of])})).reverse(),fresh,latest_ref:pairs.at(-1)?.g.snapshot_id??null};
}
const brief=(t,labels)=>({track_ref:t.track_ref,label:t.label,object_key:t.object_key,units:t.units,first_version_at:t.first_version_at,last_independent_version_at:t.last_independent_version_at,formed:t.formation_candidates.filter(c=>c.stage==='formation_candidate').length,proto:t.formation_candidates.filter(c=>c.stage!=='formation_candidate').length,objectives:t.objectives.length});
function objective(o,labels){return {key:o.key,label:label(labels,o.key),first_version_at:o.first_version_at,last_independent_version_at:o.last_independent_version_at,units:o.units,signal_refs:o.signal_refs}}
function candidate(c,labels){return {candidate_ref:c.candidate_ref,context:label(labels,c.context_key),method:label(labels,c.method_key),stage:c.stage,gates:c.gates,units:c.units,span_days:c.span_days,signal_refs:c.signal_refs}}
function timeline(rows,trackRef,labels){
 let last=null;const out=[];
 for(const prefix of rows){
  const t=prefix.tracks.find(t=>t.track_ref===trackRef);
  const state=t?{observed:true,objectives:sorted(t.objectives.map(o=>label(labels,o.key))),formed:t.formation_candidates.filter(c=>c.stage==='formation_candidate').length,proto:t.formation_candidates.filter(c=>c.stage!=='formation_candidate').length}:{observed:false,objectives:[],formed:0,proto:0};
  const signature=canonical(state);
  if(signature!==last&&(t||last!==null)){out.push({cutoff:prefix.source_cutoff,...state,units:t?.units??0});last=signature}
 }
 return out;
}
function genealogy(p,g,mode,cutoff,track,labels,offset){
 const view=g.views[mode],nodes=new Map(view.nodes.filter(n=>n.source_cutoff<=cutoff).map(n=>[n.node_ref,n]));
 const ids=new Set([identityRef(p.person_ref,track.track_ref),...track.formation_candidates.map(c=>identityRef(p.person_ref,c.candidate_ref))]);
 const edges=view.edges.filter(e=>nodes.has(e.from_node_ref)&&nodes.has(e.to_node_ref)&&(ids.has(e.from_identity_ref)||ids.has(e.to_identity_ref)));
 const endpoint=n=>({node_ref:n.node_ref,identity_ref:n.identity_ref,cutoff:n.source_cutoff,stage:n.stage,object:label(labels,n.object_key),context:label(labels,n.context_key),method:label(labels,n.method_key)});
 const list=edges.map(e=>({edge_ref:e.edge_ref,kind:e.kind,from:endpoint(nodes.get(e.from_node_ref)),to:endpoint(nodes.get(e.to_node_ref)),shared:(e.proof?.shared_keys??[]).map(k=>label(labels,k)),signal_refs:sorted(e.proof?[...e.proof.from.signal_refs,...e.proof.to.signal_refs]:[...nodes.get(e.from_node_ref).signal_refs,...nodes.get(e.to_node_ref).signal_refs])})).sort((a,b)=>a.to.cutoff.localeCompare(b.to.cutoff)||a.edge_ref.localeCompare(b.edge_ref));
 // Relation groups were computed at the snapshot's final cutoff. Do not leak
 // that aggregation into a historical prefix.
 const groups=cutoff===p.as_of?view.relation_groups.filter(x=>ids.has(x.identity_ref)||x.peer_identity_refs.some(i=>ids.has(i))).map(x=>({kind:x.kind,peers:x.peer_identity_refs.length,independent_units:x.independent_endpoint_units})):null;
 const incoming=new Set(view.edges.filter(e=>e.kind!=='trajectory_progression'&&nodes.has(e.from_node_ref)&&nodes.has(e.to_node_ref)).map(e=>e.to_identity_ref));
 return {edges:page(list,offset,20),groups:groups===null?null:{items:groups.slice(0,30),total:groups.length},unknown_ancestry:[...ids].filter(i=>!incoming.has(i)).length};
}
export function experienceView(store,{snapshot_ref,mode,cutoff,track_ref=null,offset=0,query='',edge_offset=0}){
 if(!modes.includes(mode)||typeof query!=='string'||query.length>200)throw Error('Invalid experience filter');
 const {r,g,writable}=select(store,snapshot_ref),p=r.profile,labels=labelsOf(p),rows=prefixes(p,mode);
 const selected=rows.find(x=>x.source_cutoff===cutoff);if(!selected)throw Error('Unknown experience cutoff');
 const tracks=[...selected.tracks].sort((a,b)=>a.label.localeCompare(b.label,'ja')||a.track_ref.localeCompare(b.track_ref));
 const q=query.trim().toLowerCase(),filtered=tracks.filter(t=>!q||t.label.toLowerCase().includes(q)||t.object_key.toLowerCase().includes(q));
 const track=track_ref===null?null:tracks.find(t=>t.track_ref===track_ref);
 if(track_ref!==null&&!track)throw Error('Track not visible at selected cutoff');
 const coverage=p.coverage;
 return {snapshot_ref,mode,cutoff,knowledge_cutoff:selected.knowledge_cutoff,as_of:p.as_of,writable:writable&&mode==='retrospective'&&cutoff===p.as_of,coverage:{...selected.coverage,undated_records:coverage.undated_records,future_version_records:coverage.future_version_records,sources:coverage.sources.map(s=>({source_id:s.source_id,status:s.status,last_success_at:s.last_success_at})),source_coverage_as_of:p.as_of},counts:{tracks:tracks.length,formed:tracks.reduce((n,t)=>n+brief(t,labels).formed,0),proto:tracks.reduce((n,t)=>n+brief(t,labels).proto,0)},tracks:page(filtered.map(t=>brief(t,labels)),offset,30),detail:track?{...brief(track,labels),semantic_overlay:writable&&mode==='retrospective'&&cutoff===p.as_of?currentTrackLinkOverlay(store,p,track):null,signal_refs:track.signal_refs,timeline:timeline(rows.filter(x=>x.source_cutoff<=cutoff),track.track_ref,labels),objectives:{items:track.objectives.slice(0,50).map(o=>objective(o,labels)),total:track.objectives.length},candidates:{items:track.formation_candidates.slice(0,50).map(c=>candidate(c,labels)),total:track.formation_candidates.length},changes:{items:track.change_candidates.slice(0,30).map(c=>({window_days:c.window_days,split_at:c.split_at,divergence:c.divergence,before:c.before.distribution.map(d=>({label:label(labels,d.key),probability:d.probability})),after:c.after.distribution.map(d=>({label:label(labels,d.key),probability:d.probability})),signal_refs:sorted([...c.before.signal_refs,...c.after.signal_refs])})),total:track.change_candidates.length},genealogy:genealogy(p,g.profile,mode,cutoff,track,labels,edge_offset)}:null};
}
export function experienceEvidence(store,{snapshot_ref,signal_refs,offset=0}){
 if(!Array.isArray(signal_refs)||signal_refs.length>100000||signal_refs.some(s=>typeof s!=='string'||!/^fs_[a-f0-9]{64}$/.test(s)))throw Error('Invalid experience evidence references');
 const {r}=select(store,snapshot_ref),catalog=new Map(r.profile.signal_catalog.map(s=>[s.signal_id,s]));
 const rows=sorted(signal_refs).map(id=>{
  const s=catalog.get(id);if(!s)throw Error('Unknown experience signal');
  return {signal_id:id,axis:s.axis,label:s.label,method:s.method,anchor:s.anchor};
 });
 return page(rows,offset,20);
}
function reviewBatch(store,pair){
 const ledger=store.readFormationReviewLedger();
 return {ledger,batch:ledger.batches.find(b=>b.reconstruction_ref===pair.r.snapshot_id&&b.genealogy_ref===pair.g.snapshot_id)??null};
}
export function experienceReviews(store,{snapshot_ref,filter='priority',offset=0}){
 if(!['priority','all','accepted_by_self','rejected','held','revision_requested','needs_revalidation','unreviewed','not_emitted'].includes(filter))throw Error('Invalid experience review filter');
 const pair=select(store,snapshot_ref),{ledger,batch}=reviewBatch(store,pair);
 if(!batch)return {batch_id:null,writable:pair.writable,counts:{},claims:page([],0,20),priority_total:0};
 const projection=projectFormationReview(ledger,batch.batch_id),priority=prioritizeFormationReview(projection,{limit:20});
 const byId=new Map(projection.entries.map(e=>[e.claim_id,e]));
 const rows=filter==='priority'?priority.selected.map(x=>byId.get(x.claim_id)):projection.entries.filter(e=>filter==='all'||e.review_status===filter);
 // Historical decisions stay visible, but only current-batch references can
 // be submitted from this interface. No automatic feedback.
 const claims=rows.map(e=>({claim_id:e.claim_id,revision_id:e.current_claim?.revision_id??null,kind:e.current_claim?.kind??e.latest_review?.claim.kind,kind_label:kindLabels[e.current_claim?.kind??e.latest_review?.claim.kind]??'形成仮説',status:e.review_status,assertion:e.current_claim?.assertion??null,signal_refs:e.current_claim?.signal_refs??[],latest_review:e.latest_review?{status:e.latest_review.status,note:e.latest_review.note,correction:e.latest_review.correction,reviewed_at:e.latest_review.reviewed_at,revision_id:e.latest_review.claim.revision_id}:null,review_of_current_revision:e.review_of_current_revision?{status:e.review_of_current_revision.status,note:e.review_of_current_revision.note,correction:e.review_of_current_revision.correction,reviewed_at:e.review_of_current_revision.reviewed_at}:null}));
 return {batch_id:batch.batch_id,writable:pair.writable,counts:projection.counts,claims:page(claims,offset,20),priority_total:priority.total};
}
export function experiencePrepareReview(store,{snapshot_ref}){
 const pair=select(store,snapshot_ref);if(!pair.writable)throw Error('Historical or stale snapshot is read-only');
 return store.prepareFormationReview();
}
export function experienceSubmitReview(store,{snapshot_ref,request},recordedAt){
 const pair=select(store,snapshot_ref),{batch}=reviewBatch(store,pair);
 if(!pair.writable||!batch||request?.batch_id!==batch.batch_id||request?.decisions?.length!==1)throw Error('Review must target the current exact batch');
 return store.applyFormationReview(request,recordedAt);
}
