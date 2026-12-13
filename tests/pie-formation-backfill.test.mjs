import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {buildFormationSignals} from '../pie/core/formation-signals.mjs';
import {buildFormationReconstruction} from '../pie/core/formation-reconstruction.mjs';
import {advanceFormationCheckpoint,completeFormationCheckpoint,validateFormationCheckpoint} from '../pie/core/formation-backfill.mjs';
import {prioritizeFormationReview} from '../pie/core/formation-review-priority.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {runLocal} from '../pie/core/sync.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const date=d=>d+'T00:00:00.000Z';
const rec=(id,d,text,observed=at,extra={})=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:d?date(d):null,origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'},...extra},source,observed);
const rules={schema_version:1,rules:[['object','garden','garden topic'],['context','workshop','in workshop'],['method','compare','compare plots'],['objective','create','create habitats'],['commitment','build','built a plot']].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))};
const data=['2020-01-01','2020-02-01','2020-03-01','2020-04-01','2020-05-01'].map((d,i)=>rec('item-'+i,d,'garden topic in workshop compare plots create habitats built a plot synthetic '+i));
const cutoffs=['2019-12-01','2020-01-15','2020-03-15','2020-06-01'].map(date);
function input(evidence=data,asOf=at,extra={}){
 const {snapshot}=buildFormationSignals({evidence,sources:[source],rules,asOf});
 return {snapshot,evidence,sources:[source],cutoffs,...extra};
}
function finish(args,previous=null,size=2){
 let step,count=0;
 do{step=advanceFormationCheckpoint({...args,previous,batchSize:size});previous=step.checkpoint;assert.ok(step.stats.computed<=size);if(++count>250)throw Error('No progress')}while(!step.stats.ready);
 return step;
}
test('bounded prefixes resume, exact replay and full-rebuild equality',()=>{
 const args=input(),one=advanceFormationCheckpoint({...args,batchSize:2});
 assert.equal(one.stats.computed,2);assert.equal(one.stats.pending_tasks,7);assert.equal(one.stats.ready,false);
 assert.throws(()=>completeFormationCheckpoint(args,one.checkpoint));
 const resumed=finish(args,JSON.parse(JSON.stringify(one.checkpoint)));
 assert.deepEqual(completeFormationCheckpoint(args,resumed.checkpoint),buildFormationReconstruction(args));
 const replay=advanceFormationCheckpoint({...args,previous:resumed.checkpoint,batchSize:1});
 assert.equal(replay.stats.computed,0);assert.equal(replay.stats.reused,9);assert.equal(replay.stats.ready,true);
 const bad=structuredClone(replay.checkpoint);bad.entries[0].body.coverage.independent_units++;
 assert.throws(()=>validateFormationCheckpoint(bad));
});
test('late evidence invalidates only visible prefixes; future revision bridge cannot affect earlier prefix',()=>{
 const args=input(),base=finish(args);
 const late=rec('late','2020-02-15','garden topic old synthetic note',later);
 const next=input([...data,late],later);
 const one=advanceFormationCheckpoint({...next,previous:base.checkpoint,batchSize:1});
 assert.equal(one.stats.invalidated,2); // retrospective March and June; old current cutoff replaced
 assert.equal(one.stats.reused,6);assert.equal(one.stats.computed,1);
 assert.equal(one.stats.removed_tasks,1);
 assert.throws(()=>completeFormationCheckpoint(next,base.checkpoint));
 const completed=finish(next,one.checkpoint);
 assert.deepEqual(completeFormationCheckpoint(next,completed.checkpoint),buildFormationReconstruction(next));
 // A later revision of item-0 duplicates item-1, changing the current grouping
 // even though its lexical keys already occur. The old cutoffs are unaffected.
 const bridge=rec('item-0','2020-01-01',data[1].content.text,later,{modified_at:date('2025-01-01')});
 const bridgeInput=input([...data,bridge],later);
 const result=advanceFormationCheckpoint({...bridgeInput,previous:base.checkpoint,batchSize:1});
 assert.equal(result.stats.reused,8);assert.equal(result.stats.invalidated,0);
 assert.deepEqual(completeFormationCheckpoint(bridgeInput,result.checkpoint),buildFormationReconstruction(bridgeInput));
 const policyInput={...args,policy:{minSpanDays:120}};
 const policyStep=advanceFormationCheckpoint({...policyInput,previous:base.checkpoint,batchSize:1});
 assert.equal(policyStep.stats.invalidated,9);assert.equal(policyStep.stats.reused,0);
});
test('persistent encrypted checkpoints resume without partial reconstruction; new signals force replan',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-backfill-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32);let store=new PrivateStore(dir,key);
 const options={sources:[source],recordedAt:at,cutoffs,batchSize:2};
 const commit=()=>store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:at});
 try{
  for(const e of data)store.put(e);commit();
  store.buildFormationSignals({sources:[source],rules,asOf:at});
  const first=store.advanceFormationBackfill(options);
  assert.equal(first.completed_tasks,2);assert.equal(store.readFormationHistory().snapshots.length,0);
  store.close();store=new PrivateStore(dir,key);
  assert.equal(store.readFormationCheckpoint().entries.length,2);
  assert.equal(store.advanceFormationBackfill(options).completed_tasks,4);
  let result;do{result=store.advanceFormationBackfill(options)}while(!result.ready);
  assert.equal(result.reconstruction_inserted,true);
  assert.deepEqual(store.readFormationHistory().snapshots.at(-1).profile,buildFormationReconstruction({...input(),coverage:[{source_id:source.source_id,status:'complete',last_success_at:at,coverage:null}]}));
  assert.equal(store.advanceFormationBackfill(options).reconstruction_inserted,false);
  store.buildFormationGenealogy({sources:[source],recordedAt:at});
  const review=store.prepareFormationReview(),view=store.readFormationReviewView(review.batch_id,{reviewLimit:1});
  assert.ok(view.priority_queue.total>=1);assert.equal(view.priority_queue.selected.length,1);
  store.put(rec('late','2020-02-15','garden topic late',later));commit();
  assert.throws(()=>store.advanceFormationBackfill({...options,recordedAt:later}));
  store.buildFormationSignals({sources:[source],rules,asOf:later});
  const next=store.advanceFormationBackfill({...options,recordedAt:later,batchSize:1});
  assert.ok(next.reused>0);assert.ok(next.invalidated>0);assert.equal(next.ready,false);
  assert.equal(store.readFormationHistory({allowStale:true}).snapshots.length,1);
 }finally{store.close()}
 const path=join(dir,'formation-checkpoint.enc.json'),text=readFileSync(path,'utf8');
 assert.equal(statSync(path).mode&0o777,0o600);assert.ok(!text.includes('Synthetic garden')&&!text.includes(source.person_id));
});
test('review queue prioritizes changed claims, respects limit and never repeats resolved revisions',()=>{
 const e=(id,kind,status)=>({observation_status:'emitted',review_status:status,current_claim:{claim_id:id,revision_id:'rev-'+id,kind,evidence_refs:['fixture']}});
 const entries=[e('new','formation_gate','unreviewed'),e('changed','interest_origin','needs_revalidation'),e('rejected','formation_gate','rejected'),e('held','identity_continuity','held'),e('accepted','formation_gate','accepted_by_self'),e('lower','lineage_relation','unreviewed'),{observation_status:'not_emitted',review_status:'not_emitted',current_claim:null}];
 const q=prioritizeFormationReview({entries},{limit:2});
 assert.deepEqual(q.selected.map(x=>x.claim_id),['changed','new']);assert.equal(q.total,3);assert.equal(q.deferred,1);
 assert.deepEqual(prioritizeFormationReview({entries:[...entries].reverse()},{limit:2}),q);
});
test('provider-scoped sync leaves other sources untouched and allows independent Notion failure',async t=>{
 const root=mkdtempSync(join(tmpdir(),'pie-sync-scope-fixture-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const key=randomBytes(32),cosense={...source,source_id:'fixture-cosense',scope:'public',adapter_id:'cosense-snapshot'},notion={...source,source_id:'fixture-notion',provider:'notion',adapter_id:'notion-pages'};
 const snapshot={asOf:1767225600,pages:{['a'.repeat(24)]:{id:'a'.repeat(24),title:'Synthetic page',created:1767225600,updated:1767225600,sourceHash:'fixture',tags:[],terms:[],links:[],seeds:[{text:'Synthetic excerpt',lineId:'line1',line:2}]}}};
 const file=join(root,'fixture.json');writeFileSync(file,JSON.stringify(snapshot),{mode:0o600});
 const config={schema_version:1,sources:[{source:cosense,options:{project:'example-project',snapshotPath:file}},{source:notion,options:{pageIds:['11111111-1111-4111-8111-111111111111']}}]};
 writeFileSync(join(root,'sources.json'),JSON.stringify(config),{mode:0o600});
 assert.deepEqual(await runLocal(root,key,{now:()=>at,excludeProvider:'notion'}),[{provider:'cosense',status:'complete',count:1,inserted:1}]);
 const store=new PrivateStore(root,key);try{assert.equal(store.coverage(notion.source_id),null);assert.equal(store.coverage(cosense.source_id).status,'complete')}finally{store.close()}
 await assert.rejects(()=>runLocal(root,key,{provider:'notion',excludeProvider:'cosense'}));
 await assert.rejects(()=>runLocal(root,key,{provider:'unknown'}));
 // No token or real network call: select the local provider alone.
 assert.deepEqual(await runLocal(root,key,{now:()=>later,provider:'cosense'}),[{provider:'cosense',status:'complete',count:1,inserted:0}]);
});
