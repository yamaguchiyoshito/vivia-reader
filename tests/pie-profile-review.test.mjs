import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {hash,canonical} from '../pie/core/graph-evidence.mjs';
import {batchFromPilot,batchFromTemporal,emptyReviewLedger,registerReviewBatch,applyReview,projectReview,validateReviewLedger,assertReviewExtension} from '../pie/core/review-engine.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {runLocalReview} from '../pie/core/review-local.mjs';
import {runLocal} from '../pie/core/sync.mjs';
import {buildLocalGraph} from '../pie/core/build-graph.mjs';
import {buildLocalDividualGraph} from '../pie/core/build-dividuals.mjs';
import {buildLocalTemporalProfile} from '../pie/core/build-temporal.mjs';
const id=n=>'div_'+String(n).repeat(64),ev=n=>'ev_'+String(n).repeat(64);
const report={schema_version:1,privacy:'private',review_batch:'fixture-pilot',observed_at:'2026-01-01T00:00:00Z',evidence:[{id:'a',evidence_id:ev(1)},{id:'b',evidence_id:ev(2)}],candidates:[{review_id:'D01',dividual_id:id(1),label:'合成候補A',status:'hypothesis',evidence_ids:['a'],current:'active_candidate',support_units:1},{review_id:'D02',dividual_id:id(2),label:'合成候補B',status:'hypothesis',evidence_ids:['b'],current:'unknown_coverage',support_units:1}],review_events:[]};
const submission=(batch,submission_id,rows,reviewed_on='2026-01-01')=>({schema_version:1,batch_id:batch.batch_id,submission_id,reviewed_on,actor:'self',decisions:rows.map(([review_id,decision,display_label])=>({review_id,dividual_id:batch.candidates.find(c=>c.review_id===review_id).dividual_id,decision,...(display_label?{display_label}:{})}))});
const temporal=(entities,observed_at='2026-01-01T00:00:00Z',person_ref='fixture-person')=>{
 const profile={schema_version:1,privacy:'private',engine_version:'pie-temporal-v1',person_ref,observed_at,entities},previous_id=null;
 return {profile,previous_id,snapshot_id:hash(canonical([previous_id,profile]))};
};
const entity=(n,label='合成候補A',state='active_candidate',refs=[ev(1)])=>({entity_type:'dividual',entity_ref:id(n),label,review_status:'hypothesis',evidence_refs:refs,timeline:{state,dated_support_units:refs.length}});
test('pilot approval, partial decisions, exact replay and immutable baseline',()=>{
 const b=batchFromPilot(report),original=structuredClone(report),l=registerReviewBatch(emptyReviewLedger(),b);
 assert.equal(projectReview(l,b.batch_id).counts.unreviewed,2);
 const s=submission(b,'submit-1',[['D01','accept','本人承認ラベル']]);
 const n=applyReview(l,s),p=projectReview(n,b.batch_id);
 assert.equal(n.events.length,1);assert.equal(p.counts.confirmed,1);
 assert.equal(p.entries[0].display_label,'本人承認ラベル');
 assert.equal(p.entries[0].confirmed_on,'2026-01-01');
 assert.equal(p.entries[0].activity_state,'active_candidate');
 assert.equal(p.entries[1].review_status,'unreviewed');
 assert.equal(applyReview(n,s),n);assert.deepEqual(report,original);
 assert.equal(projectReview(n,b.batch_id,{through:'baseline'}).counts.confirmed,0);
 assert.throws(()=>applyReview(n,{...s,decisions:[{...s.decisions[0],decision:'reject'}]}),/Conflicting/);
});
test('strict candidate mapping, explicit actor and revision reason',()=>{
 const b=batchFromPilot(report),l=registerReviewBatch(emptyReviewLedger(),b);
 const s=submission(b,'s',[['D01','accept']]);
 assert.throws(()=>applyReview(l,{...s,actor:'assistant'}),/explicit/);
 assert.throws(()=>applyReview(l,{...s,decisions:[{...s.decisions[0],dividual_id:id(2)}]}),/match/);
 assert.throws(()=>applyReview(l,submission(b,'s',[['D01','revise']])),/correction/);
 assert.throws(()=>batchFromPilot({...report,candidates:[{...report.candidates[0],evidence_ids:['missing']}]}),/candidate/);
});
test('later explicit decision preserves historical state and rejects backdating',()=>{
 const b=batchFromPilot(report),l=registerReviewBatch(emptyReviewLedger(),b);
 const a=applyReview(l,submission(b,'a',[['D01','accept']]));
 const z=applyReview(a,submission(b,'b',[['D01','reject']], '2026-01-02'));
 assert.equal(projectReview(z,b.batch_id).entries[0].review_status,'rejected');
 assert.equal(projectReview(z,b.batch_id,{through:a.events[0].event_id}).entries[0].review_status,'confirmed');
 assert.throws(()=>applyReview(z,submission(b,'c',[['D01','accept']],'2026-01-01')),/precedes/);
 const corrupted=structuredClone(z);corrupted.events[0].submission.actor='assistant';
 assert.throws(()=>validateReviewLedger(corrupted));
 assert.throws(()=>assertReviewExtension(z,a),/append-only/);
});
test('confirmation carries across new temporal observations by identity and label, not activity or support count',()=>{
 const b1=batchFromTemporal(temporal([entity(1),entity(2,'候補B')]));
 const l1=applyReview(registerReviewBatch(emptyReviewLedger(),b1),submission(b1,'s1',[[id(1),'accept','承認表示名'],[id(2),'accept']]));
 const b2=batchFromTemporal(temporal([entity(1,'合成候補A','unknown_coverage',[ev(1),ev(2)])],'2026-01-03T00:00:00Z'));
 const l2=registerReviewBatch(l1,b2),p=projectReview(l2,b2.batch_id);
 const a=p.entries.find(e=>e.dividual_id===id(1)),b=p.entries.find(e=>e.dividual_id===id(2));
 assert.equal(a.review_status,'confirmed');assert.equal(a.activity_state,'unknown_coverage');assert.equal(a.display_label,'承認表示名');assert.equal(a.support_changed_since_review,true);
 assert.equal(b.review_status,'confirmed');assert.equal(b.observation_status,'not_emitted');assert.equal(b.activity_state,null);
 const b3=batchFromTemporal(temporal([entity(1,'意味を変更した候補')],'2026-01-04T00:00:00Z'));
 const q=projectReview(registerReviewBatch(l2,b3),b3.batch_id);
 assert.equal(q.entries.find(e=>e.dividual_id===id(1)).review_status,'needs_revalidation');
 assert.equal(q.entries.find(e=>e.dividual_id===id(1)).last_review_status,'confirmed');
});
test('pilot and other person scopes never automatically transfer confirmation',()=>{
 const p=batchFromPilot(report),l=applyReview(registerReviewBatch(emptyReviewLedger(),p),submission(p,'p',[['D01','accept']]));
 const t=batchFromTemporal(temporal([entity(1)])),n=registerReviewBatch(l,t);
 assert.equal(projectReview(n,t.batch_id).counts.confirmed,0);
 const a=applyReview(n,submission(t,'t',[[id(1),'accept']]));
 const other=batchFromTemporal(temporal([entity(1)],'2026-01-02T00:00:00Z','another-person'));
 assert.equal(projectReview(registerReviewBatch(a,other),other.batch_id).counts.confirmed,0);
});
test('encrypted local pilot import replays the explicit submission without trusting supplied projection',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-review-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const k=randomBytes(32),b=batchFromPilot(report),s=submission(b,'s1',[['D01','accept','承認済み候補']]);
 writeFileSync(join(dir,'pilot-reviewed-package.json'),JSON.stringify({source_report:report,submission:s,projection:{counts:{confirmed:999}}}),{mode:0o600});
 const a=runLocalReview(dir,k,'--import-pilot'),z=runLocalReview(dir,k,'--import-pilot');
 assert.equal(a.counts.confirmed,1);assert.deepEqual(a,z);
 const store=new PrivateStore(dir,k);try{
  const l=store.readReviewLedger();assert.equal(l.events.length,1);
  assert.throws(()=>store.saveReviewLedger(emptyReviewLedger()),/append-only/);
  const arbitrary=batchFromTemporal(temporal([entity(1)]));
  assert.throws(()=>store.saveReviewLedger(registerReviewBatch(l,arbitrary)),/grounded/);
 }finally{store.close()}
 assert.ok(!readFileSync(join(dir,'review-ledger.enc.json'),'utf8').includes('承認済み候補'));
 assert.equal(JSON.parse(readFileSync(join(dir,a.view_file),'utf8')).projection.counts.confirmed,1);
});

test('local temporal prepare, accept, rebuild and carry forward without editing observation history',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-review-temporal-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const k=randomBytes(32),write=(p,v)=>writeFileSync(join(dir,p),JSON.stringify(v),{mode:0o600});
 const source={source_id:'fixture-chat',provider:'chatgpt',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'chatgpt-export',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
 const days=['2026-01-01T00:00:00Z','2026-01-02T00:00:00Z','2026-01-03T00:00:00Z'];
 const rows=days.map((d,i)=>({id:'c'+i,current_node:'u'+i,mapping:{root:{id:'root',parent:null,message:null},['u'+i]:{id:'u'+i,parent:'root',message:{id:'u'+i,author:{role:'user'},create_time:Date.parse(d)/1000,content:{content_type:'text',parts:['作品制作の場で構造比較を用いた。事例'+i]}}}}}));
 write('conversations.json',rows);
 write('sources.json',{schema_version:1,sources:[{source,options:{files:['conversations.json']}}]});
 write('graph-rules.json',{schema_version:1,terms:[{key:'compare',node_type:'practice',label:'構造比較',aliases:['構造比較']}]});
 write('dividual-rules.json',{schema_version:1,contexts:[{key:'making',label:'制作',dimension:'activity',aliases:['作品制作の場で']}],expressions:[]});
 await runLocal(dir,k,{now:()=>days[2]});buildLocalGraph(dir,k,{asOf:days[2]});buildLocalDividualGraph(dir,k,{asOf:days[2]});
 buildLocalTemporalProfile(dir,k,{asOf:days[2]});
 const prepared=runLocalReview(dir,k,'--prepare'),view=JSON.parse(readFileSync(join(dir,prepared.view_file),'utf8'));
 assert.equal(view.batch.candidates.length,1);
 assert.equal(prepared.counts.unreviewed,1);
 const b=view.batch,c=b.candidates[0];
 write('review-decisions.json',submission(b,'local-approve',[[c.review_id,'accept','承認表示名']],'2026-01-03'));
 const accepted=runLocalReview(dir,k,'--apply');assert.equal(accepted.counts.confirmed,1);
 assert.deepEqual(runLocalReview(dir,k,'--apply'),accepted);
 buildLocalTemporalProfile(dir,k,{asOf:'2026-06-01T00:00:00Z'});
 const next=runLocalReview(dir,k,'--prepare'),v=JSON.parse(readFileSync(join(dir,next.view_file),'utf8'));
 assert.equal(next.counts.confirmed,1);
 assert.equal(v.projection.entries[0].activity_state,'unknown_coverage');
 const store=new PrivateStore(dir,k);
 try{
  assert.equal(store.readReviewLedger().events.length,1);
  const h=store.readTemporalHistory();assert.equal(h.snapshots.length,2);
  assert.ok(h.snapshots.every(s=>s.profile.entities.every(e=>e.review_status==='hypothesis')));
 }finally{store.close()}
});
