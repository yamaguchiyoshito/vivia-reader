// Prioritize only unresolved current revisions; never auto-accept or requeue a hold.
const impact=Object.freeze({formation_gate:8,identity_continuity:7,profile_link:7,branch_candidate:6,merge_candidate:6,interest_origin:5,objective_origin:5,objective_change:4,lineage_relation:3});
export function prioritizeFormationReview(projection,{limit=20}={}){
 if(!Number.isSafeInteger(limit)||limit<1||limit>500||!Array.isArray(projection?.entries))throw Error('Invalid formation review queue limit');
 const rows=projection.entries.filter(e=>e.observation_status==='emitted'&&['needs_revalidation','unreviewed'].includes(e.review_status)).map(e=>{
  const c=e.current_claim;
  if(!c||!Object.hasOwn(impact,c.kind)||!Array.isArray(c.evidence_refs))throw Error('Invalid formation review queue entry');
  const changed=e.review_status==='needs_revalidation';
  return {claim_id:c.claim_id,revision_id:c.revision_id,kind:c.kind,status:e.review_status,priority:[changed?1:0,impact[c.kind],Math.min(10,c.evidence_refs.length)],reason:changed?'previously_reviewed_claim_changed':'unreviewed_current_claim'};
 }).sort((a,b)=>b.priority[0]-a.priority[0]||b.priority[1]-a.priority[1]||b.priority[2]-a.priority[2]||a.claim_id.localeCompare(b.claim_id));
 return {policy:'changed_claim_then_kind_impact_then_bounded_support_v1',limit,total:rows.length,selected:rows.slice(0,limit),deferred:Math.max(0,rows.length-limit)};
}
