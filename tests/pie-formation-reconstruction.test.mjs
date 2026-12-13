import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {canonical,hash,anchor,segments} from '../pie/core/graph-evidence.mjs';
import {buildFormationSignals} from '../pie/core/formation-signals.mjs';
import {buildFormationReconstruction,emptyFormationHistory,appendFormationReconstruction,validateFormationHistory} from '../pie/core/formation-reconstruction.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const date=d=>d+'T00:00:00.000Z';
const rec=(id,day,text,extra={},observed=at)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:day?date(day):null,origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'},...extra},source,observed);
const rules={schema_version:1,rules:[
 ['object','garden','garden topic'],['objective','collect','collect seeds'],['objective','create','create habitats'],['context','workshop','in workshop'],['method','compare','compare plots'],['commitment','build','built a plot']
].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))};
const base=[
 rec('a','2020-01-01','garden topic'),
 rec('b','2020-02-01','garden topic in workshop compare plots collect seeds built a plot alpha'),
 rec('c','2020-03-01','garden topic in workshop compare plots collect seeds built a plot beta'),
 rec('d','2020-04-01','garden topic in workshop compare plots create habitats built a plot gamma'),
 rec('e','2020-05-01','garden topic in workshop compare plots create habitats built a plot delta'),
 rec('f','2020-06-01','garden topic in workshop compare plots create habitats built a plot epsilon')
];
const future=rec('future','2019-01-01','garden topic create habitats future revision',{modified_at:date('2025-01-01')});
const undated=rec('undated',null,'garden topic collect seeds undated');
const cutoffs=[date('2020-01-01'),date('2020-03-01'),date('2020-06-15')];
function build(evidence=base,options={}){
 const {proposals=null,...rest}=options;
 const {snapshot}=buildFormationSignals({evidence,sources:[source],rules,asOf:at,proposals});
 return buildFormationReconstruction({snapshot,evidence,sources:[source],cutoffs,...rest});
}
const track=p=>p.tracks.find(t=>t.object_key==='object:garden');
test('annotated timeline: emergence, recurring objectives, practice gate and objective distribution shift',()=>{
 const x=build(),first=track(x.prefixes[0].retrospective),mid=track(x.prefixes[1].retrospective),last=track(x.prefixes[2].retrospective);
 assert.equal(first.first_version_at,date('2020-01-01'));assert.equal(first.formation_candidates.length,0);
 assert.equal(mid.formation_candidates[0].stage,'contextual_practice_candidate');
 const formed=last.formation_candidates[0];assert.equal(formed.stage,'formation_candidate');assert.equal(formed.units,5);
 assert.ok(Object.values(formed.gates).every(Boolean));
 assert.deepEqual(last.objectives.map(o=>o.key),['objective:collect','objective:create']);
 assert.ok(last.change_candidates.some(c=>c.window_days===90&&c.divergence>0.9));
 assert.equal(x.prefixes[2].known_at_cutoff.tracks.length,0);
 assert.ok(x.event_proposals.some(e=>e.event_type==='DIVIDUAL_FORMED'&&e.assertion_type==='inference'&&e.valid_time.from===null));
 const origin=x.event_proposals.find(e=>e.event_type==='INTEREST_EMERGED');
 assert.deepEqual(origin.evidence_anchors.map(a=>a.evidence_id),[base[0].evidence_id]);
});
test('source cutoffs exclude future revisions, missing dates, semantic hindsight and future duplicate bridges',()=>{
 const initial=build(base);
 const proposals={schema_version:1,producer:{name:'fixture',model_version:'1',prompt_version:'1'},signals:[{axis:'objective',key:'invented',label:'Synthetic invented',anchor:anchor(base[0],segments(base[0])[0],0,base[0].content.text.length),explanation:'Synthetic retrospective interpretation'}]};
 // A later revision of b duplicates c, so global support unit grouping would
 // incorrectly reduce independent support in a prefix if reused there.
 const bridge=rec('b','2020-02-01',base[2].content.text,{modified_at:date('2025-02-01')});
 const extra=build([...base,future,undated,bridge],{proposals});
 assert.deepEqual(extra.prefixes,initial.prefixes);
 assert.equal(extra.coverage.undated_records,1);
 assert.ok(!extra.prefixes[2].retrospective.tracks[0].objectives.some(o=>o.key==='objective:invented'));
 const known=rec('known','2020-01-01','garden topic known',{},date('2020-01-01'));
 const p=build([known,base[0]]);
 assert.equal(track(p.prefixes[0].known_at_cutoff).units,1);
 assert.equal(track(p.prefixes[0].retrospective).units,2);
});
test('current profile changes backward search, never the forward prefixes; disagreements retained',()=>{
 const makeTarget=(id,refs)=>({dividual_id:'div_'+id.repeat(64),label:'Synthetic current hypothesis',context_refs:['context:fixture'],evidence_refs:refs,review_status:'hypothesis',confidence:0.5});
 const d={privacy:'private',engine_version:'pie-dividual-v1',person_ref:source.person_id,generated_at:at,corpus_hash:hash(canonical(base.map(e=>e.evidence_id).sort())),dividuals:[makeTarget('a',[base[5].evidence_id]),makeTarget('b',[base[0].evidence_id])]};
 const x=build(base,{dividual:d}),forward=build();
 assert.deepEqual(x.prefixes,forward.prefixes);
 assert.deepEqual(x.current,forward.current);
 assert.ok(x.backward[0].matches.some(m=>m.evidence_ref===base[0].evidence_id&&m.kind==='object_only_candidate'));
 assert.ok(x.reconciliation.some(r=>r.kind==='convergent_candidate'&&r.convergent_candidate_refs.length===1));
 assert.ok(x.reconciliation.some(r=>r.kind==='partial_or_competing_hypothesis'));
 assert.throws(()=>build(base,{dividual:{...d,corpus_hash:'0'.repeat(64)}}));
});
test('duplicate revisions do not create formation and separate context/method spans do not qualify',()=>{
 const copy=rec('copy','2020-07-01',base[1].content.text);
 const revised=rec('b','2020-02-01',base[1].content.text+' revised',{modified_at:date('2020-08-01')});
 const far=rec('far','2020-02-01','garden topic in workshop '+('x'.repeat(300))+' compare plots collect seeds built a plot');
 const x=build([base[0],base[1],copy,revised,far]);
 const candidates=track(x.current).formation_candidates;
 assert.equal(candidates[0].units,1);assert.notEqual(candidates[0].stage,'formation_candidate');
});
test('history preserves previous interpretation and refuses tampering',()=>{
 const first=build(),one=appendFormationReconstruction(emptyFormationHistory(),first,at);
 assert.equal(appendFormationReconstruction(one,first,later),one);
 const earlier=rec('earlier','2018-01-01','garden topic earlier');
 const next=appendFormationReconstruction(one,build([...base,earlier]),later);
 assert.equal(next.snapshots.length,2);
 assert.equal(track(next.snapshots[0].profile.current).first_version_at,date('2020-01-01'));
 assert.equal(track(next.snapshots[1].profile.current).first_version_at,date('2018-01-01'));
 const bad=structuredClone(next);bad.snapshots[0].profile.person_ref='other';
 assert.throws(()=>validateFormationHistory(bad));
});
test('encrypted reconstruction uses committed signals; stale data and failed rebuild preserve history',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-reconstruction-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32),store=new PrivateStore(dir,key),input={sources:[source],recordedAt:at,cutoffs};
 const commit=()=>store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:at});
 try{
  assert.throws(()=>store.buildFormationReconstruction(input));
  for(const e of base)store.put(e);commit();
  store.buildFormationSignals({sources:[source],rules,asOf:at});
  assert.equal(store.buildFormationReconstruction(input).inserted,true);
  assert.equal(store.buildFormationReconstruction({...input,recordedAt:later}).inserted,false);
  assert.throws(()=>store.buildFormationReconstruction({...input,cutoffs:[later]}));
  assert.equal(store.readFormationHistory().snapshots.length,1);
  store.put(future);commit();assert.throws(()=>store.readFormationHistory());
  assert.equal(store.readFormationHistory({allowStale:true}).snapshots.length,1);
  store.buildFormationSignals({sources:[source],rules,asOf:at});
  assert.equal(store.buildFormationReconstruction({...input,recordedAt:later}).snapshots,2);
 }finally{store.close()}
 const path=join(dir,'formation-reconstruction.enc.json'),body=readFileSync(path,'utf8');
 assert.equal(statSync(path).mode&0o777,0o600);assert.ok(!body.includes('Synthetic garden')&&!body.includes(source.person_id));
 const reopened=new PrivateStore(dir,key);try{assert.equal(reopened.readFormationHistory().snapshots.length,2)}finally{reopened.close()}
});
