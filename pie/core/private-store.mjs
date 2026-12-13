// Encrypted local store. No network, no writes under a Git checkout.
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {constants,existsSync,lstatSync,statSync,fstatSync,realpathSync,openSync,closeSync,readFileSync,writeFileSync,fsyncSync,renameSync,unlinkSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {MemoryEvidenceStore} from './evidence.mjs';
import {validateContract} from './validate.mjs';
import {hash,canonical,segments,verifyAnchor} from './graph-evidence.mjs';
import {appendTemporalProfile} from './temporal-engine.mjs';
import {emptyReviewLedger,validateReviewLedger,assertReviewExtension,batchFromTemporal} from './review-engine.mjs';

import {emptyFormationLedger,verifyFormationEvidence,appendFormationEvents} from './formation-ledger.mjs';

import {buildFormationSignals,validateFormationSignalSnapshot,formationCorpusHash} from './formation-signals.mjs';

import {buildFormationReconstruction,emptyFormationHistory,validateFormationHistory,appendFormationReconstruction} from './formation-reconstruction.mjs';

import {buildFormationGenealogy,emptyGenealogyHistory,validateGenealogyHistory,appendGenealogyHistory} from './formation-genealogy.mjs';

import {batchFromFormation} from './formation-review-claims.mjs';
import {emptyFormationReviewLedger,validateFormationReviewLedger,registerFormationReviewBatch,applyFormationReview,assertFormationReviewExtension,projectFormationReview} from './formation-review.mjs';

import {advanceFormationCheckpoint,completeFormationCheckpoint,validateFormationCheckpoint} from './formation-backfill.mjs';
import {prioritizeFormationReview} from './formation-review-priority.mjs';

import {buildFormationTemporalLinks,emptyTemporalLinkHistory,validateTemporalLinkHistory,appendTemporalLinkHistory} from './formation-temporal-linking.mjs';

import {emptyLinkReviewLedger,validateLinkReviewLedger,applyLinkReview} from './formation-link-review.mjs';

const aad=Buffer.from('PIE private store v1');
export function privateDirectory(path){
 const absolute=resolve(path);
 if(!existsSync(absolute)||lstatSync(absolute).isSymbolicLink())throw Error('Use an existing private directory');
 const dir=realpathSync(absolute),st=statSync(dir);
 if(!st.isDirectory()||typeof process.getuid!=='function'||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('Store must be owned by caller with mode 0700');
 for(let p=dir;;p=dirname(p)){
  if(existsSync(join(p,'.git')))throw Error('Store must be outside all Git checkouts');
  if(dirname(p)===p)break;
 }
 return dir;
}
export function keyFromHex(hex){
 if(typeof hex!=='string'||! /^[0-9a-f]{64}$/i.test(hex))throw Error('Set a 32-byte store key');
 return Buffer.from(hex,'hex');
}
function seal(state,key,associated=aad){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(associated);
 const data=Buffer.concat([c.update(JSON.stringify(state),'utf8'),c.final()]);
 return JSON.stringify({version:1,iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:data.toString('base64')})+'\n';
}
function unseal(envelope,key,associated=aad){
 const e=JSON.parse(envelope);
 if(e.version!==1)throw Error('Unsupported store version');
 const iv=Buffer.from(e.iv,'base64'),tag=Buffer.from(e.tag,'base64');
 if(iv.length!==12||tag.length!==16)throw Error('Invalid encrypted envelope');
 const d=createDecipheriv('aes-256-gcm',key,iv);d.setAAD(associated);d.setAuthTag(tag);
 return JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,'base64')),d.final()]).toString('utf8'));
}
export function readSecure(path){
 const before=lstatSync(path);if(!before.isFile()||before.isSymbolicLink())throw Error('Unsafe store file');
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const s=fstatSync(fd);if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('Unsafe store file');return readFileSync(fd,'utf8')}
 finally{closeSync(fd)}
}
function atomicWrite(dir,path,body){
 const tmp=join(dir,'.state-'+randomBytes(12).toString('hex')+'.tmp');
 let fd;
 try{
  fd=openSync(tmp,'wx',0o600);writeFileSync(fd,body,'utf8');fsyncSync(fd);closeSync(fd);fd=undefined;
  renameSync(tmp,path);
  const dfd=openSync(dir,'r');try{fsyncSync(dfd)}finally{closeSync(dfd)}
 }finally{if(fd!==undefined)closeSync(fd);if(existsSync(tmp))unlinkSync(tmp)}
}
export class PrivateStore{
 #dir;#file;#lock;#key;#store;#sync;#closed=false;
 constructor(path,key){
  if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Invalid store key');
  this.#dir=privateDirectory(path);this.#key=Buffer.from(key);
  this.#file=join(this.#dir,'evidence.enc.json');this.#lock=join(this.#dir,'writer.lock');
  // Exclusive lock survives crashes. Never automatically break an uncertain lock.
  const fd=openSync(this.#lock,'wx',0o600);closeSync(fd);
  try{
   let state={version:1,records:[],sync:{}};
   if(existsSync(this.#file)||lstatOrNull(this.#file))state=unseal(readSecure(this.#file),this.#key);
   if(state.version!==1||!Array.isArray(state.records)||!state.sync||typeof state.sync!=='object'||Array.isArray(state.sync))throw Error('Invalid private state');
   this.#store=new MemoryEvidenceStore(r=>validateContract('evidence',r));
   for(const r of state.records)this.#store.put(r);
   this.#sync=new Map(Object.entries(state.sync));
  }catch(err){this.close();throw Error('Cannot open private store',{cause:err})}
 }
 #check(){if(this.#closed)throw Error('Store closed')}
 put(r){this.#check();return this.#store.put(r)}
 all(){this.#check();return this.#store.all()}
 crossPostCandidates(){this.#check();return this.#store.crossPostCandidates()}
 cursor(sourceId){this.#check();return this.#sync.get(sourceId)?.cursor??null}
 assertSource(sourceId,fingerprint){this.#check();const old=this.#sync.get(sourceId);if(old?.source_fingerprint&&old.source_fingerprint!==fingerprint)throw Error('Source identity changed; use a new source ID')}
 coverage(sourceId){this.#check();return structuredClone(this.#sync.get(sourceId)??null)}
 commit(result){
  this.#check();
  if(!result||typeof result.source_id!=='string'||!['complete','partial','error'].includes(result.status)||result.complete!==(result.status==='complete'))throw Error('Invalid sync result');
  const old=this.#sync.get(result.source_id);
  if(result.source_fingerprint!==undefined){if(!/^[a-f0-9]{64}$/.test(result.source_fingerprint))throw Error('Invalid source fingerprint');this.assertSource(result.source_id,result.source_fingerprint)}
  if(!result.complete&&result.cursor!==(old?.cursor??null))throw Error('Partial run cannot advance cursor');
  const next=new Map(this.#sync);
  next.set(result.source_id,{cursor:result.cursor??null,status:result.status,complete:result.complete,observed_at:result.observed_at,last_success_at:result.complete?result.observed_at:old?.last_success_at??null,count:result.count,inserted:result.inserted,coverage:result.coverage??null,source_fingerprint:result.source_fingerprint??old?.source_fingerprint??null});
  // Evidence and its cursor commit in the same authenticated, atomically replaced snapshot.
  atomicWrite(this.#dir,this.#file,seal({version:1,records:this.#store.all(),sync:Object.fromEntries(next)},this.#key));
  this.#sync=next;
 }
 saveGraph(graph){
  this.#check();
  if(graph?.privacy!=='private'||graph.schema_version!==1||typeof graph.engine_version!=='string'||!Array.isArray(graph.nodes)||!Array.isArray(graph.relations)||!Array.isArray(graph.signals)||!Array.isArray(graph.assertions))throw Error('Invalid graph snapshot');
  const ids=new Set(this.#store.all().map(e=>e.evidence_id)),nodes=new Set();
  for(const n of graph.nodes){if(!validateContract('node',n)||nodes.has(n.node_id)||n.evidence_refs.some(id=>!ids.has(id)))throw Error('Invalid graph node');nodes.add(n.node_id)}
  for(const r of graph.relations)if(!validateContract('relation',r)||!nodes.has(r.subject_ref)||!nodes.has(r.object_ref)||r.evidence_refs.some(id=>!ids.has(id)))throw Error('Invalid graph relation');
  for(const s of graph.signals)if(!validateContract('signal',s)||s.evidence_refs.some(id=>!ids.has(id)))throw Error('Invalid graph signal');
  for(const a of graph.assertions)if(!validateContract('assertion',a)||!nodes.has(a.object_ref)||[...a.supporting_evidence_refs,...a.contradicting_evidence_refs].some(id=>!ids.has(id)))throw Error('Invalid graph assertion');
  atomicWrite(this.#dir,join(this.#dir,'interest-graph.enc.json'),seal(graph,this.#key,Buffer.from('PIE interest graph v1')));
 }
 readGraph(){
  this.#check();
  const path=join(this.#dir,'interest-graph.enc.json');
  if(!lstatOrNull(path))return null;
  const graph=unseal(readSecure(path),this.#key,Buffer.from('PIE interest graph v1'));
  if(graph?.privacy!=='private'||graph.schema_version!==1)throw Error('Invalid graph snapshot');
  return graph;
 }
 saveDividualGraph(snapshot){
  this.#check();
  const graph=this.readGraph();
  if(!graph||snapshot?.privacy!=='private'||snapshot.schema_version!==1||snapshot.engine_version!=='pie-dividual-v1'||snapshot.parent_graph_hash!==hash(canonical(graph))||snapshot.corpus_hash!==graph.corpus_hash||snapshot.person_ref!==graph.person_ref||!Array.isArray(snapshot.contexts)||!Array.isArray(snapshot.dividuals)||!Array.isArray(snapshot.memberships)||!Array.isArray(snapshot.relations)||!Array.isArray(snapshot.unassigned_evidence_refs))throw Error('Invalid or stale dividual snapshot');
  const records=new Map(this.#store.all().map(e=>[e.evidence_id,e])),bySeg=new Map(),contexts=new Set(),dividuals=new Map(),nodes=new Set(graph.nodes.map(n=>n.node_id));
  const known=ids=>Array.isArray(ids)&&ids.every(id=>records.has(id));
  const checkAnchors=aa=>{
   if(!Array.isArray(aa)||!aa.length)throw Error('Missing dividual provenance');
   for(const a of aa){if(records.has(a?.evidence_id)&&!bySeg.has(a.evidence_id))bySeg.set(a.evidence_id,segments(records.get(a.evidence_id)));verifyAnchor(a,records,bySeg)}
   return [...new Set(aa.map(a=>a.evidence_id))].sort();
  };
  for(const c of snapshot.contexts){
   if(!validateContract('context',c)||contexts.has(c.context_id)||!known(c.evidence_refs))throw Error('Invalid context');
   const o=snapshot.context_observations?.[c.context_id];
   if(!o||o.review_status!=='hypothesis'||canonical(checkAnchors(o.anchors))!==canonical([...c.evidence_refs].sort()))throw Error('Invalid context provenance');
   contexts.add(c.context_id);
  }
  for(const d of snapshot.dividuals){
   if(!validateContract('dividual',d)||d.review_status!=='hypothesis'||dividuals.has(d.dividual_id)||!d.context_refs.length||!d.context_refs.every(id=>contexts.has(id))||!known(d.evidence_refs))throw Error('Invalid dividual');
   const o=snapshot.dividual_observations?.[d.dividual_id];
   if(!o||o.review_status!=='hypothesis'||!d.context_refs.includes(o.context_ref)||canonical(checkAnchors(o.anchors))!==canonical([...d.evidence_refs].sort())||!Array.isArray(o.related_nodes)||o.related_nodes.some(n=>!nodes.has(n.node_ref)||canonical(checkAnchors(n.anchors))!==canonical([...n.evidence_refs].sort())))throw Error('Invalid dividual provenance');
   if(o.feature_type==='practice'&&!nodes.has(o.feature_ref))throw Error('Unknown practice');
   if(o.feature_type==='expression'&&!Object.hasOwn(snapshot.expression_observations??{},o.feature_ref))throw Error('Unknown expression');
   if(!['practice','expression'].includes(o.feature_type))throw Error('Unknown feature type');
   dividuals.set(d.dividual_id,new Set(d.evidence_refs));
  }
  const assigned=new Map();
  for(const m of snapshot.memberships){
   if(!records.has(m.evidence_ref)||assigned.has(m.evidence_ref)||!Array.isArray(m.dividual_refs)||!m.dividual_refs.length||new Set(m.dividual_refs).size!==m.dividual_refs.length||!m.dividual_refs.every(id=>dividuals.get(id)?.has(m.evidence_ref)))throw Error('Invalid membership');
   assigned.set(m.evidence_ref,new Set(m.dividual_refs));
  }
  for(const [d,ids] of dividuals)for(const id of ids)if(!assigned.get(id)?.has(d))throw Error('Missing membership');
  if(!known(snapshot.unassigned_evidence_refs)||new Set(snapshot.unassigned_evidence_refs).size!==snapshot.unassigned_evidence_refs.length||snapshot.unassigned_evidence_refs.some(id=>assigned.has(id)))throw Error('Invalid unassigned set');
  for(const r of snapshot.relations)if(r.review_status!=='hypothesis'||!Array.isArray(r.dividual_refs)||r.dividual_refs.length!==2||new Set(r.dividual_refs).size!==2||!r.dividual_refs.every(id=>dividuals.has(id))||!known(r.evidence_refs))throw Error('Invalid dividual relation');
  atomicWrite(this.#dir,join(this.#dir,'dividual-graph.enc.json'),seal(snapshot,this.#key,Buffer.from('PIE dividual graph v1')));
 }
 readDividualGraph({allowStale=false}={}){
  this.#check();const path=join(this.#dir,'dividual-graph.enc.json');
  if(!lstatOrNull(path))return null;
  const snapshot=unseal(readSecure(path),this.#key,Buffer.from('PIE dividual graph v1'));
  if(snapshot?.privacy!=='private'||snapshot.schema_version!==1||snapshot.engine_version!=='pie-dividual-v1')throw Error('Invalid dividual snapshot');
  const graph=this.readGraph();
  if(!allowStale&&(!graph||snapshot.parent_graph_hash!==hash(canonical(graph))))throw Error('Stale dividual snapshot; rebuild first');
  return snapshot;
 }
 readTemporalHistory(){
  this.#check();const path=join(this.#dir,'temporal-history.enc.json');
  if(!lstatOrNull(path))return {schema_version:1,snapshots:[]};
  const history=unseal(readSecure(path),this.#key,Buffer.from('PIE temporal history v1'));
  if(history?.schema_version!==1||!Array.isArray(history.snapshots)||!history.snapshots.length)throw Error('Invalid temporal history');
  appendTemporalProfile(history,history.snapshots.at(-1).profile); // validates chain, idempotent
  return history;
 }
 saveTemporalProfile(profile){
  this.#check();
  const g=this.readGraph(),d=this.readDividualGraph();
  if(!g||!d||profile?.person_ref!==g.person_ref||profile.corpus_hash!==g.corpus_hash||profile.parent_graph_hash!==hash(canonical(g))||profile.parent_dividual_hash!==hash(canonical(d)))throw Error('Stale temporal profile');
  const known=new Set(this.#store.all().map(e=>e.evidence_id)),entities=new Set([...g.nodes.map(n=>n.node_id),...d.dividuals.map(n=>n.dividual_id)]);
  if(!Array.isArray(profile.entities)||profile.entities.length!==entities.size||new Set(profile.entities.map(e=>e.entity_ref)).size!==entities.size||profile.entities.some(e=>!entities.has(e.entity_ref)||!Array.isArray(e.evidence_refs)||e.evidence_refs.some(r=>!known.has(r))||!Array.isArray(e.direct_evidence_refs)||e.direct_evidence_refs.some(r=>!e.evidence_refs.includes(r))))throw Error('Invalid temporal profile references');
  const old=this.readTemporalHistory(),next=appendTemporalProfile(old,profile);
  if(next===old)return false;
  atomicWrite(this.#dir,join(this.#dir,'temporal-history.enc.json'),seal(next,this.#key,Buffer.from('PIE temporal history v1')));
  return true;
 }
 readReviewLedger(){
  this.#check();const path=join(this.#dir,'review-ledger.enc.json');
  if(!lstatOrNull(path))return emptyReviewLedger();
  return validateReviewLedger(unseal(readSecure(path),this.#key,Buffer.from('PIE review ledger v1')));
 }
 saveReviewLedger(ledger){
  this.#check();
  const old=this.readReviewLedger();
  assertReviewExtension(old,ledger);
  const added=ledger.batches.slice(old.batches.length).filter(b=>b.source_kind==='temporal_snapshot');
  if(added.length){
   const snapshots=new Map(this.readTemporalHistory().snapshots.map(s=>[s.snapshot_id,s]));
   for(const b of added){
    const s=snapshots.get(b.source_ref);
    if(!s||canonical(batchFromTemporal(s))!==canonical(b))throw Error('Review batch not grounded in local temporal history');
   }
  }
  if(canonical(old)===canonical(ledger))return false;
  atomicWrite(this.#dir,join(this.#dir,'review-ledger.enc.json'),seal(ledger,this.#key,Buffer.from('PIE review ledger v1')));
  return true;
 }
 // Formation events refer only to committed Evidence, never volatile in-memory additions.
 #committedFormationEvidence(){
  if(!lstatOrNull(this.#file))return [];
  return unseal(readSecure(this.#file),this.#key).records;
 }
 readFormationLedger(){
  this.#check();const path=join(this.#dir,'formation-ledger.enc.json');
  if(!lstatOrNull(path))return null;
  const ledger=unseal(readSecure(path),this.#key,Buffer.from('PIE formation ledger v1'));
  return verifyFormationEvidence(ledger,this.#committedFormationEvidence());
 }
 appendFormation({personRef,payloads,recordedAt,sources}){
  this.#check();
  const old=this.readFormationLedger()??emptyFormationLedger(personRef);
  if(old.person_ref!==personRef)throw Error('Formation person scope mismatch');
  const refs=[];
  if(payloads.some(p=>p.dividual_ref!==null)){
   const graph=this.readDividualGraph();
   if(!graph||graph.person_ref!==personRef)throw Error('Formation dividual scope mismatch');
   refs.push(...graph.dividuals.map(d=>d.dividual_id));
  }
  const next=appendFormationEvents({ledger:old,payloads,recordedAt,evidence:this.#committedFormationEvidence(),sources,dividualRefs:refs});
  if(next===old)return false;
  atomicWrite(this.#dir,join(this.#dir,'formation-ledger.enc.json'),seal(next,this.#key,Buffer.from('PIE formation ledger v1')));
  return true;
 }
 // The cache is always generated from committed Evidence under the same writer lock.
 readFormationSignals({allowStale=false}={}){
  this.#check();const path=join(this.#dir,'formation-signals.enc.json');
  if(!lstatOrNull(path))return null;
  const snapshot=validateFormationSignalSnapshot(unseal(readSecure(path),this.#key,Buffer.from('PIE formation signals v1')));
  if(!allowStale&&snapshot.corpus_hash!==formationCorpusHash(this.#committedFormationEvidence()))throw Error('Stale formation signals; rebuild first');
  return snapshot;
 }
 buildFormationSignals({sources,rules,proposals=null,asOf}){
  this.#check();
  const previous=this.readFormationSignals({allowStale:true});
  const {snapshot,stats}=buildFormationSignals({evidence:this.#committedFormationEvidence(),sources,rules,proposals,previous,asOf});
  if(!snapshot.coverage.eligible_records)throw Error('No eligible formation evidence');
  if(canonical(previous)!==canonical(snapshot))atomicWrite(this.#dir,join(this.#dir,'formation-signals.enc.json'),seal(snapshot,this.#key,Buffer.from('PIE formation signals v1')));
  return stats;
 }
 readFormationHistory({allowStale=false}={}){
  this.#check();const path=join(this.#dir,'formation-reconstruction.enc.json');
  if(!lstatOrNull(path))return emptyFormationHistory();
  const history=validateFormationHistory(unseal(readSecure(path),this.#key,Buffer.from('PIE formation reconstruction v1')));
  const p=history.snapshots.at(-1)?.profile;
  if(p&&!allowStale){
   const signals=this.readFormationSignals();
   if(!signals||p.parent_signals_hash!==hash(canonical(signals)))throw Error('Stale formation reconstruction; rebuild first');
   if(p.parent_dividual_hash!==null){
    const d=this.readDividualGraph();
    if(!d||p.parent_dividual_hash!==hash(canonical(d)))throw Error('Stale formation target graph; rebuild first');
   }
  }
  return history;
 }
 buildFormationReconstruction({sources,recordedAt,withDividuals=false,cutoffs=null,policy={}}){
  this.#check();
  if(typeof withDividuals!=='boolean')throw Error('Invalid reconstruction target setting');
  const signals=this.readFormationSignals();
  if(!signals)throw Error('Build formation signals first');
  const dividual=withDividuals?this.readDividualGraph():null;
  if(withDividuals&&!dividual)throw Error('Build dividual graph first');
  const coverage=sources.filter(s=>s.enabled).map(s=>{
   const c=this.coverage(s.source_id);
   return {source_id:s.source_id,status:c?.status??'not_synced',last_success_at:c?.last_success_at??null,coverage:c?.coverage??null};
  });
  const profile=buildFormationReconstruction({snapshot:signals,evidence:this.#committedFormationEvidence(),sources,dividual,coverage,cutoffs,policy});
  const history=this.readFormationHistory({allowStale:true}),next=appendFormationReconstruction(history,profile,recordedAt);
  if(next!==history)atomicWrite(this.#dir,join(this.#dir,'formation-reconstruction.enc.json'),seal(next,this.#key,Buffer.from('PIE formation reconstruction v1')));
  return {inserted:next!==history,snapshots:next.snapshots.length,prefixes:profile.prefixes.length,tracks:profile.current.tracks.length,formation_candidates:profile.current.tracks.flatMap(t=>t.formation_candidates).filter(c=>c.stage==='formation_candidate').length,backward_targets:profile.backward.length,reconciliation_candidates:profile.reconciliation.length,event_proposals:profile.event_proposals.length};
 }
 readFormationGenealogyHistory({allowStale=false}={}){
  this.#check();const path=join(this.#dir,'formation-genealogy.enc.json');
  if(!lstatOrNull(path))return emptyGenealogyHistory();
  const history=validateGenealogyHistory(unseal(readSecure(path),this.#key,Buffer.from('PIE formation genealogy v1')));
  const p=history.snapshots.at(-1)?.profile;
  if(p&&!allowStale){
   const parent=this.readFormationHistory().snapshots.at(-1);
   if(!parent||p.parent_reconstruction_ref!==parent.snapshot_id)throw Error('Stale genealogy; rebuild first');
  }
  return history;
 }
 buildFormationGenealogy({sources,recordedAt}){
  this.#check();
  const reconstruction=this.readFormationHistory().snapshots.at(-1),signals=this.readFormationSignals();
  if(!reconstruction||!signals)throw Error('Build formation reconstruction first');
  if(typeof recordedAt!=='string'||recordedAt<reconstruction.recorded_at)throw Error('Genealogy record time predates reconstruction');
  const profile=buildFormationGenealogy({reconstruction,signals,evidence:this.#committedFormationEvidence(),sources});
  const history=this.readFormationGenealogyHistory({allowStale:true}),next=appendGenealogyHistory(history,profile,recordedAt);
  if(next!==history)atomicWrite(this.#dir,join(this.#dir,'formation-genealogy.enc.json'),seal(next,this.#key,Buffer.from('PIE formation genealogy v1')));
  const view=profile.views.retrospective;
  return {inserted:next!==history,snapshots:next.snapshots.length,identities:view.identities.length,nodes:view.nodes.length,edges:view.edges.length,branch_candidates:view.relation_groups.filter(g=>g.kind==='branch_candidate').length,merge_candidates:view.relation_groups.filter(g=>g.kind==='merge_candidate').length,unknown_ancestry:view.coverage.unknown_ancestry};
 }
 readFormationReviewLedger(){
  this.#check();const path=join(this.#dir,'formation-review.enc.json');
  if(!lstatOrNull(path))return emptyFormationReviewLedger();
  return validateFormationReviewLedger(unseal(readSecure(path),this.#key,Buffer.from('PIE formation review v1')));
 }
 #saveFormationReview(old,next){
  assertFormationReviewExtension(old,next);
  if(next===old||canonical(old)===canonical(next))return false;
  atomicWrite(this.#dir,join(this.#dir,'formation-review.enc.json'),seal(next,this.#key,Buffer.from('PIE formation review v1')));
  return true;
 }
 prepareFormationReview(){
  this.#check();
  const reconstruction=this.readFormationHistory().snapshots.at(-1),genealogy=this.readFormationGenealogyHistory().snapshots.at(-1);
  if(!reconstruction||!genealogy)throw Error('Build current formation reconstruction and genealogy first');
  const batch=batchFromFormation(reconstruction,genealogy),old=this.readFormationReviewLedger(),next=registerFormationReviewBatch(old,batch);
  return {batch_id:batch.batch_id,inserted:this.#saveFormationReview(old,next)};
 }
 applyFormationReview(request,recordedAt){
  this.#check();const old=this.readFormationReviewLedger(),next=applyFormationReview(old,request,recordedAt);
  return {batch_id:request.batch_id,inserted:this.#saveFormationReview(old,next)};
 }
 readFormationReviewView(batchId,{through='latest',reviewLimit=20}={}){
  this.#check();const ledger=this.readFormationReviewLedger(),batch=ledger.batches.find(b=>b.batch_id===batchId);
  if(!batch)throw Error('Unknown formation review batch');
  const reconstruction=this.readFormationHistory({allowStale:true}).snapshots.find(s=>s.snapshot_id===batch.reconstruction_ref),genealogy=this.readFormationGenealogyHistory({allowStale:true}).snapshots.find(s=>s.snapshot_id===batch.genealogy_ref);
  if(!reconstruction||!genealogy||canonical(batchFromFormation(reconstruction,genealogy))!==canonical(batch))throw Error('Formation review batch not grounded in local history');
  const projection=projectFormationReview(ledger,batchId,{through});
  const refs=new Set(batch.claims.flatMap(c=>c.signal_refs));
  const signal_catalog=reconstruction.profile.signal_catalog.filter(s=>refs.has(s.signal_id));
  if(signal_catalog.length!==refs.size)throw Error('Unresolved formation review view evidence');
  return {batch,projection,signal_catalog,priority_queue:prioritizeFormationReview(projection,{limit:reviewLimit})};
 }
 readFormationCheckpoint(){
  this.#check();const path=join(this.#dir,'formation-checkpoint.enc.json');
  if(!lstatOrNull(path))return null;
  return validateFormationCheckpoint(unseal(readSecure(path),this.#key,Buffer.from('PIE formation checkpoint v1')));
 }
 advanceFormationBackfill({sources,recordedAt,withDividuals=false,cutoffs=null,policy={},batchSize=8}){
  this.#check();
  if(typeof withDividuals!=='boolean'||typeof recordedAt!=='string'||!Number.isFinite(Date.parse(recordedAt))||new Date(recordedAt).toISOString()!==recordedAt)throw Error('Invalid formation backfill settings');
  const signals=this.readFormationSignals();
  if(!signals||recordedAt<signals.as_of)throw Error('Build current formation signals first');
  const dividual=withDividuals?this.readDividualGraph():null;
  if(withDividuals&&!dividual)throw Error('Build dividual graph first');
  const evidence=this.#committedFormationEvidence(),previous=this.readFormationCheckpoint();
  const coverage=sources.filter(s=>s.enabled).map(s=>{
   const c=this.coverage(s.source_id);
   return {source_id:s.source_id,status:c?.status??'not_synced',last_success_at:c?.last_success_at??null,coverage:c?.coverage??null};
  });
  const input={snapshot:signals,evidence,sources,dividual,coverage,cutoffs,policy};
  const {checkpoint,stats}=advanceFormationCheckpoint({...input,previous,batchSize});
  // Checkpoint commit precedes finalization. A crash after this write is
  // recoverable by replay; no partial reconstruction is published.
  if(canonical(previous)!==canonical(checkpoint))atomicWrite(this.#dir,join(this.#dir,'formation-checkpoint.enc.json'),seal(checkpoint,this.#key,Buffer.from('PIE formation checkpoint v1')));
  if(!stats.ready)return {...stats,reconstruction_inserted:false};
  const profile=completeFormationCheckpoint(input,checkpoint);
  const history=this.readFormationHistory({allowStale:true}),next=appendFormationReconstruction(history,profile,recordedAt);
  if(next!==history)atomicWrite(this.#dir,join(this.#dir,'formation-reconstruction.enc.json'),seal(next,this.#key,Buffer.from('PIE formation reconstruction v1')));
  return {...stats,reconstruction_inserted:next!==history};
 }
 readFormationLinkHistory({allowStale=false}={}){
  this.#check();const path=join(this.#dir,'formation-links.enc.json');
  if(!lstatOrNull(path))return emptyTemporalLinkHistory();
  const history=validateTemporalLinkHistory(unseal(readSecure(path),this.#key,Buffer.from('PIE formation links v1')));
  const p=history.snapshots.at(-1)?.profile;
  if(p&&!allowStale){
   const signals=this.readFormationSignals();
   if(!signals||p.parent_signals_hash!==hash(canonical(signals)))throw Error('Stale formation links; rebuild first');
  }
  return history;
 }
 buildFormationLinks({sources,rules,proposals=null,cutoff,recordedAt}){
  this.#check();
  const signals=this.readFormationSignals();if(!signals)throw Error('Build formation signals first');
  const profile=buildFormationTemporalLinks({snapshot:signals,evidence:this.#committedFormationEvidence(),sources,rules,proposals,cutoff});
  const old=this.readFormationLinkHistory({allowStale:true}),next=appendTemporalLinkHistory(old,profile,recordedAt);
  if(next!==old)atomicWrite(this.#dir,join(this.#dir,'formation-links.enc.json'),seal(next,this.#key,Buffer.from('PIE formation links v1')));
  const links=profile.views.retrospective.links;
  return {inserted:next!==old,snapshots:next.snapshots.length,scopes:profile.views.retrospective.scopes.length,links:links.length,distinct_unit_links:links.filter(e=>e.independence==='distinct_support_units').length,shared_or_unresolved_links:links.filter(e=>e.independence==='shared_or_unresolved_unit').length,known_at_cutoff_links:profile.views.known_at_cutoff.links.length,undated_records:profile.coverage.undated_records};
 }
 readFormationLinkReviewLedger(){
  this.#check();const path=join(this.#dir,'formation-link-review.enc.json');
  if(!lstatOrNull(path))return emptyLinkReviewLedger();
  return validateLinkReviewLedger(unseal(readSecure(path),this.#key,Buffer.from('PIE formation link review v1')),this.readFormationLinkHistory({allowStale:true}));
 }
 applyFormationLinkReview(submission,recordedAt){
  this.#check();
  // Require a fresh signal parent and a full latest link view for writes.
  const history=this.readFormationLinkHistory(),old=this.readFormationLinkReviewLedger(),next=applyLinkReview(old,history,submission,recordedAt);
  if(next===old)return {inserted:false};
  atomicWrite(this.#dir,join(this.#dir,'formation-link-review.enc.json'),seal(next,this.#key,Buffer.from('PIE formation link review v1')));
  return {inserted:true};
 }
 close(){if(!this.#closed){this.#closed=true;this.#key.fill(0);unlinkSync(this.#lock)}}
}
function lstatOrNull(p){try{return lstatSync(p)}catch(e){if(e.code==='ENOENT')return null;throw e}}
