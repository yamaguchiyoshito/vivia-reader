import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {deriveTimeline} from '../pie/core/temporal-policy.mjs';
import {buildTemporalProfile,appendTemporalProfile,coverageForAbsence} from '../pie/core/temporal-engine.mjs';
import {normalize} from '../pie/core/evidence.mjs';
import {generateGraph} from '../pie/core/interest-graph.mjs';
import {generateDividualGraph} from '../pie/core/dividual-engine.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {runLocal} from '../pie/core/sync.mjs';
import {buildLocalGraph} from '../pie/core/build-graph.mjs';
import {buildLocalDividualGraph} from '../pie/core/build-dividuals.mjs';
import {buildLocalTemporalProfile} from '../pie/core/build-temporal.mjs';
const day1='2026-01-01T00:00:00Z',day2='2026-01-02T00:00:00Z',day3='2026-01-03T00:00:00Z',later='2026-01-04T00:00:00Z',late='2026-06-01T00:00:00Z';
const ev=(unit_ref,source_at,evidence_ref=unit_ref)=>({unit_ref,source_at,evidence_ref});
const active=[ev('a',day1),ev('b',day2),ev('c',day3)];
test('distinct dated units establish active candidate, silence alone never establishes dormancy',()=>{
 assert.equal(deriveTimeline(active,later).state,'active_candidate');
 assert.equal(deriveTimeline(active,late).state,'unknown_coverage');
 assert.equal(deriveTimeline(active,late,{coverageSufficient:true}).state,'dormant_candidate');
 const duplicate=[ev('a',day1),ev('a',day2,'rev2'),ev('a',day3,'rev3')];
 assert.equal(deriveTimeline(duplicate,later).dated_support_units,1);
 assert.equal(deriveTimeline(duplicate,later).state,'seed');
 assert.equal(deriveTimeline([ev('x',null)],late).undated_support_units,1);
 assert.equal(deriveTimeline([ev('x',null)],late).first_source_at,null);
});
test('a long gap means renewed evidence, not proof of historical dormancy',()=>{
 const r=deriveTimeline([ev('a',day1),ev('b',late)],late);
 assert.equal(r.events[1].kind,'renewed_evidence_after_gap');
 assert.equal(r.events[1].gap_days,151);
 assert.equal(r.state,'exploring_candidate');
 assert.equal(deriveTimeline([...active,ev('future',late)],later).dated_support_units,3);
});
const source={source_id:'fixture-chat',provider:'chatgpt',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'chatgpt-export',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const sources=[source];
const graphRules={schema_version:1,terms:[{key:'systems',node_type:'interest',label:'秩序',aliases:['秩序']},{key:'compare',node_type:'practice',label:'構造比較',aliases:['構造比較']}]};
const dividualRules={schema_version:1,contexts:[{key:'making',label:'制作',dimension:'activity',aliases:['作品制作の場で']}],expressions:[]};
const evidence=[day1,day2,day3].map((d,i)=>normalize({external_id:'conversation:c'+i+':message:m'+i,title:'Synthetic message',item_type:'chatgpt_user_message',created_at:d,text:JSON.stringify({text:'作品制作の場で構造比較を使い、秩序について検討した。例'+i}),origin:'human'},source,day3));
const build=(asOf,previous=null,ss=sources,rr=graphRules)=>{
 const graph=generateGraph({evidence,sources:ss,rules:rr,asOf});
 const dividual=generateDividualGraph({evidence,sources:ss,graph,rules:dividualRules,asOf});
 return buildTemporalProfile({evidence,sources:ss,graph,dividual,asOf,previous});
};
test('complete sync is not complete historical coverage',()=>{
 const ordinary=[{source_id:source.source_id,status:'complete',last_success_at:later,coverage:{historical_complete:false}}];
 assert.equal(coverageForAbsence(sources,ordinary,later).sufficient,false);
 const qualified=[{...ordinary[0],coverage:{verified_history_window:{from:'2025-01-01T00:00:00Z',until:later,complete:true,full_relevant_content:true}}}];
 assert.equal(coverageForAbsence(sources,qualified,later).sufficient,true);
 assert.equal(coverageForAbsence(sources,[{...qualified[0],status:'partial'}],later).sufficient,false);
});
test('snapshot state changes and non-emitted candidates never become retired',()=>{
 const first=build(later);
 assert.equal(first.entities.length,3);assert.ok(first.entities.every(e=>e.timeline.state==='active_candidate'));
 const second=build(late,first);
 assert.ok(second.entities.every(e=>e.timeline.state==='unknown_coverage'));
 assert.equal(second.delta.changes.filter(c=>c.kind==='observed_state_changed').length,3);
 const third=build('2026-06-02T00:00:00Z',second,sources,{schema_version:1,terms:[]});
 assert.equal(third.entities.length,0);
 assert.ok(third.delta.changes.every(c=>c.kind==='candidate_not_emitted'&&c.meaning==='not_retired'));
});
test('history preserves previous snapshot, exact replay is idempotent, altered chain/backdating rejected',()=>{
 const a=build(later),b=build(late,a);
 const h=appendTemporalProfile({schema_version:1,snapshots:[]},a);
 assert.equal(appendTemporalProfile(h,a),h);
 const h2=appendTemporalProfile(h,b);
 assert.equal(h2.snapshots.length,2);assert.deepEqual(h2.snapshots[0].profile,a);
 assert.equal(h2.snapshots[1].previous_id,h2.snapshots[0].snapshot_id);
 assert.throws(()=>appendTemporalProfile(h2,a),/increasing/);
 const tampered=structuredClone(h2);tampered.snapshots[0].profile.entities[0].label='tampered';
 assert.throws(()=>appendTemporalProfile(tampered,b),/chain/);
});
test('local end-to-end sync, graph, dividual and encrypted temporal history',async t=>{
 const root=mkdtempSync(join(tmpdir(),'pie-temporal-fixture-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const key=randomBytes(32),write=(p,v)=>writeFileSync(join(root,p),JSON.stringify(v),{mode:0o600});
 const conversations=[day1,day2,day3].map((d,i)=>({id:'c'+i,current_node:'u'+i,mapping:{root:{id:'root',parent:null,message:null},['u'+i]:{id:'u'+i,parent:'root',message:{id:'u'+i,author:{role:'user'},create_time:Date.parse(d)/1000,content:{content_type:'text',parts:['作品制作の場で構造比較を行い、秩序を検討する。例'+i]}}}}}));
 write('conversations.json',conversations);write('sources.json',{schema_version:1,sources:[{source,options:{files:['conversations.json']}}]});write('graph-rules.json',graphRules);write('dividual-rules.json',dividualRules);
 await runLocal(root,key,{now:()=>day3});buildLocalGraph(root,key,{asOf:day3});buildLocalDividualGraph(root,key,{asOf:day3});
 assert.equal(buildLocalTemporalProfile(root,key,{asOf:later}).snapshots,1);
 assert.equal(buildLocalTemporalProfile(root,key,{asOf:later}).inserted,false);
 const r=buildLocalTemporalProfile(root,key,{asOf:late});
 assert.equal(r.snapshots,2);assert.equal(r.state_counts.unknown_coverage,3);
 const store=new PrivateStore(root,key);
 try{
  const h=store.readTemporalHistory();assert.equal(h.snapshots.length,2);
  assert.equal(h.snapshots[0].profile.entities[0].timeline.state,'active_candidate');
  assert.equal(h.snapshots[1].profile.entities[0].timeline.state,'unknown_coverage');
  const bad=structuredClone(h.snapshots[1].profile);bad.parent_graph_hash='bad';
  assert.throws(()=>store.saveTemporalProfile(bad),/Stale/);
 }finally{store.close()}
 const encrypted=readFileSync(join(root,'temporal-history.enc.json'),'utf8');
 assert.ok(!encrypted.includes('秩序')&&!encrypted.includes('fixture-person'));
});
