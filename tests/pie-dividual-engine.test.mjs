import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {segments,anchor} from '../pie/core/graph-evidence.mjs';
import {generateGraph} from '../pie/core/interest-graph.mjs';
import {generateDividualGraph} from '../pie/core/dividual-engine.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {runLocal} from '../pie/core/sync.mjs';
import {buildLocalGraph} from '../pie/core/build-graph.mjs';
import {buildLocalDividualGraph} from '../pie/core/build-dividuals.mjs';

const day1='2026-01-01T00:00:00Z',day2='2026-01-02T00:00:00Z',at='2026-01-03T00:00:00Z',later='2026-01-04T00:00:00Z';
const source=(id,provider=id,adapter_id='fixture')=>({source_id:id,provider,account_id:'fixture-account-'+id,person_id:'fixture-person',adapter_id,scope:provider==='chatgpt'?'restricted':'public',enabled:true,capabilities:{delta:false,deletion:false}});
const sources=[source('chatgpt'),source('sizu-a','sizu'),source('sizu-b','sizu'),source('github'),source('cosense')];
const by=id=>sources.find(s=>s.source_id===id);
const auth={kind:'self_authored',author_ref:'fixture-person',ai_contribution:'none'};
const make=(id,external_id,text,date=day1,extra={})=>normalize({external_id,title:'Synthetic item',item_type:'document',created_at:date,text,authorship:auth,origin:'human',...extra},by(id),at);
const graphRules={schema_version:1,terms:[{key:'comparison',node_type:'practice',label:'構造比較',aliases:['構造比較']},{key:'systems',node_type:'interest',label:'秩序',aliases:['秩序']}]};
const rules={schema_version:1,contexts:[{key:'making',label:'制作',dimension:'activity',aliases:['作品制作の場で']},{key:'discussion',label:'対話',dimension:'relationship',aliases:['読書会で']}],expressions:[{key:'analogy',label:'比喩の提示',aliases:['比喩として']},{key:'example',label:'具体例の提示',aliases:['具体例として']}]};
const build=(evidence,opts={})=>{
 const ss=opts.sources??sources,asOf=opts.asOf??at;
 const graph=opts.graph??generateGraph({evidence,sources:ss,rules:graphRules,asOf});
 return generateDividualGraph({evidence,sources:ss,graph,rules:opts.rules??rules,proposals:opts.proposals??null,asOf});
};
const pattern=(s,i,date=day1)=>make(s,'item:'+i,'作品制作の場で、構造比較を用いる。比喩として秩序を検討する。事例'+i,date);
const directThree=()=>[pattern('sizu-a',1,day1),pattern('sizu-b',2,day2),pattern('github',3,day2)];

test('recurring context plus practice or expression yields overlapping hypotheses across account boundaries',()=>{
 const e=directThree(),g=build(e);
 assert.deepEqual(g,build([...e].reverse()));
 assert.equal(g.contexts.length,1);assert.equal(g.dividuals.length,2);
 assert.equal(g.coverage.assigned_records,3);
 assert.ok(g.dividuals.every(d=>d.review_status==='hypothesis'&&d.context_refs.length===1));
 for(const d of g.dividuals){
  const o=g.dividual_observations[d.dividual_id];
  assert.equal(o.support_units.length,3);assert.equal(o.dates.length,2);
  assert.deepEqual(o.source_families,['github','sizu']);
  assert.ok(o.related_nodes.some(n=>n.node_ref==='interest:systems'));
  assert.ok(!d.dividual_id.includes('fixture-account'));
 }
 assert.ok(g.memberships.every(m=>m.dividual_refs.length===2));
 assert.ok(g.relations.some(r=>r.kind==='merge_review'));
 assert.ok(g.relations.some(r=>r.kind==='overlap_candidate'));
 const more=pattern('sizu-a',4,day2);
 assert.deepEqual(build([...e,more]).dividuals.map(d=>d.dividual_id),g.dividuals.map(d=>d.dividual_id));
});
test('account or subject alone cannot define a dividual; unassigned records remain available',()=>{
 const e=[make('sizu-a','a','秩序の構造比較。'),make('sizu-b','b','秩序を考える。'),make('github','c','作品制作の場で秩序を調べる。',day2)];
 const g=build(e);assert.equal(g.contexts.length,1);assert.equal(g.dividuals.length,0);assert.equal(g.unassigned_evidence_refs.length,3);
});
test('same support unit and same date cannot satisfy independent recurrence',()=>{
 const messages=[1,2,3].map(i=>make('chatgpt','conversation:c1:message:m'+i,JSON.stringify({text:'作品制作の場で構造比較を行う。比喩として事例'+i+'を用いる。'}),i===1?day1:day2,{item_type:'chatgpt_user_message',authorship:{kind:'unknown',author_ref:null,ai_contribution:'unknown'}}));
 const g=build(messages);assert.equal(g.dividuals.length,0);assert.ok(g.review_queue.every(r=>r.support_units.length===1));
 assert.equal(build([pattern('sizu-a',1),pattern('sizu-b',2),pattern('github',3)]).dividuals.length,0);
 const same='作品制作の場で構造比較を利用する。比喩として同一の文章を異なるサイトにも掲載するための合成データである。';
 const copies=[make('sizu-a','p1',same,day1),make('sizu-b','p2',same,day2),make('github','p3',same,day2)];
 assert.equal(build(copies).dividuals.length,0);
});
test('metadata, unverified authorship, quoted spans and machine lineage cannot satisfy recurrence',()=>{
 const e=[
  make('github','repo:1',JSON.stringify({name:'作品制作の場で構造比較',topics:[]}),day1,{item_type:'repository_metadata'}),
  make('sizu-a','p1','作品制作の場で構造比較。',day1,{origin:'unknown',authorship:{kind:'unknown',author_ref:null,ai_contribution:'unknown'}}),
  make('sizu-b','p2','作品制作の場で構造比較。',day2,{authorship:{...auth,author_ref:'another-person'}}),
  make('github','p3','作品制作の場で構造比較。',day2,{lineage_refs:['feedback:2026-01-02-G01']}),
  make('chatgpt','p4','> 作品制作の場で構造比較。',day1),
  make('chatgpt','p5','作品制作の場で。'+'離'.repeat(300)+'構造比較。',day2),
  make('chatgpt','p6','作品制作の場で構造比較。',day2,{origin:'assistant'})
 ];
 const g=build(e);assert.equal(g.dividuals.length,0);assert.equal(g.coverage.assigned_records,0);
});
test('shared practice across contexts is a reuse hypothesis, not causal transfer or identity merge',()=>{
 const e=[...directThree(),...[
  ['sizu-a',4,day1],['sizu-b',5,day2],['github',6,day2]
 ].map(([s,i,d])=>make(s,'item:'+i,'読書会で構造比較を使った。具体例として別の資料を挙げる。事例'+i,d))];
 const g=build(e);
 assert.equal(g.dividuals.length,4);
 const r=g.relations.find(x=>x.kind==='cross_context_reuse_candidate');assert.ok(r);assert.equal(r.review_status,'hypothesis');
 assert.ok(!g.relations.some(r=>r.kind==='transfers_to'));
 assert.ok(g.relations.filter(r=>r.kind==='merge_review').every(r=>r.dividual_refs.map(id=>g.dividual_observations[id].context_ref).every((v,_,a)=>v===a[0])));
});
test('distinct recurring patterns in the same context generate a separation review, not an enforced split',()=>{
 const e=[...directThree(),...[
  ['sizu-a',4,day1],['sizu-b',5,day2],['github',6,day2]
 ].map(([s,i,d])=>make(s,'item:'+i,'作品制作の場で具体例として別の記述を示した。事例'+i,d))];
 const g=build(e);
 assert.equal(g.dividuals.length,3);
 assert.ok(g.relations.some(r=>r.kind==='separation_review'));
 assert.ok(g.dividuals.every(d=>d.review_status==='hypothesis'));
});
test('private semantic context proposals require exact original spans',()=>{
 const e=[make('sizu-a','p1','共同で試作品を作った。構造比較を実施した。事例1',day1),make('sizu-b','p2','共同で試作品を作った。構造比較を実施した。事例2',day2),make('github','p3','共同で試作品を作った。構造比較を実施した。事例3',day2)];
 const aa=e.map(r=>anchor(r,segments(r)[0],0,'共同で試作品を作った。'.length));
 const p={schema_version:1,producer:'fixture-analyst',contexts:[{key:'collaborative',label:'共同制作',dimension:'activity',anchors:aa,explanation:'明示された制作状況'}],expressions:[]};
 const g=build(e,{proposals:p});assert.equal(g.dividuals.length,1);
 assert.ok(g.context_observations['context:collaborative'].methods.includes('semantic_proposal:fixture-analyst'));
 const bad=structuredClone(p);bad.contexts[0].anchors[0].quote='fabricated';
 assert.throws(()=>build(e,{proposals:bad}),/anchor/);
});
test('overlapping context and practice text cannot count as two independent cues',()=>{
 const e=directThree(),overlapRules={schema_version:1,contexts:[{key:'bad',label:'重複する文脈',dimension:'activity',aliases:['構造比較を用いる']}],expressions:[]};
 assert.equal(build(e,{rules:overlapRules}).dividuals.length,0);
});
test('parent graph must match the current corpus and verified anchors',()=>{
 const e=directThree(),g=generateGraph({evidence:e,sources,rules:graphRules,asOf:at});
 assert.throws(()=>build([...e,pattern('github',4)],{graph:g}),/stale/);
 const bad=structuredClone(g);bad.observations['practice:comparison'].anchors[0].quote='fabricated';
 assert.throws(()=>build(e,{graph:bad}),/anchor/);
});
test('local ChatGPT sync, interest graph and encrypted dividual build; stale graph is refused',async t=>{
 const root=mkdtempSync(join(tmpdir(),'pie-dividual-fixture-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const k=randomBytes(32),s=source('chatgpt','chatgpt','chatgpt-export'),write=(p,v)=>writeFileSync(join(root,p),JSON.stringify(v),{mode:0o600});
 const conv=i=>({id:'conv'+i,current_node:'u'+i,mapping:{root:{id:'root',parent:null,message:null},['u'+i]:{id:'u'+i,parent:'root',message:{id:'u'+i,author:{role:'user'},create_time:Date.parse(i===1?day1:day2)/1000,content:{content_type:'text',parts:['作品制作の場で構造比較を行った。比喩として秩序を考えた。事例'+i]}}}}});
 write('conversations.json',[1,2,3].map(conv));write('sources.json',{schema_version:1,sources:[{source:s,options:{files:['conversations.json']}}]});write('graph-rules.json',graphRules);write('dividual-rules.json',rules);
 await runLocal(root,k,{now:()=>at});buildLocalGraph(root,k,{asOf:at});
 const r=buildLocalDividualGraph(root,k,{asOf:at});assert.equal(r.dividual_candidates,2);
 const read=()=>{const store=new PrivateStore(root,k);try{return store.readDividualGraph()}finally{store.close()}};
 const snapshot=read(),file=readFileSync(join(root,'dividual-graph.enc.json'),'utf8');
 assert.ok(!file.includes('作品制作'));assert.ok(!file.includes('fixture-person'));
 assert.deepEqual(buildLocalDividualGraph(root,k,{asOf:at}),r);assert.deepEqual(read(),snapshot);
 const store=new PrivateStore(root,k);try{const bad=structuredClone(snapshot);bad.dividuals[0].review_status='confirmed';assert.throws(()=>store.saveDividualGraph(bad))}finally{store.close()}
 buildLocalGraph(root,k,{asOf:later});assert.throws(read,/Stale dividual/);
 buildLocalDividualGraph(root,k,{asOf:later});assert.equal(read().dividuals.length,2);
});
