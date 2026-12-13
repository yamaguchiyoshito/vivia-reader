import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {buildFormationSignals} from '../pie/core/formation-signals.mjs';
import {buildFormationReconstruction,emptyFormationHistory,appendFormationReconstruction} from '../pie/core/formation-reconstruction.mjs';
import {buildFormationGenealogy,emptyGenealogyHistory,appendGenealogyHistory,validateGenealogyHistory} from '../pie/core/formation-genealogy.mjs';
import {validateGenealogyView} from '../pie/core/formation-genealogy-graph.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';

const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const date=d=>d+'T00:00:00.000Z';
const rec=(id,day,text,extra={},observed=at)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:day?date(day):null,origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'},...extra},source,observed);
const rules={schema_version:1,rules:[
 ['object','garden','garden topic'],['object','water','water topic'],['object','forest','forest topic'],
 ['context','workshop','in workshop'],['context','studio','in studio'],['context','lab','in laboratory'],
 ['method','compare','compare plots'],['method','model','model plots'],
 ['objective','create','create habitats'],['commitment','build','built a plot']
].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))};
const data=[
 rec('seed','2020-01-01','garden topic'),
 rec('a','2020-02-01','garden topic in workshop compare plots create habitats built a plot alpha'),
 rec('b','2020-03-01','water topic in workshop compare plots create habitats built a plot beta'),
 rec('c','2020-04-01','forest topic in studio compare plots create habitats built a plot gamma'),
 rec('d','2020-05-01','garden topic in workshop model plots create habitats built a plot delta'),
 rec('e','2020-06-01','water topic in laboratory compare plots create habitats built a plot epsilon')
];
const cutoffs=['2020-01-01','2020-02-01','2020-03-01','2020-04-01','2020-05-01','2020-06-01'].map(date);
function build(evidence=data,{times=cutoffs,asOf=at}={}){
 const {snapshot:signals}=buildFormationSignals({evidence,sources:[source],rules,asOf});
 const profile=buildFormationReconstruction({snapshot:signals,evidence,sources:[source],cutoffs:times});
 const reconstruction=appendFormationReconstruction(emptyFormationHistory(),profile,asOf).snapshots[0];
 return {signals,reconstruction,genealogy:buildFormationGenealogy({reconstruction,signals,evidence,sources:[source]})};
}
const retrospective=x=>x.genealogy.views.retrospective;
const nodes=(v,object,context,method)=>v.nodes.filter(n=>n.object_key==='object:'+object&&n.context_key==='context:'+context&&n.method_key==='method:'+method);
test('interest seed, proto-dividual, continuity, transfer, branching and merging are time-directed candidates',()=>{
 const x=build(),v=retrospective(x),a=nodes(v,'garden','workshop','compare')[0],b=nodes(v,'water','workshop','compare')[0],c=nodes(v,'forest','studio','compare')[0],d=nodes(v,'garden','workshop','model')[0];
 assert.ok(a&&b&&c&&d);assert.equal(a.stage,'proto_dividual_candidate');
 assert.ok(v.edges.some(e=>e.kind==='interest_antecedent_candidate'&&e.to_identity_ref===a.identity_ref));
 assert.ok(v.edges.some(e=>e.kind==='cross_object_continuity_candidate'&&e.from_identity_ref===a.identity_ref&&e.to_identity_ref===b.identity_ref));
 assert.ok(v.edges.some(e=>e.kind==='context_transfer_candidate'&&e.from_identity_ref===a.identity_ref&&e.to_identity_ref===c.identity_ref));
 assert.ok(v.edges.some(e=>e.kind==='method_transition_candidate'&&e.from_identity_ref===a.identity_ref&&e.to_identity_ref===d.identity_ref));
 assert.ok(v.relation_groups.some(g=>g.kind==='branch_candidate'&&g.identity_ref===a.identity_ref));
 assert.ok(v.relation_groups.some(g=>g.kind==='merge_candidate'&&g.identity_ref===c.identity_ref));
 assert.notEqual(a.identity_ref,b.identity_ref);
 const byId=new Map(v.nodes.map(n=>[n.node_ref,n]));
 for(const e of v.edges){
  assert.ok(byId.get(e.from_node_ref).source_cutoff<byId.get(e.to_node_ref).source_cutoff);
  if(e.proof){assert.notEqual(e.proof.from.support_unit_ref,e.proof.to.support_unit_ref);assert.ok(e.proof.to.source_version_at>byId.get(e.from_node_ref).source_cutoff)}
 }
 assert.ok(v.memberships.some(m=>m.evidence_ref===data[1].evidence_id&&m.identity_refs.length>=2));
 assert.ok(v.identities.some(i=>i.ancestry_status==='unknown'));
 assert.ok(x.genealogy.views.known_at_cutoff.nodes.every(n=>n.source_cutoff===at));
 assert.equal(x.genealogy.views.known_at_cutoff.edges.length,0);
});
test('equal-time cues and shared duplicate/revision support do not establish lineage direction',()=>{
 const same=rec('same','2020-02-01','water topic in workshop compare plots create habitats built a plot same');
 const revise=rec('a','2020-02-01','forest topic in studio compare plots create habitats built a plot revision',{modified_at:date('2020-04-01')});
 const v=retrospective(build([data[0],data[1],same,revise]));
 const a=nodes(v,'garden','workshop','compare')[0],b=nodes(v,'water','workshop','compare')[0],c=nodes(v,'forest','studio','compare')[0];
 assert.ok(!v.edges.some(e=>e.from_identity_ref===a.identity_ref&&e.to_identity_ref===b.identity_ref));
 assert.ok(!v.edges.some(e=>e.from_identity_ref===a.identity_ref&&e.to_identity_ref===c.identity_ref));
 const bad=structuredClone(v),edge=bad.edges.find(e=>e.proof);
 assert.ok(edge);edge.to_node_ref=edge.from_node_ref;
 assert.throws(()=>validateGenealogyView(bad));
});
test('stable identity through formation-stage transition, earlier discoveries and multiple clocks',()=>{
 const more=[
  ...data,
  ...['2020-03-15','2020-04-15','2020-05-15','2020-06-15'].map((d,i)=>rec('practice-'+i,d,'garden topic in workshop compare plots create habitats built a plot extra '+i))
 ];
 const x=build(more),v=retrospective(x),versions=nodes(v,'garden','workshop','compare');
 assert.equal(versions[0].stage,'proto_dividual_candidate');assert.equal(versions.at(-1).stage,'formation_candidate');
 assert.equal(new Set(versions.map(n=>n.identity_ref)).size,1);
 assert.ok(v.edges.some(e=>e.kind==='trajectory_progression'&&e.from_identity_ref===versions[0].identity_ref));
 const earlier=rec('earlier','2018-01-01','garden topic early',{},later);
 const y=build([...more,earlier],{asOf:later,times:[date('2018-01-01'),...cutoffs]});
 assert.equal(nodes(retrospective(y),'garden','workshop','compare')[0].identity_ref,versions[0].identity_ref);
 const one=appendGenealogyHistory(emptyGenealogyHistory(),x.genealogy,at);
 const two=appendGenealogyHistory(one,y.genealogy,later);
 assert.equal(two.snapshots.length,2);assert.deepEqual(two.snapshots[0].profile,x.genealogy);
 assert.equal(appendGenealogyHistory(two,y.genealogy,later),two);
 const bad=structuredClone(two);bad.snapshots[0].profile.views.retrospective.nodes[0].stage='fake';
 assert.throws(()=>validateGenealogyHistory(bad));
 assert.throws(()=>buildFormationGenealogy({reconstruction:x.reconstruction,signals:y.signals,evidence:[...more,earlier],sources:[source]}));
});
test('encrypted genealogy history, parent invalidation and idempotent replay',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-genealogy-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32),store=new PrivateStore(dir,key);
 const commit=()=>store.commit({source_id:source.source_id,status:'complete',complete:true,cursor:null,count:1,inserted:1,observed_at:at});
 const input={sources:[source],recordedAt:at};
 try{
  assert.throws(()=>store.buildFormationGenealogy(input));
  for(const e of data)store.put(e);commit();
  store.buildFormationSignals({sources:[source],rules,asOf:at});
  store.buildFormationReconstruction({...input,cutoffs});
  assert.equal(store.buildFormationGenealogy(input).inserted,true);
  assert.equal(store.buildFormationGenealogy({...input,recordedAt:later}).inserted,false);
  store.put(rec('new','2019-01-01','garden topic new'));commit();
  assert.throws(()=>store.readFormationGenealogyHistory());
  assert.equal(store.readFormationGenealogyHistory({allowStale:true}).snapshots.length,1);
  store.buildFormationSignals({sources:[source],rules,asOf:later});
  store.buildFormationReconstruction({...input,recordedAt:later,cutoffs});
  assert.equal(store.buildFormationGenealogy({...input,recordedAt:later}).snapshots,2);
 }finally{store.close()}
 const path=join(dir,'formation-genealogy.enc.json'),text=readFileSync(path,'utf8');
 assert.equal(statSync(path).mode&0o777,0o600);assert.ok(!text.includes('object:garden')&&!text.includes(source.person_id));
 const reopened=new PrivateStore(dir,key);try{assert.equal(reopened.readFormationGenealogyHistory().snapshots.length,2)}finally{reopened.close()}
});
