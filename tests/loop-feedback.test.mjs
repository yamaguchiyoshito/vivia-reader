import test from 'node:test';
import assert from 'node:assert/strict';
import {recordEvaluations,listEvaluations,decide,compilerPacket,registerApproved,loadStore,saveStore,assertPrivateDirectory} from '../scripts/loop-feedback.mjs';
import {buildBrief} from '../scripts/loop-evaluation.mjs';
import {compile} from '../scripts/publication-manager.mjs';
import {mkdtempSync,readFileSync,statSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
const created=1800000000;
// 2027-01-14 16:00 UTC is already 2027-01-15 in Japan.
const nowMs=Date.UTC(2027,0,14,16,0,0);
const seed=(articleId,text)=>({id:'seed-'+articleId,articleId,text,kind:'unclassified',sourceHash:'h-'+articleId});
const page=(id,title,links,text)=>({id,title,links,created,sourceHash:'h-'+id,seeds:[seed(id,text)]});
const source=()=>({asOf:created,pages:Object.fromEntries([
 page('a','表現',['認識'],'表現は認識を変化させる装置である。'),
 page('b','認識',['構成原理'],'認識は構成原理を一般化して得られる。'),
 page('c','構成原理',['表現'],'構成原理は表現を生成する規則である。')
].map(p=>[p.id,p]))});
const proposals=(state,operation='表現の設計を認識の変化から逆算できる')=>{
 const [loop]=buildBrief(state).loops;
 const step=(from,to,quote)=>({from,to,shift:'up',inverts:false,anchor:{seed_id:'seed-'+from,quote},explanation:'根拠の説明'});
 return {schema_version:1,producer:{name:'fixture',model_version:'m1',prompt_version:'p1'},proposed_at:'2027-01-14T12:00:00Z',
  evaluations:[{loop:loop.loop,binding:loop.binding,operation,steps:[step('a','b','認識を変化させる'),step('b','c','構成原理を一般化'),step('c','a','表現を生成する')]}]};
};
const emptyStore=()=>({schemaVersion:1,evaluations:{},decisions:[]});
const approved=(ids=[])=>({schemaVersion:1,entries:ids.map(id=>({id}))});
const figure=id=>'https://raw.githubusercontent.com/yamaguchiyoshito/vivia-reader/'+'a'.repeat(40)+'/assets/observatory/'+id.slice(0,10)+'/'+id.slice(11)+'.svg';
const recorded=()=>{
 const state=source(),r=recordEvaluations(emptyStore(),state,proposals(state),{nowMs});
 return {state,store:r.store,id:r.added[0]};
};

test('only validated evaluations are recorded; repeats are no-ops and nothing is decided for the owner',()=>{
 const {state,store,id}=recorded();
 assert.match(id,/^le-[0-9a-f]{16}$/);
 const again=recordEvaluations(store,state,proposals(state),{nowMs:nowMs+1});
 assert.deepEqual([again.added,again.duplicates],[[],[id]]);
 assert.deepEqual(again.store,store);
 const other=recordEvaluations(store,state,proposals(state,'別の操作'),{nowMs});
 assert.equal(Object.keys(other.store.evaluations).length,2);
 const bad=proposals(state);bad.evaluations[0].steps[0].anchor.quote='書かれていない引用';
 const refused=recordEvaluations(emptyStore(),state,bad,{nowMs});
 assert.deepEqual([refused.added.length,refused.rejected.length,Object.keys(refused.store.evaluations).length],[0,1,0]);
 assert.deepEqual(listEvaluations(store,state).map(e=>[e.status,e.feedbackId,e.current,e.classes]),[['unevaluated',null,true,['level-crossing']]]);
});

test('held, known and rejected never get a feedback ID; accepting assigns the next free Japan-date ID',()=>{
 const {state,store,id}=recorded();
 let current=store;
 for(const decision of ['held','known','rejected']){
  const r=decide(current,state,approved(),id,decision,{nowMs});
  assert.equal(r.entry.feedbackId,null);current=r.store;
 }
 assert.equal(listEvaluations(current,state)[0].status,'rejected');
 const accepted=decide(current,state,approved(['2027-01-15-G01','2027-01-15-S02']),id,'accepted',{nowMs,note:'階層の往復が面白い'});
 assert.equal(accepted.entry.feedbackId,'2027-01-15-G02');
 assert.equal(accepted.store.decisions.length,4);
 assert.deepEqual(current.decisions.length,3,'earlier store is not mutated');
 assert.throws(()=>decide(accepted.store,state,approved(),id,'accepted',{nowMs}),/already accepted/);
 // Withdrawing and accepting again never reuses the first ID.
 const withdrawn=decide(accepted.store,state,approved(),id,'held',{nowMs});
 assert.equal(decide(withdrawn.store,state,approved(),id,'accepted',{nowMs}).entry.feedbackId,'2027-01-15-G01');
 assert.equal(decide(withdrawn.store,state,approved(['2027-01-15-G01']),id,'accepted',{nowMs}).entry.feedbackId,'2027-01-15-G03');
});

test('invalid decisions and stale evaluations are refused',()=>{
 const {state,store,id}=recorded();
 assert.throws(()=>decide(store,state,approved(),id,'unevaluated',{nowMs}),/Decision must be/);
 assert.throws(()=>decide(store,state,approved(),'le-missing',  'held',{nowMs}),/Unknown evaluation/);
 assert.throws(()=>decide(store,state,approved(),id,'held',{nowMs,note:'長'.repeat(501)}),/Malformed note/);
 const edited=source();edited.pages.b.sourceHash='changed';
 assert.equal(listEvaluations(store,edited)[0].current,false);
 assert.throws(()=>decide(store,edited,approved(),id,'accepted',{nowMs}),/Stale evaluation/);
 assert.equal(decide(store,edited,approved(),id,'held',{nowMs}).entry.decision,'held');
 const full=approved(Array.from({length:99},(_,i)=>'2027-01-15-G'+String(i+1).padStart(2,'0')));
 assert.throws(()=>decide(store,state,full,id,'accepted',{nowMs}),/No free Gardener feedback ID/);
 assert.throws(()=>listEvaluations({schemaVersion:2},state),/Invalid loop feedback store/);
});

test('only an accepted evaluation yields an article packet and a manifest entry',()=>{
 const {state,store,id}=recorded();
 const held=decide(store,state,approved(),id,'held',{nowMs}).store;
 assert.throws(()=>compilerPacket(held,'2027-01-15-G01'),/Unknown feedback ID/);
 const accepted=decide(held,state,approved(),id,'accepted',{nowMs}),feedbackId=accepted.entry.feedbackId;
 const packet=compilerPacket(accepted.store,feedbackId);
 assert.deepEqual(packet.articles,['表現','認識','構成原理']);
 assert.deepEqual(packet.steps[0],{from:'表現',to:'認識',layers:['reference'],shift:'up',inverts:false,quote:'認識を変化させる',explanation:'根拠の説明'});
 assert.ok(!JSON.stringify(packet).includes('decidedAt')&&!JSON.stringify(packet).includes('held'));
 const manuscript={mode:'create',title:'上り続けて出発点に戻る',body:'表現は認識を変える。\n [認識]',figure:figure(feedbackId)};
 const existing={schemaVersion:1,entries:[{id:'2026-12-13-G01',decision:'accepted',mode:'create',title:'既存',body:'本文',figure:figure('2026-12-13-G01')}]};
 const next=registerApproved(accepted.store,existing,feedbackId,manuscript);
 assert.deepEqual(next.entries[0],existing.entries[0]);
 assert.deepEqual(next.entries[1],{id:feedbackId,decision:'accepted',...manuscript});
 assert.equal(existing.entries.length,1);
 assert.equal(compile(next.entries[1]).marker,'Observatory-ID: '+feedbackId);
 assert.throws(()=>registerApproved(accepted.store,next,feedbackId,manuscript),/already in the approved manifest/);
 const withdrawn=decide(accepted.store,state,approved(),id,'rejected',{nowMs}).store;
 assert.throws(()=>registerApproved(withdrawn,existing,feedbackId,manuscript),/Acceptance was withdrawn/);
 assert.throws(()=>compilerPacket(withdrawn,feedbackId),/Acceptance was withdrawn/);
});

test('a manuscript that the Publication Manager would not accept is never registered',()=>{
 const {state,store,id}=recorded();
 const accepted=decide(store,state,approved(),id,'accepted',{nowMs}),feedbackId=accepted.entry.feedbackId;
 const valid={mode:'create',title:'題',body:'本文',figure:figure(feedbackId)},manifest={schemaVersion:1,entries:[]};
 const cases=[
  [{...valid,mode:'replace'},/Invalid or unapproved entry/],[{...valid,title:'二行\nの題'},/Invalid or unapproved entry/],
  [{...valid,body:' '},/Invalid or unapproved entry/],[{...valid,figure:'https://example.com/G01.svg'},/Unapproved figure origin/],
  [{...valid,figure:figure('2027-01-15-G09')},/Figure path does not belong/],
  [{...valid,decision:'accepted'},/Manuscript must be exactly/],[{mode:'create',title:'題',body:'本文'},/Manuscript must be exactly/]
 ];
 for(const [manuscript,reason] of cases)assert.throws(()=>registerApproved(accepted.store,manifest,feedbackId,manuscript),reason);
 assert.throws(()=>registerApproved(accepted.store,{entries:[]},feedbackId,valid),/Invalid approved manifest/);
 assert.throws(()=>registerApproved(accepted.store,manifest,'2027-01-15-G07',valid),/Unknown feedback ID/);
});

test('the store is an owner-only file outside any Git checkout and round-trips exactly',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vivia-loop-feedback-'));
 try{
  const {store}=recorded(),target=join(dir,'store');
  assert.deepEqual(loadStore(target),emptyStore());
  saveStore(target,store);
  assert.deepEqual(loadStore(target),store);
  assert.equal(statSync(join(target,'loop-feedback.json')).mode&0o777,0o600);
  const checkout=join(dir,'checkout');mkdirSync(join(checkout,'.git'),{recursive:true});
  assert.throws(()=>saveStore(join(checkout,'private','nested'),store),/inside a Git checkout/);
  assert.equal(existsSync(join(checkout,'private')),false,'nothing is created before the refusal');
  const repository=join(dirname(fileURLToPath(import.meta.url)),'..');
  assert.throws(()=>assertPrivateDirectory(join(repository,'gardener')),/inside a Git checkout/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('the current approved manifest survives a parse and re-serialise unchanged',()=>{
 const bytes=readFileSync(new URL('../publication/approved.json',import.meta.url),'utf8');
 assert.equal(JSON.stringify(JSON.parse(bytes),null,2)+'\n',bytes);
});
