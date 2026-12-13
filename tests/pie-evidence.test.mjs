import test from 'node:test';
import assert from 'node:assert/strict';
import {registry,normalize,ingest,MemoryEvidenceStore} from '../pie/core/evidence.mjs';
import {validateContract} from '../pie/core/validate.mjs';
import {FixtureAdapter} from '../pie/adapters/fixture.mjs';
const providers=['chatgpt','notion','sizu_a','sizu_b','qiita','speakerdeck','github','cosense'];
const sources=providers.map(p=>({source_id:'fixture_'+p,provider:p.startsWith('sizu')?'sizu':p,account_id:'fixture_account_'+p,person_id:'fixture_person',adapter_id:'fixture',scope:'public',enabled:true,capabilities:{delta:true,deletion:false}}));
const raw=(p)=>({external_id:'item_'+p,title:'Synthetic '+p,item_type:'document',text:'Synthetic content '+p,authorship:{kind:'unknown',author_ref:null,ai_contribution:'unknown'},origin:'unknown'});
const time='2026-01-01T00:00:00Z',store=()=>new MemoryEvidenceStore(r=>validateContract('evidence',r));
test('eight source instances share canonical contract and replay without duplicates',async()=>{
 const map=registry(sources),s=store();
 assert.equal(map.size,8);
 for(const source of map.values()){
  assert.ok(validateContract('source',source));
  const adapter=new FixtureAdapter([raw(source.source_id)]);
  const a=await ingest({source,adapter,store:s,now:time});
  assert.equal(a.status,'complete');assert.equal(a.inserted,1);
  const b=await ingest({source,adapter,store:s,cursor:a.cursor,now:'2026-01-02T00:00:00Z'});
  assert.equal(b.status,'complete');assert.equal(b.inserted,0);
 }
 assert.equal(s.all().length,8);assert.equal(map.get('fixture_sizu_a').person_id,map.get('fixture_sizu_b').person_id);
 assert.notEqual(map.get('fixture_sizu_a').account_id,map.get('fixture_sizu_b').account_id);
 assert.ok(s.all().every(e=>!('dividual_id'in e)));
});
test('partial or failed ingestion never advances committed cursor or deletes evidence',async()=>{
 const source=sources[0],s=store();
 const p=await ingest({source,adapter:new FixtureAdapter([raw('a')],{complete:false}),store:s,cursor:'previous',now:time});
 assert.equal(p.status,'partial');assert.equal(p.cursor,'previous');
 const e=await ingest({source,adapter:new FixtureAdapter([raw('b')],{fail:true}),store:s,cursor:'previous',now:time});
 assert.equal(e.status,'error');assert.equal(e.cursor,'previous');assert.equal(s.all().length,1);
});
test('revisions include content and authorship; observations are not independent cross posts',()=>{
 const s=store(),a=raw('a'),first=normalize(a,sources[0],time);
 s.put(first);
 s.put(normalize({...a,text:'changed'},sources[0],time));
 s.put(normalize({...a,authorship:{kind:'curated',author_ref:null,ai_contribution:'unknown'}},sources[0],time));
 s.put(normalize(a,sources[1],time));
 assert.equal(s.all().length,4);assert.equal(s.crossPostCandidates().length,1);
 assert.equal(first.authorship.kind,'unknown');
});
test('reject malformed record, tampered hash, disabled source and duplicate registry ID',()=>{
 const s=store(),e=normalize(raw('a'),sources[0],time);
 assert.throws(()=>s.put({...e,privacy:'public'}));
 assert.throws(()=>s.put({...e,content:{...e.content,text:'tampered'}}));
 assert.throws(()=>normalize(raw('a'),{...sources[0],enabled:false},time));
 assert.throws(()=>registry([sources[0],sources[0]]));
});
test('assertions require evidence and explicit review status',()=>{
 const a={assertion_id:'a',subject_ref:'subject',predicate:'explores',object_ref:'topic',supporting_evidence_refs:['ev_x'],contradicting_evidence_refs:[],confidence:.5,valid_from:null,valid_until:null,generated_at:time,model_version:'fixture',review_status:'hypothesis'};
 assert.ok(validateContract('assertion',a));assert.ok(!validateContract('assertion',{...a,supporting_evidence_refs:[]}));
});
