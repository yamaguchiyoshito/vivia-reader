import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {normalize,ingest} from '../pie/core/evidence.mjs';
import {PrivateStore,privateDirectory,keyFromHex} from '../pie/core/private-store.mjs';
import {GitHubAdapter} from '../pie/adapters/github.mjs';
import {CosenseSnapshotAdapter} from '../pie/adapters/cosense-snapshot.mjs';
import {configure,runLocal} from '../pie/core/sync.mjs';

const at='2026-01-01T00:00:00.000Z';
const key=()=>randomBytes(32);
const source=(provider,adapter_id)=>({source_id:'fixture-'+provider,provider,account_id:'fixture-account-'+provider,person_id:'fixture-person',adapter_id,scope:'public',enabled:true,capabilities:{delta:false,deletion:false}});
const result=(s,status,cursor=null)=>({source_id:s.source_id,status,complete:status==='complete',cursor,count:1,inserted:1,observed_at:at});
const temp=t=>{const p=mkdtempSync(join(tmpdir(),'pie-fixture-'));t.after(()=>rmSync(p,{recursive:true,force:true}));return p};
const raw={external_id:'item:1',title:'Synthetic confidential title',item_type:'document',text:'Synthetic confidential payload'};

test('encrypted evidence, atomic cursor persistence and duplicate replay',t=>{
 const dir=temp(t),k=key(),s=source('cosense','cosense-snapshot'),record=normalize(raw,s,at),fingerprint='a'.repeat(64);
 const a=new PrivateStore(dir,k);
 try{
  assert.equal(a.put(record),true);
  assert.throws(()=>new PrivateStore(dir,k));
  a.commit({...result(s,'complete','cursor-1'),source_fingerprint:fingerprint});
  assert.equal(a.cursor(s.source_id),'cursor-1');
  assert.throws(()=>a.commit(result(s,'partial','cursor-2')));
 }finally{a.close()}
 const file=join(dir,'evidence.enc.json'),body=readFileSync(file,'utf8');
 assert.ok(!body.includes(raw.title)&&!body.includes(raw.text)&&!body.includes(s.source_id));
 assert.equal(statSync(file).mode&0o777,0o600);
 assert.throws(()=>new PrivateStore(dir,key()));
 const b=new PrivateStore(dir,k);
 try{
  assert.equal(b.all().length,1);assert.equal(b.put(record),false);
  assert.equal(b.cursor(s.source_id),'cursor-1');
  assert.throws(()=>b.assertSource(s.source_id,'b'.repeat(64)));
  b.commit(result(s,'partial','cursor-1'));
  assert.equal(b.coverage(s.source_id).last_success_at,at);
 }finally{b.close()}
 const envelope=JSON.parse(body);envelope.tag=Buffer.alloc(16,1).toString('base64');
 writeFileSync(file,JSON.stringify(envelope),{mode:0o600});
 assert.throws(()=>new PrivateStore(dir,k));
});

test('refuse Git checkout storage and invalid keys',t=>{
 const root=temp(t);mkdirSync(join(root,'.git'));const child=join(root,'private');mkdirSync(child,{mode:0o700});
 assert.throws(()=>privateDirectory(child));
 assert.throws(()=>keyFromHex('invalid'));
 assert.equal(keyFromHex('ab'.repeat(32)).length,32);
});

const repo=(i,extra={})=>({id:i,name:'demo-'+i,owner:{login:'example-owner'},private:false,visibility:'public',default_branch:'main',topics:['fixture'],created_at:at,updated_at:at,...extra});
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
test('GitHub public-only metadata plus selected README, explicit coverage',async()=>{
 const calls=[];
 const fetcher=async(url,opts)=>{
  calls.push(url);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.ok(!opts.headers.Authorization);
  if(url.includes('/users/'))return json([repo(1),repo(2)]);
  if(url.endsWith('/demo-1/readme'))return json({encoding:'base64',content:Buffer.from('Synthetic README').toString('base64'),sha:'b'.repeat(40),path:'README.md'});
  throw Error('Unexpected fetch');
 };
 const a=new GitHubAdapter({owner:'example-owner',readmeRepos:['demo-1'],fetcher});
 const batch=await a.discover();
 assert.equal(batch.complete,true);assert.equal(batch.items.length,3);assert.equal(calls.length,2);
 assert.equal(a.coverage.readmes.found,1);assert.equal(a.coverage.history_included,false);
 const [r]=await a.normalize(batch.items[0],source('github','github-public'),at);
 assert.equal(r.authorship.kind,'unknown');assert.equal(r.privacy,'private');
});
test('GitHub cap is partial; non-public or duplicate repo is rejected',async()=>{
 const limited=new GitHubAdapter({owner:'example-owner',maxPages:1,fetcher:async()=>json(Array.from({length:100},(_,i)=>repo(i+1)))});
 assert.equal((await limited.discover()).complete,false);
 for(const list of [[repo(1,{private:true})],[repo(1),repo(1)],[repo(1,{owner:{login:'another'}})]]){
  const a=new GitHubAdapter({owner:'example-owner',fetcher:async()=>json(list)});
  await assert.rejects(()=>a.discover());
 }
});
test('missing selected README is explicitly counted; no content is fabricated',async()=>{
 const a=new GitHubAdapter({owner:'example-owner',readmeRepos:['demo-1','not-listed'],fetcher:async u=>u.includes('/users/')?json([repo(1)]):json({},404)});
 const batch=await a.discover();assert.equal(batch.items.length,1);
 assert.deepEqual(a.coverage.readmes,{requested:2,found:0,missing:1,not_listed:1});
});

const id='a'.repeat(24);
const snapshot={asOf:1767225600,pages:{[id]:{id,title:'Synthetic page',created:1767225600,updated:1767225600,sourceHash:'source-revision',tags:['fixture'],terms:['fixture'],links:[],seeds:[{text:'Synthetic excerpt',lineId:'line1',line:2},{text:'Observatory-ID: 2026-01-01-G01'}]}}};
test('Cosense snapshot preserves excerpt provenance and records limited coverage',async()=>{
 const a=new CosenseSnapshotAdapter({project:'example-project',snapshotPath:'unused',read:()=>snapshot});
 const batch=await a.discover();assert.equal(batch.complete,true);assert.equal(batch.items.length,1);
 const [r]=await a.normalize(batch.items[0],source('cosense','cosense-snapshot'),at);
 assert.equal(JSON.parse(r.content.text).excerpts[0].lineId,'line1');
 assert.deepEqual(r.lineage_refs,['feedback:2026-01-01-G01']);
 assert.equal(r.authorship.kind,'unknown');assert.equal(a.coverage.full_bodies_included,false);
 assert.equal(a.coverage.live_project_verified,false);
});
test('local end-to-end ingestion persists and replays without duplicate records',async t=>{
 const dir=temp(t),k=key(),s=source('cosense','cosense-snapshot'),p=join(dir,'fixture.json');
 writeFileSync(p,JSON.stringify(snapshot),{mode:0o600});
 const config={schema_version:1,sources:[{source:s,options:{project:'example-project',snapshotPath:p}}]};
 writeFileSync(join(dir,'sources.json'),JSON.stringify(config),{mode:0o600});
 assert.deepEqual(await runLocal(dir,k,{now:()=>at}),[{provider:'cosense',status:'complete',count:1,inserted:1}]);
 assert.deepEqual(await runLocal(dir,k,{now:()=>at}),[{provider:'cosense',status:'complete',count:1,inserted:0}]);
 const store=new PrivateStore(dir,k);
 try{assert.equal(store.all().length,1);assert.equal(store.coverage(s.source_id).coverage.pages,1)}finally{store.close()}
 assert.throws(()=>configure({schema_version:1,sources:[{source:{...s,scope:'restricted'},options:config.sources[0].options}]}));
});
