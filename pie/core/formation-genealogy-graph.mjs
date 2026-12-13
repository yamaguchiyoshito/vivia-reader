// Time-directed genealogy candidates. IDs are scoped to keys, not labels or inferred causes.
import {canonical,hash,supportUnits} from './graph-evidence.mjs';
const digest=x=>hash(canonical(x));
const sorted=xs=>[...new Set(xs)].sort();
const key=s=>s.axis+':'+s.key;
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const identityId=(person,ref)=>'gi_'+digest([person,ref]);
const nodeId=(identity,at)=>'gn_'+digest([identity,at]);
const edgeId=(kind,from,to)=>'ge_'+digest([kind,from,to]);
const groupId=(kind,identity)=>'gg_'+digest([kind,identity]);
const disjoint=(a,b)=>a.end<=b.start||b.end<=a.start;
const near=(a,b)=>a.segment_id===b.segment_id&&disjoint(a,b)&&Math.max(0,a.start-b.end,b.start-a.end)<=240;
function group(xs,fn){
 const m=new Map();for(const x of xs){const k=fn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m;
}
function visibleRows(prepared,sourceCutoff,knowledgeCutoff){
 const t=Date.parse(sourceCutoff),k=Date.parse(knowledgeCutoff);
 return prepared.rows.filter(r=>r.at!==null&&r.at<=t&&r.observed<=k);
}
function checkedRefs(candidate,prepared,visible){
 if(!Array.isArray(candidate.signal_refs)||!candidate.signal_refs.length||!Array.isArray(candidate.evidence_refs))throw Error('Missing genealogy candidate provenance');
 const refs=sorted(candidate.signal_refs),signals=refs.map(id=>prepared.catalog.get(id));
 if(signals.some(s=>!s||s.method!=='lexical_rule'||!visible.has(s.anchor.evidence_id)))throw Error('Non-prefix genealogy support');
 const evidence=sorted(signals.map(s=>s.anchor.evidence_id));
 if(canonical(evidence)!==canonical(sorted(candidate.evidence_refs)))throw Error('Genealogy evidence mismatch');
 return {signal_refs:refs,evidence_refs:evidence};
}
function prefixNodes(prefix,prepared){
 if(!prefix||!iso(prefix.source_cutoff)||!iso(prefix.knowledge_cutoff)||!Array.isArray(prefix.tracks)||prefix.source_cutoff>prefix.knowledge_cutoff)throw Error('Invalid genealogy prefix');
 const visible=new Set(visibleRows(prepared,prefix.source_cutoff,prefix.knowledge_cutoff).map(r=>r.record.evidence_id));
 const rows=[],ids=new Set();
 const add=(ref,data,source)=>{
  const identity_ref=identityId(prepared.personRef,ref);
  if(ids.has(identity_ref))throw Error('Duplicate genealogy identity in prefix');ids.add(identity_ref);
  rows.push({identity_ref,trajectory_ref:ref,node_ref:nodeId(identity_ref,prefix.source_cutoff),source_cutoff:prefix.source_cutoff,knowledge_cutoff:prefix.knowledge_cutoff,...data,...checkedRefs(source,prepared,visible),review_status:'hypothesis'});
 };
 for(const track of prefix.tracks){
  if(track.track_ref!=='ft_'+digest([prepared.personRef,track.object_key])||!Array.isArray(track.formation_candidates))throw Error('Invalid interest trajectory identity');
  const objectSignals=track.signal_refs.map(id=>prepared.catalog.get(id)).filter(s=>s&&key(s)===track.object_key);
  add(track.track_ref,{stage:'interest_seed',object_key:track.object_key,context_key:null,method_key:null,objective_keys:[]},{signal_refs:objectSignals.map(s=>s.signal_id),evidence_refs:sorted(objectSignals.map(s=>s.anchor.evidence_id))});
  for(const c of track.formation_candidates){
   if(c.candidate_ref!=='fc_'+digest([prepared.personRef,track.object_key,c.context_key,c.method_key])||!['contextual_practice_candidate','formation_candidate'].includes(c.stage)||!Array.isArray(c.objectives))throw Error('Invalid practice trajectory identity');
   add(c.candidate_ref,{stage:c.stage==='formation_candidate'?'formation_candidate':'proto_dividual_candidate',object_key:track.object_key,context_key:c.context_key,method_key:c.method_key,objective_keys:sorted(c.objectives.map(o=>o.key))},c);
  }
 }
 return rows.sort((a,b)=>a.identity_ref.localeCompare(b.identity_ref));
}
function signature(n){return canonical([n.stage,n.objective_keys])}
function memberRows(current){
 const byEvidence=new Map();
 for(const n of current)for(const e of n.evidence_refs){
  if(!byEvidence.has(e))byEvidence.set(e,new Set());byEvidence.get(e).add(n.identity_ref);
 }
 return [...byEvidence].sort(([a],[b])=>a.localeCompare(b)).map(([evidence_ref,ids])=>({evidence_ref,identity_refs:sorted(ids)}));
}
function relationOptions(from,to){
 if(from.identity_ref===to.identity_ref||to.stage==='interest_seed')return [];
 if(from.stage==='interest_seed')return from.object_key===to.object_key?[{kind:'interest_antecedent_candidate',shared_keys:[from.object_key]}]:[];
 const method=from.method_key===to.method_key,context=from.context_key===to.context_key,object=from.object_key===to.object_key;
 const objectives=from.objective_keys.filter(k=>to.objective_keys.includes(k)),out=[];
 if(method&&context&&!object)out.push({kind:'cross_object_continuity_candidate',shared_keys:sorted([from.method_key,from.context_key])});
 if(method&&!context)for(const o of objectives)out.push({kind:'context_transfer_candidate',shared_keys:sorted([from.method_key,o])});
 if(!method&&context&&object)for(const o of objectives)out.push({kind:'method_transition_candidate',shared_keys:sorted([from.context_key,from.object_key,o])});
 return out;
}
function selectSignals(signals,required){
 const selected=[];
 for(const k of required){
  const s=signals.find(s=>key(s)===k&&selected.every(x=>near(s.anchor,x.anchor)));
  if(!s)return null;selected.push(s);
 }
 return selected;
}
function proofOptions(node,shared,prepared,byEvidence){
 const required=sorted([node.object_key,...(node.stage==='interest_seed'?[]:[node.context_key,node.method_key]),...shared]);
 const grouped=group(node.signal_refs.map(id=>prepared.catalog.get(id)),s=>canonical([s.anchor.evidence_id,s.anchor.segment_id]));
 const out=[];
 for(const ss of grouped.values()){
  const selected=selectSignals(ss,required);if(!selected)continue;
  const e=ss[0].anchor.evidence_id,row=byEvidence.get(e);
  if(!row||row.at===null||row.at>Date.parse(node.source_cutoff)||row.observed>Date.parse(node.knowledge_cutoff))throw Error('Genealogy proof outside prefix');
  out.push({evidence_ref:e,source_version_at:new Date(row.at).toISOString(),signal_refs:sorted(selected.map(s=>s.signal_id))});
 }
 return out.sort((a,b)=>a.source_version_at.localeCompare(b.source_version_at)||a.evidence_ref.localeCompare(b.evidence_ref));
}
function relationProof(from,to,option,prepared,byEvidence,units){
 const a=proofOptions(from,option.shared_keys,prepared,byEvidence),b=proofOptions(to,option.shared_keys,prepared,byEvidence);
 for(const y of b){
  // The later support must first be available in source time after the earlier
  // node's cutoff. Equal-time co-occurrence cannot determine direction.
  if(y.source_version_at<=from.source_cutoff)continue;
  for(const x of a){
   const u=units.get(x.evidence_ref),v=units.get(y.evidence_ref);
   if(!u||!v||u===v||x.source_version_at>=y.source_version_at)continue;
   return {shared_keys:option.shared_keys,from:{...x,support_unit_ref:u},to:{...y,support_unit_ref:v}};
  }
 }
 return null;
}
function lineageEdges(first,versions,prepared){
 const byEvidence=new Map(prepared.rows.map(r=>[r.record.evidence_id,r])),index=new Map(),unitsByCutoff=new Map(),edges=[];
 // Index only candidate-related keys. Repeated stages retain the same identity.
 for(const n of versions)for(const k of sorted([n.object_key,n.context_key,n.method_key].filter(Boolean))){
  if(!index.has(k))index.set(k,[]);index.get(k).push(n);
 }
 for(const to of first){
  if(to.stage==='interest_seed')continue;
  const possible=[...new Map([to.object_key,to.context_key,to.method_key].flatMap(k=>index.get(k)??[]).filter(n=>n.source_cutoff<to.source_cutoff&&n.identity_ref!==to.identity_ref).map(n=>[n.node_ref,n])).values()];
  const prior=group(possible,n=>n.identity_ref);
  const cacheKey=canonical([to.source_cutoff,to.knowledge_cutoff]);
  if(!unitsByCutoff.has(cacheKey))unitsByCutoff.set(cacheKey,supportUnits(visibleRows(prepared,to.source_cutoff,to.knowledge_cutoff).map(r=>r.record),prepared.bySegments));
  const units=unitsByCutoff.get(cacheKey);
  for(const ns of prior.values()){
   ns.sort((a,b)=>b.source_cutoff.localeCompare(a.source_cutoff));
   // Retain all distinct prior identities and relation types, not just a
   // top-ranked ancestor. Pick the latest provable version per type.
   const emitted=new Set();
   for(const from of ns){
    for(const option of relationOptions(from,to)){
     if(emitted.has(option.kind))continue;
     const proof=relationProof(from,to,option,prepared,byEvidence,units);if(!proof)continue;
     emitted.add(option.kind);
     edges.push({edge_ref:edgeId(option.kind,from.node_ref,to.node_ref),kind:option.kind,from_node_ref:from.node_ref,to_node_ref:to.node_ref,from_identity_ref:from.identity_ref,to_identity_ref:to.identity_ref,proof,review_status:'hypothesis'});
     if(edges.length>100000)throw Error('Genealogy edge capacity exceeded; narrow the analysis scope');
    }
   }
  }
 }
 return edges;
}
function relationGroups(edges,units){
 const cross=edges.filter(e=>e.kind!=='trajectory_progression');
 const out=[];
 for(const [kind,field,other,proofSide] of [['branch_candidate','from_identity_ref','to_identity_ref','to'],['merge_candidate','to_identity_ref','from_identity_ref','from']]){
  for(const [identity,rows] of group(cross,e=>e[field])){
   const peers=sorted(rows.map(e=>e[other])),independent=sorted(rows.map(e=>units.get(e.proof[proofSide].evidence_ref)).filter(Boolean));
   if(peers.length<2||independent.length<2)continue;
   out.push({group_ref:groupId(kind,identity),kind,identity_ref:identity,peer_identity_refs:peers,edge_refs:sorted(rows.map(e=>e.edge_ref)),independent_endpoint_units:independent.length,review_status:'hypothesis'});
  }
 }
 return out.sort((a,b)=>a.group_ref.localeCompare(b.group_ref));
}
export function validateGenealogyView(view){
 if(!view||!['retrospective','known_at_cutoff'].includes(view.mode)||!Array.isArray(view.nodes)||!Array.isArray(view.edges)||!Array.isArray(view.identities)||!Array.isArray(view.relation_groups)||!Array.isArray(view.memberships))throw Error('Invalid genealogy view');
 const nodes=new Map(),identities=new Map(),edges=new Map();
 for(const n of view.nodes){
  if(nodes.has(n.node_ref)||!iso(n.source_cutoff)||!iso(n.knowledge_cutoff)||n.source_cutoff>n.knowledge_cutoff||n.node_ref!==nodeId(n.identity_ref,n.source_cutoff)||!['interest_seed','proto_dividual_candidate','formation_candidate'].includes(n.stage)||n.review_status!=='hypothesis')throw Error('Invalid genealogy node');
  nodes.set(n.node_ref,n);
 }
 for(const i of view.identities){
  if(identities.has(i.identity_ref)||!Array.isArray(i.version_refs)||!i.version_refs.length||i.version_refs.some(r=>nodes.get(r)?.identity_ref!==i.identity_ref)||!['candidate_links_only','unknown'].includes(i.ancestry_status)||!['observed_candidate','not_emitted'].includes(i.current_status))throw Error('Invalid genealogy identity');
  identities.set(i.identity_ref,i);
 }
 for(const n of nodes.values())if(!identities.get(n.identity_ref)?.version_refs.includes(n.node_ref))throw Error('Unregistered genealogy node');
 for(const e of view.edges){
  const a=nodes.get(e.from_node_ref),b=nodes.get(e.to_node_ref);
  if(!a||!b||a.source_cutoff>=b.source_cutoff||e.from_identity_ref!==a.identity_ref||e.to_identity_ref!==b.identity_ref||edges.has(e.edge_ref)||e.edge_ref!==edgeId(e.kind,a.node_ref,b.node_ref)||e.review_status!=='hypothesis')throw Error('Genealogy edge must be forward in time');
  if(e.kind==='trajectory_progression'){
   if(a.identity_ref!==b.identity_ref||e.proof!==null)throw Error('Invalid trajectory progression');
  }else{
   const p=e.proof;
   if(a.identity_ref===b.identity_ref||!relationOptions(a,b).some(o=>o.kind===e.kind&&canonical(o.shared_keys)===canonical(p?.shared_keys))||!p?.from||!p?.to||!a.evidence_refs.includes(p.from.evidence_ref)||!b.evidence_refs.includes(p.to.evidence_ref)||!iso(p.from.source_version_at)||!iso(p.to.source_version_at)||p.from.source_version_at>a.source_cutoff||p.to.source_version_at<=a.source_cutoff||p.to.source_version_at>b.source_cutoff||p.from.support_unit_ref===p.to.support_unit_ref||!p.from.signal_refs?.length||!p.to.signal_refs?.length||p.from.signal_refs.some(id=>!a.signal_refs.includes(id))||p.to.signal_refs.some(id=>!b.signal_refs.includes(id)))throw Error('Invalid lineage proof');
  }
  edges.set(e.edge_ref,e);
 }
 const groups=new Set();
 for(const g of view.relation_groups){
  if(!['branch_candidate','merge_candidate'].includes(g.kind)||groups.has(g.group_ref)||g.group_ref!==groupId(g.kind,g.identity_ref)||!identities.has(g.identity_ref)||g.review_status!=='hypothesis'||!Array.isArray(g.edge_refs)||!Array.isArray(g.peer_identity_refs)||g.peer_identity_refs.length<2||g.independent_endpoint_units<2)throw Error('Invalid genealogy relation group');
  const field=g.kind==='branch_candidate'?'from_identity_ref':'to_identity_ref',other=g.kind==='branch_candidate'?'to_identity_ref':'from_identity_ref';
  if(g.edge_refs.some(r=>!edges.has(r)||edges.get(r).kind==='trajectory_progression'||edges.get(r)[field]!==g.identity_ref)||canonical(sorted(g.edge_refs.map(r=>edges.get(r)[other])))!==canonical(g.peer_identity_refs))throw Error('Invalid genealogy group membership');
  groups.add(g.group_ref);
 }
 const evidence=new Set();
 for(const m of view.memberships){
  if(evidence.has(m.evidence_ref)||!Array.isArray(m.identity_refs)||!m.identity_refs.length||m.identity_refs.some(i=>identities.get(i)?.current_status!=='observed_candidate'))throw Error('Invalid genealogy membership');
  evidence.add(m.evidence_ref);
 }
 return view;
}
export function buildGenealogyView(prefixes,prepared,mode){
 if(!['retrospective','known_at_cutoff'].includes(mode)||!Array.isArray(prefixes)||!prefixes.length)throw Error('Invalid genealogy prefix selection');
 const nodes=[],progression=[],last=new Map(),first=[],versions=new Map();let current=[],previousCutoff=null,previousIds=new Set();
 for(const prefix of prefixes){
  if(prefix.mode!==mode||previousCutoff!==null&&prefix.source_cutoff<=previousCutoff)throw Error('Genealogy prefix order mismatch');
  current=prefixNodes(prefix,prepared);
  const present=new Set(current.map(n=>n.identity_ref));
  for(const n of current){
   const prior=last.get(n.identity_ref);
   if(!prior||signature(n)!==signature(prior)||!previousIds.has(n.identity_ref)){
    if(nodes.length>=100000)throw Error('Genealogy node capacity exceeded; narrow the analysis scope');
    nodes.push(n);last.set(n.identity_ref,n);
    if(!versions.has(n.identity_ref)){versions.set(n.identity_ref,[]);first.push(n)}
    versions.get(n.identity_ref).push(n.node_ref);
    if(prior)progression.push({edge_ref:edgeId('trajectory_progression',prior.node_ref,n.node_ref),kind:'trajectory_progression',from_node_ref:prior.node_ref,to_node_ref:n.node_ref,from_identity_ref:prior.identity_ref,to_identity_ref:n.identity_ref,proof:null,review_status:'hypothesis'});
   }
  }
  previousIds=present;previousCutoff=prefix.source_cutoff;
 }
 const cross=lineageEdges(first,nodes,prepared),edges=[...progression,...cross].sort((a,b)=>a.edge_ref.localeCompare(b.edge_ref));
 const incoming=new Set(cross.map(e=>e.to_identity_ref));
 const identities=[...versions].map(([identity_ref,version_refs])=>({identity_ref,trajectory_ref:last.get(identity_ref).trajectory_ref,version_refs,current_status:previousIds.has(identity_ref)?'observed_candidate':'not_emitted',ancestry_status:incoming.has(identity_ref)?'candidate_links_only':'unknown'})).sort((a,b)=>a.identity_ref.localeCompare(b.identity_ref));
 const end=prefixes.at(-1),units=supportUnits(visibleRows(prepared,end.source_cutoff,end.knowledge_cutoff).map(r=>r.record),prepared.bySegments);
 return validateGenealogyView({mode,nodes,edges,identities,relation_groups:relationGroups(edges,units),memberships:memberRows(current),coverage:{source_cutoffs:prefixes.length,absence_inference_allowed:false,unknown_ancestry:identities.filter(i=>i.ancestry_status==='unknown').length}});
}
