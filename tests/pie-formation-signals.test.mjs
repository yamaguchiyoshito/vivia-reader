import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {anchor,segments} from '../pie/core/graph-evidence.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {AXES,buildFormationSignals,formationSourceTime} from '../pie/core/formation-signals.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const record=(id,text,extra={},observed=at)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:'2020-01-01T00:00:00Z',origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'},...extra},source,observed);
const rules={schema_version:1,rules:AXES.map(axis=>({axis,key:axis,label:'Synthetic '+axis,aliases:[axis+' fixture']}))};
const body=AXES.map(axis=>axis+' fixture').join('\n');
const a=record('a',body+'\n> objective fixture\n~~~\nmethod fixture\n~~~');
const b=record('b','object fixture and novel synthetic idea',{created_at:'2018-01-01T00:00:00Z',modified_at:'2025-05-01T00:00:00Z'},later);
const proposal={schema_version:1,producer:{name:'fixture',model_version:'1',prompt_version:'1'},signals:[{axis:'objective',key:'novel',label:'Synthetic novel objective',anchor:anchor(b,segments(b)[0],19,b.content.text.length),explanation:'Synthetic interpretation'}]};
const build=(options={})=>buildFormationSignals({evidence:[a,b],sources:[source],rules,asOf:later,...options});

test('seven axes, exact anchors, quoted and fenced content excluded',()=>{
 const {snapshot,stats}=build({evidence:[a]});
 assert.equal(stats.signals,7);
 assert.deepEqual(snapshot.entries[0].lexical.map(s=>s.axis).sort(),[...AXES].sort());
 for(const s of snapshot.entries[0].lexical)assert.equal(a.content.text.slice(s.anchor.start,s.anchor.end),s.anchor.quote);
 assert.ok(snapshot.entries[0].lexical.every(s=>s.review_status==='hypothesis'));
 const notDirect=[record('q','object fixture',{authorship:{kind:'quoted',author_ref:null,ai_contribution:'none'}}),record('ai','objective fixture',{authorship:{kind:'ai_generated',author_ref:null,ai_contribution:'generated'}}),record('unknown','object fixture',{authorship:{kind:'unknown',author_ref:null,ai_contribution:'unknown'}})];
 assert.equal(build({evidence:notDirect}).stats.eligible_records,0);
});
test('cache replay, independent unit regrouping, late arrival and version bounds',()=>{
 const first=build({asOf:at});assert.equal(first.stats.cache_misses,1);
 const incremental=build({previous:first.snapshot});assert.equal(incremental.stats.cache_hits,1);assert.equal(incremental.stats.cache_misses,1);
 assert.deepEqual(incremental.snapshot,build().snapshot);
 assert.equal(formationSourceTime(b).version_bound_at,'2025-05-01T00:00:00.000Z');
 assert.equal(formationSourceTime(record('undated','object fixture',{created_at:null})).version_bound_at,null);
 const copy=record('copy',a.content.text);
 const duplicate=build({evidence:[a,copy],previous:first.snapshot});
 assert.equal(duplicate.snapshot.coverage.independent_units,1);
 const revised=record('a','object fixture revised',{modified_at:'2025-01-01T00:00:00Z'});
 assert.equal(build({evidence:[revised],previous:first.snapshot}).stats.cache_misses,1);
 const editedRules={...rules,rules:rules.rules.slice(0,1)};
 assert.equal(build({evidence:[a],rules:editedRules,previous:first.snapshot}).stats.cache_misses,1);
});
test('semantic proposals validate anchors, labels, producer and time; version changes invalidate analysis key',()=>{
 const first=build({proposals:proposal}),next=build({previous:first.snapshot,proposals:{...proposal,producer:{...proposal.producer,prompt_version:'2'}}});
 const entry=s=>s.entries.find(e=>e.evidence_ref===b.evidence_id);
 assert.equal(entry(first.snapshot).semantic.length,1);
 assert.notEqual(entry(first.snapshot).analysis_key,entry(next.snapshot).analysis_key);
 assert.equal(next.stats.cache_hits,2);
 assert.equal(entry(build({previous:first.snapshot}).snapshot).semantic.length,0);
 const bad=structuredClone(proposal);bad.signals[0].anchor.quote='forged';
 assert.throws(()=>build({proposals:bad}));
 assert.throws(()=>build({asOf:at,proposals:proposal}));
 const badLabel=structuredClone(proposal);badLabel.signals[0].key='objective';
 assert.throws(()=>build({proposals:badLabel}));
 const invalid=structuredClone(first.snapshot);invalid.entries.find(e=>e.lexical.length).lexical[0].anchor.quote='forged';
 assert.throws(()=>build({previous:invalid}));
});
test('encrypted cache uses committed evidence, invalidation and atomic failures',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-signal-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32),store=new PrivateStore(dir,key),input={sources:[source],rules,asOf:later};
 const commit=()=>store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:later});
 try{
  store.put(a);assert.throws(()=>store.buildFormationSignals(input));commit();
  assert.equal(store.buildFormationSignals(input).cache_misses,1);
  assert.equal(store.buildFormationSignals(input).cache_hits,1);
  const old=store.readFormationSignals();
  assert.throws(()=>store.buildFormationSignals({...input,proposals:proposal}));
  assert.deepEqual(store.readFormationSignals(),old);
  store.put(b);commit();assert.throws(()=>store.readFormationSignals());
  assert.equal(store.buildFormationSignals({...input,proposals:proposal}).cache_hits,1);
  assert.equal(store.readFormationSignals().entries.length,2);
 }finally{store.close()}
 const path=join(dir,'formation-signals.enc.json'),text=readFileSync(path,'utf8');
 assert.equal(statSync(path).mode&0o777,0o600);assert.ok(!text.includes('Synthetic novel objective')&&!text.includes(source.person_id));
 const next=new PrivateStore(dir,key);try{assert.equal(next.readFormationSignals().entries.length,2)}finally{next.close()}
});
