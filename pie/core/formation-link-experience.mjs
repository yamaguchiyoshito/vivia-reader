// Read-only model projections; all writes use the authenticated private store.
import {projectLinkReview,acceptedLinkComponents} from './formation-link-review.mjs';
const filters=['pending','all','accepted_by_self','rejected','held','revision_requested','needs_revalidation','unreviewed'];
function state(store){
 const history=store.readFormationLinkHistory({allowStale:true}),latest=history.snapshots.at(-1);
 let fresh=false;
 if(latest){try{fresh=store.readFormationLinkHistory().snapshots.at(-1)?.snapshot_id===latest.snapshot_id}catch(e){if(!/^Stale /.test(e.message))throw e}}
 return {history,latest,fresh};
}
function rowOf(entry,catalog,labels){
 const e=entry.link;
 const endpoint=x=>{const s=catalog.get(x.signal_ref);if(!s)throw Error('Unresolved link anchor');return {...x,label:s.label,axis:s.axis,anchor:s.anchor}};
 return {link_ref:e.link_ref,revision_ref:e.revision_ref,scope_key:e.scope_key,scope_label:labels.get(e.scope_key)??e.scope_key,kind:e.kind,gap_days:e.gap_days,from:endpoint(e.from),to:endpoint(e.to),independence:e.independence,provenance:e.provenance,status:entry.status,latest_review:entry.latest_review,review_of_current_revision:entry.review_of_current_revision};
}
function getCatalog(s,mode){
 return {catalog:new Map(s.profile.signal_catalog.map(x=>[x.signal_id,x])),labels:new Map(s.profile.views[mode].scopes.map(x=>[x.scope_key,x.label]))};
}
export function experienceLinkCatalog(store){
 const {history,latest,fresh}=state(store);
 return {snapshots:history.snapshots.map(s=>({snapshot_ref:s.snapshot_id,recorded_at:s.recorded_at,source_cutoff:s.profile.source_cutoff,as_of:s.profile.as_of})).reverse(),latest_ref:latest?.snapshot_id??null,fresh};
}
export function experienceLinkView(store,{snapshot_ref,mode='retrospective',filter='pending',scope_key=null,offset=0}){
 if(!filters.includes(filter)||!['retrospective','known_at_cutoff'].includes(mode)||!Number.isSafeInteger(offset)||offset<0||scope_key!==null&&typeof scope_key!=='string')throw Error('Invalid temporal link view filter');
 const {history,latest,fresh}=state(store),s=history.snapshots.find(s=>s.snapshot_id===snapshot_ref);
 if(!s)throw Error('Unknown temporal link snapshot');
 const projection=projectLinkReview(store.readFormationLinkReviewLedger(),history,snapshot_ref,{mode}),{catalog,labels}=getCatalog(s,mode);
 if(scope_key!==null&&!labels.has(scope_key))throw Error('Unknown temporal link scope');
 const all=projection.entries.filter(e=>scope_key===null||e.scope_key===scope_key);
 const selected=all.filter(e=>filter==='all'||filter==='pending'&&['needs_revalidation','unreviewed'].includes(e.status)||e.status===filter);
 selected.sort((a,b)=>Number(b.status==='needs_revalidation')-Number(a.status==='needs_revalidation')||a.link.to.source_version_at.localeCompare(b.link.to.source_version_at)||a.link_ref.localeCompare(b.link_ref));
 if(offset>selected.length)throw Error('Invalid temporal link page');
 const components=acceptedLinkComponents(projection).filter(c=>scope_key===null||c.scope_key===scope_key);
 return {snapshot_ref,mode,source_cutoff:s.profile.source_cutoff,review_through:projection.review_through,fresh,writable:fresh&&latest.snapshot_id===snapshot_ref&&mode==='retrospective'&&s.profile.source_cutoff===s.profile.as_of,scopes:[...labels].map(([key,label])=>({key,label})),counts:projection.counts,coverage:s.profile.views[mode].coverage,not_emitted_count:projection.not_emitted.length,components:{total:components.length,items:components.slice(0,20)},rows:{offset,limit:20,total:selected.length,items:selected.slice(offset,offset+20).map(e=>rowOf(e,catalog,labels))}};
}
export function experienceSubmitLinkReview(store,submission,recordedAt){
 return store.applyFormationLinkReview(submission,recordedAt);
}
// Attach only a fresh current overlay with exactly the same signal parent and
// cutoff. Seed each component by an exact shared anchor, never by a label or ID guess.
export function currentTrackLinkOverlay(store,profile,track){
 const {history,latest,fresh}=state(store);
 if(!fresh||!latest||latest.profile.parent_signals_hash!==profile.parent_signals_hash||latest.profile.person_ref!==profile.person_ref||latest.profile.source_cutoff!==profile.as_of||latest.profile.as_of!==profile.as_of)return null;
 const projection=projectLinkReview(store.readFormationLinkReviewLedger(),history,latest.snapshot_id),seed=new Set(track.signal_refs);
 const components=acceptedLinkComponents(projection).filter(c=>c.signal_refs.some(id=>seed.has(id)));
 const ids=new Set(components.flatMap(c=>c.link_refs)),{catalog,labels}=getCatalog(latest,'retrospective');
 const links=projection.entries.filter(e=>ids.has(e.link_ref));
 return {snapshot_ref:latest.snapshot_id,recorded_at:latest.recorded_at,components:components.length,accepted_links:links.length,distinct_unit_links:links.filter(e=>e.link.independence==='distinct_support_units').length,shared_or_unresolved_links:links.filter(e=>e.link.independence==='shared_or_unresolved_unit').length,items:links.slice(0,20).map(e=>rowOf(e,catalog,labels))};
}
