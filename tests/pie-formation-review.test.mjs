import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {buildFormationSignals} from '../pie/core/formation-signals.mjs';
import {buildFormationReconstruction,emptyFormationHistory,appendFormationReconstruction} from '../pie/core/formation-reconstruction.mjs';
import {buildFormationGenealogy,emptyGenealogyHistory,appendGenealogyHistory} from '../pie/core/formation-genealogy.mjs';
import {batchFromFormation} from '../pie/core/formation-review-claims.mjs';
import {emptyFormationReviewLedger,registerFormationReviewBatch,applyFormationReview,projectFormationReview,validateFormationReviewLedger,assertFormationReviewExtension} from '../pie/core/formation-review.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {runLocalFormationReview} from '../pie/core/formation-review-local.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z',reviewed='2026-02-02T00:00:00.000Z',reviewedAgain='2026-02-03T00:00:00.000Z';
const date=d=>d+'T00:00:00.000Z';
const rec=(id,day,text,observed=at)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:date(day),origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'}},source,observed);
const rules={schema_version:1,rules:[
 ['object','garden','garden topic'],['object','water','water topic'],['object','forest','forest topic'],
 ['context','workshop','in workshop'],['context','studio','in studio'],
 ['method','compare','compare plots'],['objective','collect','collect seeds'],['objective','create','create habitats'],['commitment','build','built a plot']
].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))};
const data=[
 rec('seed','2020-01-01','garden topic'),
 ...['2020-02-01','2020-03-01','2020-04-01','2020-05-01','2020-06-01'].map((d,i)=>rec('practice-'+i,d,'garden topic in workshop compare plots '+(i<2?'collect seeds':'create habitats')+' built a plot synthetic '+i)),
 rec('water','2020-07-01','water topic in workshop compare plots create habitats built a plot water'),
 rec('forest','2020-08-01','forest topic in studio compare plots create habitats built a plot forest')
];
const cutoffs=['2020-01-01','2020-02-01','2020-03-01','2020-04-01','2020-05-01','2020-06-15','2020-07-01','2020-08-01'].map(date);
function build(evidence=data,asOf=at){
 const {snapshot:signals}=buildFormationSignals({evidence,sources:[source],rules,asOf});
 const profile=buildFormationReconstruction({snapshot:signals,evidence,sources:[source],cutoffs});
 const reconstruction=appendFormationReconstruction(emptyFormationHistory(),profile,asOf).snapshots[0];
 const g=buildFormationGenealogy({reconstruction,signals,evidence,sources:[source]});
 const genealogy=appendGenealogyHistory(emptyGenealogyHistory(),g,asOf).snapshots[0];
 return {reconstruction,genealogy,batch:batchFromFormation(reconstruction,genealogy)};
}
const origin=b=>b.claims.find(c=>c.kind==='interest_origin'&&c.assertion.object_key==='object:garden');
const choice=(c,decision='accept',extra={})=>({claim_id:c.claim_id,revision_id:c.revision_id,decision,note:null,correction:null,...extra});
const request=(b,decisions,id='fixture-submission',when=reviewed)=>({schema_version:1,batch_id:b.batch_id,submission_id:id,reviewed_at:when,actor:'self',decisions});
const earlier=rec('older','2018-01-01','garden topic earlier',later);
test('granular claims bind the same reconstruction and genealogy and resolve signal evidence',()=>{
 const {batch,reconstruction,genealogy}=build();
 const kinds=new Set(batch.claims.map(c=>c.kind));
 for(const k of ['interest_origin','objective_origin','formation_gate','objective_change','lineage_relation','identity_continuity','branch_candidate','merge_candidate'])assert.ok(kinds.has(k),k);
 const byId=new Map(reconstruction.profile.signal_catalog.map(s=>[s.signal_id,s]));
 for(const c of batch.claims)assert.deepEqual(c.evidence_refs,[...new Set(c.signal_refs.map(id=>byId.get(id).anchor.evidence_id))].sort());
 assert.equal(origin(batch).assertion.earliest_version_at,date('2020-01-01'));
 assert.deepEqual(batchFromFormation(reconstruction,genealogy),batch);
 assert.throws(()=>batchFromFormation(reconstruction,build([...data,earlier],later).genealogy));
 const gate=batch.claims.find(c=>c.kind==='formation_gate');
 assert.equal(gate.assertion.earliest_evaluated_cutoff,date('2020-06-15'));
});
test('exact revision decisions persist, changed claims need review, old review cannot replace new revision',()=>{
 const a=build().batch,b=build([...data,earlier],later).batch;
 const first=origin(a),next=origin(b);
 assert.equal(first.claim_id,next.claim_id);assert.notEqual(first.revision_id,next.revision_id);
 const stable=a.claims.find(c=>c.kind==='identity_continuity'&&b.claims.some(n=>n.revision_id===c.revision_id));assert.ok(stable);
 let ledger=registerFormationReviewBatch(emptyFormationReviewLedger(),a);
 const firstRequest=request(a,[choice(first),choice(stable,'reject')]);
 ledger=applyFormationReview(ledger,firstRequest,reviewed);
 assert.equal(applyFormationReview(ledger,firstRequest,reviewedAgain),ledger);
 ledger=registerFormationReviewBatch(ledger,b);
 let projection=projectFormationReview(ledger,b.batch_id);
 const row=id=>projection.entries.find(e=>e.claim_id===id);
 assert.equal(row(first.claim_id).review_status,'needs_revalidation');
 assert.equal(row(first.claim_id).latest_review.status,'accepted_by_self');
 assert.equal(row(stable.claim_id).review_status,'rejected');
 assert.ok(!projection.queue.some(q=>q.claim_id===stable.claim_id));
 const correction={statement:'Synthetic self recollection; the emergence predates surviving records.',valid_time:{from:'2017-01-01',to:'2017-12-31',precision:'range'}};
 const revised=request(b,[choice(next,'revise',{correction})],'fixture-revise',reviewedAgain);
 ledger=applyFormationReview(ledger,revised,reviewedAgain);
 projection=projectFormationReview(ledger,b.batch_id);
 assert.equal(row(first.claim_id).review_status,'revision_requested');
 assert.deepEqual(row(first.claim_id).review_of_current_revision.correction,correction);
 assert.equal(row(first.claim_id).current_claim.assertion.earliest_version_at,date('2018-01-01'));
 ledger=applyFormationReview(ledger,request(a,[choice(first,'hold')],'late-old',reviewedAgain),reviewedAgain);
 projection=projectFormationReview(ledger,b.batch_id);
 assert.equal(row(first.claim_id).review_status,'revision_requested');
 assert.equal(row(first.claim_id).latest_review.status,'held');
 assert.equal(projectFormationReview(ledger,b.batch_id,{through:'baseline'}).entries.find(e=>e.claim_id===first.claim_id).review_status,'unreviewed');
 assert.equal(projectFormationReview(ledger,b.batch_id,{through:ledger.events[0].event_id}).entries.find(e=>e.claim_id===first.claim_id).review_status,'needs_revalidation');
});
test('invalid, forged, out-of-order and conflicting submissions fail closed',()=>{
 const b=build().batch,c=origin(b),initial=registerFormationReviewBatch(emptyFormationReviewLedger(),b);
 const good=request(b,[choice(c)]);
 for(const bad of [{...good,actor:'assistant'},{...good,reviewed_at:'2025-01-01T00:00:00.000Z'},request(b,[{...choice(c),revision_id:'forged'}]),request(b,[choice(c,'revise')]),request(b,[choice(c,'accept',{correction:{statement:'Synthetic',valid_time:null}})]),request(b,[choice(c,'revise',{correction:{statement:'Synthetic',valid_time:{from:'2020-02-30',to:'2020-02-30',precision:'day'}}})])])assert.throws(()=>applyFormationReview(initial,bad,reviewed));
 const one=applyFormationReview(initial,good,reviewed);
 assert.throws(()=>applyFormationReview(one,request(b,[choice(c,'reject')]),reviewedAgain));
 assert.throws(()=>applyFormationReview(one,request(b,[choice(c,'reject')],'old','2026-02-01T00:00:00.000Z'),reviewedAgain));
 const bad=structuredClone(one);bad.events[0].submission.decisions[0].decision='reject';
 assert.throws(()=>validateFormationReviewLedger(bad));
 assert.throws(()=>assertFormationReviewExtension(one,initial));
 const forged=structuredClone(b);forged.claims[0].assertion.meaning='forged';
 assert.throws(()=>registerFormationReviewBatch(initial,forged));
});
test('not emitted claims retain review history without implying disappearance',()=>{
 const a=build().batch,b=build([data[7]],later).batch,c=origin(a);
 let ledger=registerFormationReviewBatch(emptyFormationReviewLedger(),a);
 ledger=applyFormationReview(ledger,request(a,[choice(c)]),reviewed);
 ledger=registerFormationReviewBatch(ledger,b);
 const row=projectFormationReview(ledger,b.batch_id).entries.find(e=>e.claim_id===c.claim_id);
 assert.equal(row.review_status,'not_emitted');assert.equal(row.current_claim,null);assert.equal(row.latest_review.status,'accepted_by_self');
});
test('private store and explicit local review view preserve parents, encryption and M7 isolation',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-formation-review-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32),store=new PrivateStore(dir,key);
 const commit=()=>store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:at});
 let req,batch;
 try{
  assert.throws(()=>store.prepareFormationReview());
  for(const e of data)store.put(e);commit();
  store.buildFormationSignals({sources:[source],rules,asOf:at});
  store.buildFormationReconstruction({sources:[source],recordedAt:at,cutoffs});
  store.buildFormationGenealogy({sources:[source],recordedAt:at});
  const prepared=store.prepareFormationReview();
  assert.equal(prepared.inserted,true);assert.equal(store.prepareFormationReview().inserted,false);
  const view=store.readFormationReviewView(prepared.batch_id);batch=view.batch;
  assert.ok(view.signal_catalog.length>0);req=request(batch,[choice(origin(batch))]);
  assert.deepEqual(store.readReviewLedger().events,[]);
  assert.equal(store.applyFormationReview(req,reviewed).inserted,true);
  assert.equal(store.applyFormationReview(req,reviewedAgain).inserted,false);
  store.put(earlier);commit();assert.throws(()=>store.prepareFormationReview());
  assert.equal(store.readFormationReviewView(batch.batch_id).projection.counts.accepted_by_self,1);
 }finally{store.close()}
 const path=join(dir,'formation-review.enc.json'),body=readFileSync(path,'utf8');
 assert.equal(statSync(path).mode&0o777,0o600);assert.ok(!body.includes('Synthetic')&&!body.includes(source.person_id));
 writeFileSync(join(dir,'formation-review-decisions.json'),JSON.stringify(req),{mode:0o600});
 const viewResult=runLocalFormationReview(dir,key,'--apply',{recordedAt:reviewedAgain});
 assert.equal(viewResult.inserted,false);
 const viewPath=join(dir,viewResult.view_file);assert.equal(statSync(viewPath).mode&0o777,0o600);
 assert.equal(JSON.parse(readFileSync(viewPath,'utf8')).projection.counts.accepted_by_self,1);
 const reopened=new PrivateStore(dir,key);try{assert.equal(reopened.readFormationReviewLedger().events.length,1);assert.equal(reopened.readReviewLedger().events.length,0)}finally{reopened.close()}
});
