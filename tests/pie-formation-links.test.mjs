import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {anchor,segments} from '../pie/core/graph-evidence.mjs';
import {buildFormationSignals} from '../pie/core/formation-signals.mjs';
import {buildFormationReconstruction} from '../pie/core/formation-reconstruction.mjs';
import {buildFormationTemporalLinks,emptyTemporalLinkHistory,appendTemporalLinkHistory,validateTemporalLinkHistory,validateTemporalLinkProfile} from '../pie/core/formation-temporal-linking.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const day=d=>d+'T00:00:00.000Z';
const rec=(id,d,body,extra={},observed=at)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text:body,created_at:d?day(d):null,origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'},...extra},source,observed);
const signalRules={schema_version:1,rules:[
 ['object','garden','garden topic'],['objective','create','create habitats'],['method','compare','compare plots'],['commitment','build','built a plot'],['object','ocean','ocean topic'],['method','measure','measure tides']
].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))};
const bridge=(key,kind,from_key,to_key,max_gap_days=3650)=>({key,kind,from_key,to_key,max_gap_days,rationale:'Synthetic explicit conceptual association'});
const rules={schema_version:1,scopes:[{key:'garden',label:'Synthetic garden scope',bridges:[
 bridge('purpose','purpose','object:garden','objective:create'),bridge('approach','approach','objective:create','method:compare'),bridge('execution','execution','method:compare','commitment:build')
]}]};
const data=[rec('a','2020-01-01','garden topic'),rec('b','2020-02-01','create habitats'),rec('c','2020-03-01','compare plots'),rec('d','2020-04-01','built a plot'),rec('e','2020-03-01','ocean topic measure tides')];
function input(evidence=data,asOf=at,extra={}){
 const {signalProposals=null,...rest}=extra;
 const {snapshot}=buildFormationSignals({evidence,sources:[source],rules:signalRules,proposals:signalProposals,asOf});
 return {snapshot,evidence,sources:[source],rules,...rest};
}
const retro=p=>p.views.retrospective;
test('distributed objective/method/action are linked without changing formation gates or crossing an unconfigured topic',()=>{
 const args=input(),p=buildFormationTemporalLinks(args),v=retro(p);
 assert.equal(v.links.length,3);
 assert.ok(v.links.every(e=>e.independence==='distinct_support_units'&&e.review_status==='hypothesis'));
 assert.deepEqual(v.scopes[0].axes,['commitment','method','object','objective']);
 assert.equal(v.scopes[0].components.length,1);assert.equal(v.scopes[0].independent_units,4);
 assert.equal(p.signal_catalog.length,4);assert.ok(!p.signal_catalog.some(s=>s.key==='ocean'||s.key==='measure'));
 const base=buildFormationReconstruction(args);
 assert.equal(base.current.tracks.find(t=>t.object_key==='object:garden').formation_candidates.length,0);
 assert.equal(p.views.known_at_cutoff.links.length,3);
 assert.deepEqual(buildFormationTemporalLinks(args),p);
});
test('same unit association is not independent corroboration; same-day and future records cannot establish order',()=>{
 const common={item_type:'chatgpt_user_message'};
 const records=data.slice(0,4).map((e,i)=>rec('conversation:unresolved:message:'+i,e.time.created_at.slice(0,10),JSON.stringify({text:e.content.text}),common));
 const p=buildFormationTemporalLinks(input(records));
 assert.equal(retro(p).links.length,3);assert.equal(retro(p).scopes[0].distinct_unit_links,0);assert.equal(retro(p).scopes[0].shared_or_unresolved_links,3);assert.equal(retro(p).scopes[0].independent_units,1);
 const same=rec('same','2020-02-01','compare plots same day');
 const revised=rec('revision','2019-01-01','create habitats revised',{modified_at:day('2025-01-01')});
 const undated=rec('undated',null,'compare plots unknown');
 const early=buildFormationTemporalLinks(input([...data,same,revised,undated],at,{cutoff:day('2020-02-01')}));
 assert.equal(retro(early).links.length,1);assert.ok(retro(early).coverage.same_day_unordered_pairs>0);
 assert.equal(early.views.known_at_cutoff.links.length,0);assert.equal(early.coverage.undated_records,1);
 const short={...rules,scopes:[{...rules.scopes[0],bridges:[bridge('purpose','purpose','object:garden','objective:create',10)]}]};
 assert.equal(retro(buildFormationTemporalLinks(input(data,at,{rules:short}))).links.length,0);
});
test('late duplicate bridge changes only visible support grouping; both clocks avoid future knowledge',()=>{
 const before=buildFormationTemporalLinks(input(data,at,{cutoff:day('2020-04-01')}));
 const late=rec('b','2020-02-01',data[2].content.text,{modified_at:day('2020-03-01')},later);
 const after=buildFormationTemporalLinks(input([...data,late],later,{cutoff:day('2020-04-01')}));
 assert.equal(retro(before).links.find(e=>e.kind==='approach').independence,'distinct_support_units');
 assert.ok(retro(after).links.filter(e=>e.kind==='approach').some(e=>e.independence==='shared_or_unresolved_unit'));
 assert.equal(after.views.known_at_cutoff.links.length,0);
 const earlier=buildFormationTemporalLinks(input([...data,late],later,{cutoff:day('2020-02-01')}));
 assert.equal(retro(earlier).links.length,1);assert.equal(retro(earlier).links[0].independence,'distinct_support_units');
});
test('explicit semantic proposal is present-day only and requires actual compatible available endpoints',()=>{
 const sp={schema_version:1,producer:{name:'fixture',model_version:'1',prompt_version:'1'},signals:[{axis:'method',key:'novel',label:'Synthetic novel method',anchor:anchor(data[2],segments(data[2])[0],0,data[2].content.text.length),explanation:'Synthetic interpretation'}]};
 const args=input(data,at,{signalProposals:sp});
 const rows=args.snapshot.entries.flatMap(e=>[...e.lexical,...e.semantic]);
 const from=rows.find(s=>s.key==='create'),to=rows.find(s=>s.key==='novel');
 const proposal={schema_version:1,producer:{name:'fixture',model_version:'1',prompt_version:'1'},proposed_at:at,links:[{scope_key:'garden',kind:'approach',from_signal_ref:from.signal_id,to_signal_ref:to.signal_id,explanation:'Synthetic cross-record interpretation'}]};
 const p=buildFormationTemporalLinks({...args,proposals:proposal});
 assert.equal(retro(p).links.length,4);assert.equal(p.views.known_at_cutoff.links.length,3);
 assert.equal(retro(buildFormationTemporalLinks({...args,proposals:proposal,cutoff:day('2020-04-01')})).links.length,3);
 assert.throws(()=>buildFormationTemporalLinks({...args,proposals:{...proposal,proposed_at:day('2020-04-01')}}));
 assert.throws(()=>buildFormationTemporalLinks({...args,proposals:{...proposal,links:[{...proposal.links[0],to_signal_ref:'fs_'+'0'.repeat(64)}]}}));
 assert.throws(()=>buildFormationTemporalLinks({...args,rules:{schema_version:1,scopes:[{...rules.scopes[0],bridges:[bridge('bad','execution','object:garden','object:ocean')]}]}}));
 const tamper=structuredClone(p);tamper.views.retrospective.links[0].from.source_version_at=day('2025-01-01');assert.throws(()=>validateTemporalLinkProfile(tamper));
});
test('encrypted separate history, idempotence, stale parent and no automatic profile or review mutation',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-links-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const k=randomBytes(32),store=new PrivateStore(dir,k);
 const commit=()=>store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:at});
 const options={sources:[source],rules,recordedAt:at};
 try{
  assert.throws(()=>store.buildFormationLinks(options));
  for(const e of data)store.put(e);commit();store.buildFormationSignals({sources:[source],rules:signalRules,asOf:at});
  assert.equal(store.buildFormationLinks(options).links,3);assert.equal(store.buildFormationLinks({...options,recordedAt:later}).inserted,false);
  assert.equal(store.readFormationHistory().snapshots.length,0);assert.equal(store.readFormationReviewLedger().events.length,0);assert.equal(store.readFormationLedger(),null);
  store.put(rec('new','2019-01-01','garden topic earlier',{},later));commit();assert.throws(()=>store.readFormationLinkHistory());
  assert.equal(store.readFormationLinkHistory({allowStale:true}).snapshots.length,1);
  store.buildFormationSignals({sources:[source],rules:signalRules,asOf:later});assert.equal(store.buildFormationLinks({...options,recordedAt:later}).snapshots,2);
 }finally{store.close()}
 const path=join(dir,'formation-links.enc.json'),body=readFileSync(path,'utf8');assert.equal(statSync(path).mode&0o777,0o600);assert.ok(!body.includes('Synthetic garden')&&!body.includes(source.person_id));
 const next=new PrivateStore(dir,k);
 try{
  const h=next.readFormationLinkHistory();assert.equal(h.snapshots.length,2);
  const bad=structuredClone(h);bad.snapshots[0].profile.views.retrospective.links[0].independence='forged';assert.throws(()=>validateTemporalLinkHistory(bad));
  assert.equal(appendTemporalLinkHistory(h,h.snapshots.at(-1).profile,later),h);assert.equal(emptyTemporalLinkHistory().snapshots.length,0);
 }finally{next.close()}
});
