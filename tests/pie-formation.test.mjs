import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {anchor,segments} from '../pie/core/graph-evidence.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {emptyFormationLedger,appendFormationEvents,validateFormationLedger,projectFormation} from '../pie/core/formation-ledger.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const record=(id,text,extra={})=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:'2020-01-01T00:00:00Z',origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'},...extra},source,at);
const a=record('a','Synthetic interest in a fictional garden');
const b=record('b','Synthetic earlier interest in a fictional garden',{created_at:'2018-01-01T00:00:00Z'});
const payload=(e=a,extra={})=>({trajectory_ref:'fixture-trajectory',dividual_ref:null,event_type:'INTEREST_EMERGED',valid_time:{from:'2020-01-01',to:'2020-01-01',precision:'day',basis:'inferred'},assertion_type:'inference',explanation:'Synthetic hypothesis',evidence_anchors:[anchor(e,segments(e)[0],0,segments(e)[0].text.length)],supersedes:[],...extra});
const append=(ledger,payloads,recordedAt=at,evidence=[a,b],sources=[source])=>appendFormationEvents({ledger,payloads,recordedAt,evidence,sources});

test('stable replay, historical correction and knowledge-time projection',()=>{
 const initial=append(emptyFormationLedger(source.person_id),[payload()]);
 assert.equal(append(initial,[payload()],later),initial);
 const old=initial.entries[0];
 const corrected=append(initial,[payload(b,{valid_time:{from:'2018-01-01',to:'2018-01-01',precision:'day',basis:'inferred'},supersedes:[old.event_id]})],later);
 assert.equal(corrected.entries.length,2);
 assert.deepEqual(projectFormation(corrected,at),[old]);
 assert.equal(projectFormation(corrected,later)[0].payload.valid_time.from,'2018-01-01');
 assert.deepEqual(validateFormationLedger(corrected),corrected);
 const tampered=structuredClone(corrected);tampered.entries[0].payload.explanation='tampered';
 assert.throws(()=>validateFormationLedger(tampered));
 assert.throws(()=>append(corrected,[payload(b,{supersedes:[old.event_id]})],later));
});
test('reject unsupported evidence, time, scope and forged anchors',()=>{
 const empty=emptyFormationLedger(source.person_id);
 const bad=payload();bad.evidence_anchors[0].quote='fabricated';
 assert.throws(()=>append(empty,[bad]));
 for(const e of [record('quote','> quoted text'),record('external','Synthetic external text',{authorship:{kind:'other_authored',author_ref:null,ai_contribution:'none'}}),record('ai','Synthetic AI text',{authorship:{kind:'ai_generated',author_ref:null,ai_contribution:'generated'}})]){
  assert.throws(()=>append(empty,[payload(e)],at,[e]));
 }
 assert.throws(()=>append(empty,[payload()],at,[a],[{...source,person_id:'another'}]));
 assert.throws(()=>append(empty,[payload(a,{dividual_ref:'div_'+'a'.repeat(64)})]));
 assert.throws(()=>append(empty,[payload(a,{valid_time:{from:'2020-02-30',to:'2020-02-30',precision:'day',basis:'inferred'}})]));
 assert.throws(()=>append(empty,[payload(a,{valid_time:{from:'2027-01-01',to:'2027-01-01',precision:'day',basis:'inferred'}})]));
 assert.throws(()=>append(empty,[payload(a,{assertion_type:'observation'})]));
 const observation=payload(a,{event_type:'EVIDENCE_OBSERVED',assertion_type:'observation',valid_time:{from:'2020-01-01',to:'2020-01-01',precision:'day',basis:'source_metadata'}});
 assert.equal(append(empty,[observation]).entries.length,1);
 assert.throws(()=>append(empty,[{...observation,valid_time:{from:'2019-01-01',to:'2019-01-01',precision:'day',basis:'source_metadata'}}]));
 const undated=record('undated','Synthetic undated document',{created_at:null});
 assert.equal(append(empty,[payload(undated,{event_type:'EVIDENCE_OBSERVED',assertion_type:'observation',valid_time:{from:null,to:null,precision:'unknown',basis:'unknown'}})],at,[undated]).entries.length,1);
});
test('private store atomic append, committed evidence, encryption and recovery',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-formation-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32),store=new PrivateStore(dir,key);
 const input={personRef:source.person_id,payloads:[payload()],recordedAt:at,sources:[source]};
 try{
  store.put(a);assert.throws(()=>store.appendFormation(input));assert.equal(store.readFormationLedger(),null);
  store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:at});
  assert.equal(store.appendFormation(input),true);
  assert.equal(store.appendFormation({...input,recordedAt:later}),false);
  assert.throws(()=>store.appendFormation({...input,personRef:'another'}));
  const bad=payload();bad.evidence_anchors[0].quote='forged';
  assert.throws(()=>store.appendFormation({...input,payloads:[bad]}));
  assert.equal(store.readFormationLedger().entries.length,1);
 }finally{store.close()}
 const file=join(dir,'formation-ledger.enc.json'),body=readFileSync(file,'utf8');
 assert.equal(statSync(file).mode&0o777,0o600);
 assert.ok(!body.includes(a.content.text)&&!body.includes(source.person_id));
 const reopened=new PrivateStore(dir,key);
 try{assert.equal(reopened.readFormationLedger().entries.length,1)}finally{reopened.close()}
 const envelope=JSON.parse(body);envelope.tag=Buffer.alloc(16,1).toString('base64');writeFileSync(file,JSON.stringify(envelope),{mode:0o600});
 const corrupt=new PrivateStore(dir,key);try{assert.throws(()=>corrupt.readFormationLedger())}finally{corrupt.close()}
});
