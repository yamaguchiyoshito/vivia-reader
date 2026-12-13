// Deterministic candidate graph. No model/network calls and no personality classification.
import {validateContract} from './validate.mjs';
import {MemoryEvidenceStore,registry} from './evidence.mjs';
import {hash,canonical,segments,supportClass,supportUnits,observedDate,anchor,verifyAnchor} from './graph-evidence.mjs';
export const VERSION='pie-graph-v1';
const types=new Set(['interest','question','practice']);
const predicates=new Set(['asks_about','explores','generates','mediates','overlaps_with','supports','contradicts','transfers_to','reframes','succeeds']);
const idPattern=/^[a-z][a-z0-9_-]{0,79}$/;
const normalizeLabel=x=>x.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const sorted=x=>[...new Set(x)].sort();
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const validText=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
function requireValid(name,x){if(!validateContract(name,x))throw Error('Invalid '+name)}
function stableId(prefix,value){return prefix+hash(canonical(value))}
function compileRules(rules){
 if(!plain(rules)||rules.schema_version!==1||!Array.isArray(rules.terms)||rules.terms.length>200||Object.keys(rules).some(k=>!['schema_version','terms'].includes(k)))throw Error('Invalid graph rules');
 const ids=new Set(),aliases=new Set();
 return rules.terms.map(r=>{
  if(!plain(r)||Object.keys(r).some(k=>!['key','node_type','label','aliases'].includes(k))||!idPattern.test(r.key??'')||!['interest','practice'].includes(r.node_type)||!validText(r.label,120)||!Array.isArray(r.aliases)||!r.aliases.length||r.aliases.length>30||r.aliases.some(x=>!validText(x,120)||x.trim().length<2))throw Error('Invalid term rule');
  const id=r.node_type+':'+r.key;
  if(ids.has(id))throw Error('Duplicate rule ID');ids.add(id);
  for(const a of r.aliases){const k=r.node_type+':'+normalizeLabel(a);if(aliases.has(k))throw Error('Ambiguous alias within node type');aliases.add(k)}
  return {id,type:r.node_type,label:r.label,aliases:r.aliases.map(a=>a.trim())};
 }).sort((a,b)=>a.id.localeCompare(b.id));
}
function matches(text,alias){
 const re=new RegExp(alias.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'),'giu'),ascii=/^[A-Za-z0-9_-]+$/.test(alias);
 const out=[];
 for(const m of text.matchAll(re)){
  const a=m.index,b=a+m[0].length;
  if(ascii&&(/[A-Za-z0-9_]/.test(text[a-1]??'')||/[A-Za-z0-9_]/.test(text[b]??'')))continue;
  out.push([a,b]);if(out.length>=12)break;
 }
 return out;
}
function questionAround(text,start,end){
 let left=start,right=end;
 while(left>0&&start-left<240&&!/[。！？?!\r\n]/u.test(text[left-1]))left--;
 while(right<text.length&&right-left<240&&!/[。！？?!\r\n]/u.test(text[right]))right++;
 if(right<text.length&&/[。？！?!]/u.test(text[right]))right++;
 while(left<right&&/\s/u.test(text[left]))left++;
 while(right>left&&/\s/u.test(text[right-1]))right--;
 const q=text.slice(left,right);
 if(q.length<6||q.length>240||left>0&&!/[。！？?!\r\n\s]/u.test(text[left-1])||!(/ [？?]$/u.test(q)||/[？?]$/u.test(q)||/(?:なぜ|何|どう|どのよう|いかに|どこ|どれ|いつ|誰).{0,220}か[。]?$/u.test(q)))return null;
 if(left>0&&start-left>=240||q.includes('http://')||q.includes('https://'))return null;
 return {start:left,end:right,label:q};
}
function anchorKey(a){return canonical([a.evidence_id,a.segment_id,a.start,a.end])}
function dedupAnchors(aa){const m=new Map();for(const a of aa)m.set(anchorKey(a),a);return [...m.values()].sort((a,b)=>anchorKey(a).localeCompare(anchorKey(b)))}
function summarize(aa,byId,bySeg,units,sourceMap){
 const refs=sorted(aa.map(a=>a.evidence_id)),unitIds=sorted(refs.map(id=>units.get(id))),sources=sorted(refs.map(id=>byId.get(id).source_id));
 const families=sorted(sources.map(id=>sourceMap.get(id).provider));
 const direct=sorted(refs.filter(id=>supportClass(byId.get(id))==='direct').map(id=>units.get(id)));
 const dates=refs.map(id=>observedDate(byId.get(id))).filter(Boolean).map(x=>new Date(x).toISOString()).sort();
 const hasBody=aa.some(a=>bySeg.get(a.evidence_id).find(s=>s.id===a.segment_id).kind!=='metadata');
 // Heuristic candidate-priority score only; never calibrated probability or measured interest strength.
 let confidence=hasBody?0.30:0.15;
 if(unitIds.length>=2)confidence+=0.10;
 if(unitIds.length>=3)confidence+=0.05;
 if(unitIds.length>=2&&families.length>=2)confidence+=0.10;
 if(direct.length>=1&&hasBody)confidence+=0.05;
 if(direct.length>=2&&families.length>=2&&hasBody)confidence+=0.05;
 if(!hasBody)confidence=Math.min(confidence,0.30);
 if(!direct.length)confidence=Math.min(confidence,0.45);
 return {refs,unitIds,sources,families,direct,first:dates[0]??null,last:dates.at(-1)??null,confidence:Math.round(confidence*100)/100};
}
export function generateGraph({evidence,sources,rules,proposals=null,asOf}){
 if(!Array.isArray(evidence)||!Array.isArray(sources)||!validText(asOf,40)||!Number.isFinite(Date.parse(asOf)))throw Error('Invalid graph input');
 asOf=new Date(asOf).toISOString();
 for(const s of sources)requireValid('source',s);
 const sourceMap=registry(sources),people=sorted(sources.filter(s=>s.enabled).map(s=>s.person_id));
 if(people.length!==1)throw Error('Exactly one enabled person required');
 const checked=new MemoryEvidenceStore(r=>validateContract('evidence',r));
 for(const e of evidence)checked.put(e);
 const records=checked.all().filter(e=>sourceMap.get(e.source_id)?.enabled).sort((a,b)=>a.evidence_id.localeCompare(b.evidence_id));
 const eligible=records.filter(e=>supportClass(e)!=='excluded');
 const byId=new Map(eligible.map(e=>[e.evidence_id,e])),bySeg=new Map(eligible.map(e=>[e.evidence_id,segments(e)]));
 const units=supportUnits(eligible,bySeg),compiled=compileRules(rules),candidates=new Map(),edges=new Map();
 const add=(id,type,label,anchors,method)=>{
  if(!anchors.length)return;
  let c=candidates.get(id);
  if(c&&(c.type!==type||normalizeLabel(c.label)!==normalizeLabel(label)))throw Error('Conflicting node label');
  if(!c){c={id,type,label,anchors:[],methods:new Set()};candidates.set(id,c)}
  c.anchors.push(...anchors);c.methods.add(method);
 };
 const edge=(from,predicate,to,anchors,method,detail=null)=>{
  if(from===to)throw Error('Self relation');
  const key=canonical([from,predicate,to]);let e=edges.get(key);
  if(!e){e={from,predicate,to,anchors:[],methods:new Set(),details:[]};edges.set(key,e)}
  e.anchors.push(...anchors);e.methods.add(method);
  if(detail)e.details.push(detail);
 };
 for(const e of eligible){
  for(const s of bySeg.get(e.evidence_id)){
   for(const r of compiled){
    const aa=dedupAnchors(r.aliases.flatMap(a=>matches(s.text,a).map(([start,end])=>anchor(e,s,start,end))));
    if(!aa.length)continue;
    add(r.id,r.type,r.label,aa,'literal_rule');
    if(r.type!=='interest'||s.kind==='metadata')continue;
    for(const a of aa){
     const q=questionAround(s.text,a.start,a.end);if(!q)continue;
     const qid=stableId('question:q_',normalizeLabel(q.label)),qa=anchor(e,s,q.start,q.end);
     add(qid,'question',q.label,[qa],'observed_question');
     edge(qid,'asks_about',r.id,[qa,a],'same_span_question');
    }
   }
  }
 }
 if(proposals!==null){
  if(!plain(proposals)||proposals.schema_version!==1||!validText(proposals.producer,120)||!Array.isArray(proposals.nodes)||!Array.isArray(proposals.relations)||proposals.nodes.length>2000||proposals.relations.length>2000)throw Error('Invalid semantic proposals');
  const checkAnchors=aa=>{
   if(!Array.isArray(aa)||!aa.length||aa.length>100)throw Error('Invalid proposal anchors');
   for(const a of aa)verifyAnchor(a,byId,bySeg);
   return dedupAnchors(aa);
  };
  for(const n of proposals.nodes){
   if(!plain(n)||!idPattern.test(n.key??'')||!types.has(n.node_type)||!validText(n.label,240))throw Error('Invalid proposed node');
   add(n.node_type+':'+n.key,n.node_type,n.label,checkAnchors(n.anchors),'semantic_proposal');
  }
  for(const r of proposals.relations){
   if(!plain(r)||!candidates.has(r.subject_ref)||!candidates.has(r.object_ref)||!predicates.has(r.predicate)||!validText(r.explanation,1000))throw Error('Invalid proposed relation');
   const aa=checkAnchors(r.anchors),aIds=new Set(aa.map(a=>a.evidence_id)),from=candidates.get(r.subject_ref),to=candidates.get(r.object_ref);
   const fromRefs=from.anchors.filter(a=>aIds.has(a.evidence_id)),toRefs=to.anchors.filter(a=>aIds.has(a.evidence_id));
   if(!fromRefs.length||!toRefs.length)throw Error('Relation must cite both endpoint evidence sets');
   const detail={explanation:r.explanation,producer:proposals.producer};
   if(r.predicate==='transfers_to'||r.predicate==='reframes'){
    if(!validText(r.context_before,240)||!validText(r.context_after,240)||normalizeLabel(r.context_before)===normalizeLabel(r.context_after)||!validText(r.mechanism,1000))throw Error('Transfer requires explicit context and mechanism hypotheses');
    if(!fromRefs.some(a=>toRefs.some(b=>units.get(a.evidence_id)!==units.get(b.evidence_id))))throw Error('Transfer requires independent endpoint evidence');
    Object.assign(detail,{context_before:r.context_before,context_after:r.context_after,mechanism:r.mechanism});
   }
   edge(r.subject_ref,r.predicate,r.object_ref,aa,'semantic_proposal',detail);
  }
 }
 const nodes=[],signals=[],assertions=[],relations=[],observations={},relation_observations={};
 for(const c of [...candidates.values()].sort((a,b)=>a.id.localeCompare(b.id))){
  const aa=dedupAnchors(c.anchors),s=summarize(aa,byId,bySeg,units,sourceMap),methods=sorted(c.methods);
  // Semantic interpretations are reviewable hypotheses; they do not establish personal preference.
  const node={node_id:c.id,node_type:c.type,label:c.label,evidence_refs:s.refs,confidence:s.confidence};
  requireValid('node',node);nodes.push(node);
  observations[c.id]={anchors:aa,methods,support_units:s.unitIds,source_ids:s.sources,source_families:s.families,direct_support_units:s.direct,first_evidence_at:s.first,last_evidence_at:s.last,review_status:'hypothesis'};
  const kind=c.type==='practice'&&s.unitIds.length>=2?'practice_reuse_candidate':s.unitIds.length>=2?'repetition_candidate':c.type==='question'?'question_observed':'mention_candidate';
  const signal={signal_id:stableId('sig_',[c.id,kind,s.refs]),kind,evidence_refs:s.refs,detector_version:VERSION,confidence:s.confidence,observed_at:asOf};
  requireValid('signal',signal);signals.push(signal);observations[c.id].signal_ref=signal.signal_id;
  const predicate='observed_'+c.type+'_candidate';
  const assertion={assertion_id:stableId('assert_',[people[0],predicate,c.id]),subject_ref:people[0],predicate,object_ref:c.id,supporting_evidence_refs:s.refs,contradicting_evidence_refs:[],confidence:s.confidence,valid_from:null,valid_until:null,generated_at:asOf,model_version:VERSION,review_status:'hypothesis'};
  requireValid('assertion',assertion);assertions.push(assertion);
 }
 for(const e of [...edges.values()].sort((a,b)=>canonical([a.from,a.predicate,a.to]).localeCompare(canonical([b.from,b.predicate,b.to])))){
  const aa=dedupAnchors(e.anchors),s=summarize(aa,byId,bySeg,units,sourceMap);
  const id=stableId('rel_',[e.from,e.predicate,e.to]),rel={relation_id:id,subject_ref:e.from,predicate:e.predicate,object_ref:e.to,evidence_refs:s.refs,confidence:Math.min(s.confidence,0.45)};
  requireValid('relation',rel);relations.push(rel);
  relation_observations[id]={anchors:aa,methods:sorted(e.methods),details:e.details.sort((a,b)=>canonical(a).localeCompare(canonical(b))),review_status:'hypothesis'};
 }
 return {schema_version:1,engine_version:VERSION,generated_at:asOf,privacy:'private',scope:'historical_observation_candidates_not_current_interest_state',person_ref:people[0],corpus_hash:hash(canonical(records.map(e=>e.evidence_id))),rules_hash:hash(canonical(rules)),proposals_hash:proposals===null?null:hash(canonical(proposals)),coverage:{configured_sources:sources.length,enabled_sources:sources.filter(s=>s.enabled).length,observed_sources:sorted(records.map(e=>e.source_id)).length,records:records.length,eligible_records:eligible.length,excluded_records:records.length-eligible.length,support_units:sorted(units.values()).length,unsupported_or_empty:eligible.filter(e=>!bySeg.get(e.evidence_id).length).length},nodes,relations,signals,assertions,observations,relation_observations};
}
