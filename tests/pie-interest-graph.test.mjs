import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize} from '../pie/core/evidence.mjs';
import {segments,anchor,supportClass} from '../pie/core/graph-evidence.mjs';
import {generateGraph} from '../pie/core/interest-graph.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {runLocal} from '../pie/core/sync.mjs';
import {buildLocalGraph} from '../pie/core/build-graph.mjs';

const at='2026-01-01T00:00:00Z',later='2026-01-02T00:00:00Z';
const source=(provider,id=provider,adapter_id='fixture')=>({source_id:id,provider,account_id:'fixture-'+id,person_id:'fixture-person',adapter_id,scope:['chatgpt','notion'].includes(provider)?'restricted':'public',enabled:true,capabilities:{delta:false,deletion:false}});
const sources=[source('chatgpt'),source('qiita'),source('github'),source('cosense'),source('notion'),source('sizu','sizu-a'),source('sizu','sizu-b')];
const by=id=>sources.find(s=>s.source_id===id);
const auth={kind:'self_authored',author_ref:'fixture-person',ai_contribution:'none'};
const make=(id,external_id,text,extra={})=>normalize({external_id,title:'Synthetic item',item_type:'document',created_at:at,text,authorship:auth,origin:'human',...extra},by(id),later);
const rules={schema_version:1,terms:[
 {key:'systems',node_type:'interest',label:'自己組織化',aliases:['自己組織化','self-organization']},
 {key:'comparison',node_type:'practice',label:'構造比較',aliases:['構造比較','structural comparison']}
]};
const graph=(evidence,extra={})=>generateGraph({evidence,sources,rules,asOf:later,...extra});
const find=(g,id)=>g.nodes.find(n=>n.node_id===id);
function fullAnchor(e){const s=segments(e).find(s=>s.kind==='body');return anchor(e,s,0,s.text.length)}
test('literal rules and question anchors are deterministic; no forced semantic identity or confirmation',()=>{
 const a=make('chatgpt','conversation:c1:message:m1',JSON.stringify({text:'自己組織化はどのように成立するのか？ 構造比較で検討する。'}),{item_type:'chatgpt_user_message'});
 const b=make('qiita','article:b',JSON.stringify({body:'自己組織化を構造比較で検討した。',tags:['fixture']}),{item_type:'qiita_article'});
 const g=graph([a,b]);assert.deepEqual(g,graph([b,a]));
 assert.equal(g.nodes.length,3);assert.equal(g.relations.length,1);
 const q=g.nodes.find(n=>n.node_type==='question');assert.equal(q.label,'自己組織化はどのように成立するのか？');
 assert.equal(g.relations[0].predicate,'asks_about');assert.equal(g.relations[0].subject_ref,q.node_id);
 assert.equal(g.observations['interest:systems'].support_units.length,2);
 assert.deepEqual(g.observations['interest:systems'].source_families,['chatgpt','qiita']);
 assert.equal(g.signals.find(s=>s.signal_id===g.observations['practice:comparison'].signal_ref).kind,'practice_reuse_candidate');
 assert.ok(g.assertions.every(a=>a.review_status==='hypothesis'&&a.valid_from===null));
 assert.ok(g.observations[q.node_id].anchors.every(a=>a.quote===q.label));
});
test('same conversation, revisions and crossposts never multiply independent support',()=>{
 const body='自己組織化について観測する。構造比較によって複数のシステムの差異を検討するための合成文章です。';
 const a=make('chatgpt','conversation:c1:message:m1',JSON.stringify({text:body}),{item_type:'chatgpt_user_message'});
 const b=make('chatgpt','conversation:c1:message:m2',JSON.stringify({text:'自己組織化の構造比較。'}),{item_type:'chatgpt_user_message'});
 const c=make('qiita','article:b',JSON.stringify({body,tags:[]}),{item_type:'qiita_article'});
 const d=make('qiita','article:b',JSON.stringify({body:body+' 改訂しました。',tags:[]}),{item_type:'qiita_article'});
 const g=graph([a,b,c,d]);
 assert.equal(find(g,'interest:systems').evidence_refs.length,4);
 assert.equal(g.observations['interest:systems'].support_units.length,1);
 assert.equal(g.signals.find(s=>s.signal_id===g.observations['practice:comparison'].signal_ref).kind,'mention_candidate');
});
test('exclude machine feedback lineage, quoted material, assistant and generated evidence',()=>{
 const a=make('cosense','p1','自己組織化',{origin:'observatory'});
 const b=make('chatgpt','p2','自己組織化',{origin:'assistant'});
 const c=make('notion','p3','自己組織化',{authorship:{...auth,kind:'quoted'}});
 const d=make('cosense','p4','自己組織化',{lineage_refs:['feedback:2026-01-01-G01']});
 const e=make('github','p5','自己組織化',{authorship:{...auth,ai_contribution:'generated'}});
 assert.ok([a,b,c,d,e].every(x=>supportClass(x)==='excluded'));
 const g=graph([a,b,c,d,e]);assert.equal(g.nodes.length,0);assert.equal(g.coverage.excluded_records,5);
});
test('unknown metadata stays weak; no fabricated activity date from observation time',()=>{
 const a=make('github','repo:1',JSON.stringify({name:'self-organization',topics:[]}),{item_type:'repository_metadata',created_at:null,authorship:{kind:'unknown',author_ref:null,ai_contribution:'unknown'},origin:'unknown'});
 const g=graph([a]),n=find(g,'interest:systems');
 assert.ok(n.confidence<=.30);assert.equal(g.observations[n.node_id].first_evidence_at,null);assert.equal(g.observations[n.node_id].direct_support_units.length,0);
});
test('semantic proposal validates literal anchors and distinct transfer contexts/units',()=>{
 const a=make('github','repo:1:readme','自己組織化の理論を構造比較で検討した。',{item_type:'repository_document'});
 const b=make('sizu-a','post:2','構造比較を創作の設計に利用した。');
 const proposal={schema_version:1,producer:'fixture-review',nodes:[{key:'creation',node_type:'interest',label:'創作の設計',anchors:[fullAnchor(b)]}],relations:[{subject_ref:'practice:comparison',predicate:'transfers_to',object_ref:'interest:creation',anchors:[fullAnchor(a),fullAnchor(b)],explanation:'理論的な方法を制作へ移すという仮説',context_before:'理論研究',context_after:'作品制作',mechanism:'構造を比較する手続きを再利用した可能性'}]};
 const g=graph([a,b],{proposals:proposal});
 const r=g.relations.find(x=>x.predicate==='transfers_to');assert.ok(r);
 assert.equal(g.relation_observations[r.relation_id].review_status,'hypothesis');
 assert.equal(g.relation_observations[r.relation_id].details[0].context_after,'作品制作');
 const invalid=structuredClone(proposal);invalid.nodes[0].anchors[0].quote='fabricated';
 assert.throws(()=>graph([a,b],{proposals:invalid}),/anchor/);
 const same=structuredClone(proposal);same.relations[0].context_after=same.relations[0].context_before;
 assert.throws(()=>graph([a,b],{proposals:same}),/context/);
 const one=structuredClone(proposal);one.relations[0].anchors=[fullAnchor(a)];
 assert.throws(()=>graph([a,b],{proposals:one}),/endpoint/);
 const unit=structuredClone(proposal);unit.nodes[0].anchors=[fullAnchor(a)];unit.relations[0].anchors=[fullAnchor(a)];
 assert.throws(()=>graph([a,b],{proposals:unit}),/independent/);
});
test('disabled sources excluded, invalid evidence rejected, ambiguous vocabulary refused',()=>{
 const a=make('sizu-a','post:1','自己組織化'),b=make('sizu-b','post:2','自己組織化');
 const g=graph([a,b],{sources:sources.map(s=>s.source_id==='sizu-b'?{...s,enabled:false}:s)});
 assert.deepEqual(find(g,'interest:systems').evidence_refs,[a.evidence_id]);
 assert.throws(()=>graph([{...a,content:{...a.content,text:'modified'}}]),/integrity/);
 assert.throws(()=>graph([a],{rules:{schema_version:1,terms:[...rules.terms,{key:'ambiguous',node_type:'interest',label:'Other',aliases:['自己組織化']}]}}),/Ambiguous/);
});
test('local sync to encrypted graph, no plaintext and replayable deterministic snapshot',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-graph-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const k=randomBytes(32),s=source('cosense','cosense','cosense-snapshot'),id='a'.repeat(24),p=join(dir,'snapshot.json');
 const snapshot={asOf:1767225600,pages:{[id]:{id,title:'自己組織化',created:1767225600,updated:1767225600,sourceHash:'rev',tags:[],terms:[],links:[],seeds:[{text:'自己組織化はどのように成立するのか？',line:1}]}}};
 const write=(path,x)=>writeFileSync(join(dir,path),JSON.stringify(x),{mode:0o600});
 write('snapshot.json',snapshot);write('sources.json',{schema_version:1,sources:[{source:s,options:{project:'example',snapshotPath:p}}]});write('graph-rules.json',rules);
 await runLocal(dir,k,{now:()=>at});
 const result=buildLocalGraph(dir,k,{asOf:later});assert.equal(result.nodes,2);assert.equal(result.relations,1);
 const read=()=>{const store=new PrivateStore(dir,k);try{return store.readGraph()}finally{store.close()}};
 const first=read();assert.equal(first.source_coverage[0].status,'complete');
 const ciphertext=readFileSync(join(dir,'interest-graph.enc.json'),'utf8');assert.ok(!ciphertext.includes('自己組織化'));assert.ok(!ciphertext.includes('fixture-person'));
 assert.deepEqual(buildLocalGraph(dir,k,{asOf:later}),result);assert.deepEqual(read(),first);
 const store=new PrivateStore(dir,k);try{const tampered=structuredClone(first);tampered.nodes[0].evidence_refs=['missing'];assert.throws(()=>store.saveGraph(tampered));assert.deepEqual(store.readGraph(),first)}finally{store.close()}
});
