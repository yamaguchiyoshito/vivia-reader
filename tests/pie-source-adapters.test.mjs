import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {QiitaAdapter} from '../pie/adapters/qiita.mjs';
import {PublicFeedAdapter,parseFeed} from '../pie/adapters/public-feed.mjs';
import {NotionPagesAdapter} from '../pie/adapters/notion-pages.mjs';
import {ChatGPTExportAdapter} from '../pie/adapters/chatgpt-export.mjs';
import {configure,runLocal} from '../pie/core/sync.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {randomBytes} from 'node:crypto';
const at='2026-01-01T00:00:00Z';
const source=(provider,adapter_id,scope='public',suffix='a')=>({source_id:'fixture-'+provider+'-'+suffix,provider,account_id:'fixture-account-'+suffix,person_id:'fixture-person',adapter_id,scope,enabled:true,capabilities:{delta:false,deletion:false}});
const json=(v,status=200,headers={})=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json',...headers}});
const tmp=t=>{const dir=mkdtempSync(join(tmpdir(),'pie-source-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir};
const item=(id,extra={})=>({id:String(id),title:'Synthetic article',body:'Example body',private:false,user:{id:'example'},tags:[{name:'TagB'},{name:'TagA'}],url:'https://qiita.com/example/items/'+id,created_at:at,updated_at:at,...extra});
test('Qiita pagination and explicit article attribution',async()=>{
 const calls=[];
 const a=new QiitaAdapter({handle:'example',fetcher:async(url,opts)=>{
  calls.push(url);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.ok(!opts.headers.Authorization);
  return json(url.endsWith('page=1')?Array.from({length:100},(_,i)=>item(i+1)):[item(101)],200,{'Total-Count':'101'});
 }});
 const b=await a.discover();assert.equal(b.items.length,101);assert.equal(b.complete,true);assert.equal(calls.length,2);
 assert.deepEqual(JSON.parse(b.items[0].text).tags,['TagA','TagB']);
 assert.equal((await a.normalize(b.items[0],source('qiita','qiita-public'),at))[0].authorship.kind,'unknown');
});
test('Qiita rejects cross-account or private items, and does not claim truncated inventory complete',async()=>{
 for(const bad of [item(1,{private:true}),item(1,{user:{id:'other'}}),item(1,{url:'https://example.invalid/1'})]){
  const a=new QiitaAdapter({handle:'example',fetcher:async()=>json([bad])});
  await assert.rejects(()=>a.discover());
 }
 const a=new QiitaAdapter({handle:'example',maxPages:1,fetcher:async()=>json(Array.from({length:100},(_,i)=>item(i)),200,{'Total-Count':'101'})});
 assert.equal((await a.discover()).complete,false);
});
const rss=(host,path)=>'<rss version="2.0"><channel><item><title>Example &amp; text</title><link>'+host+path+'</link><description><![CDATA[<p>Sample body</p><script>ignore me</script>]]></description><pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate></item></channel></rss>';
test('RSS parser decodes entity and strips script, rejects external entity declarations',()=>{
 const p=parseFeed(rss('https://sizu.me','/example/posts/abc'));
 assert.equal(p.length,1);assert.equal(p[0].title,'Example & text');assert.equal(p[0].body,'Sample body');
 assert.throws(()=>parseFeed('<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><channel>&x;</channel></rss>'));
});
test('Sizu and Speaker Deck feed routes, strict ownership, no claim of historical completeness',async()=>{
 for(const [provider,host,path,suffix] of [['sizu','https://sizu.me','/example/posts/abc','/rss'],['speakerdeck','https://speakerdeck.com','/example/demo','.rss']]){
  const a=new PublicFeedAdapter({provider,handle:'example',fetcher:async(url,opts)=>{assert.equal(url,host+'/example'+suffix);assert.equal(opts.credentials,'omit');return new Response(rss(host,path))}});
  const b=await a.discover();assert.equal(b.items.length,1);assert.equal(b.complete,true);
  assert.equal(b.items[0].canonical_url,host+path);assert.equal(a.coverage.historical_complete,false);
 }
 const a=new PublicFeedAdapter({provider:'sizu',handle:'example',fetcher:async()=>new Response(rss('https://sizu.me','/other/posts/abc'))});
 await assert.rejects(()=>a.discover());
});
const id='11111111-1111-4111-8111-111111111111',b1='22222222-2222-4222-8222-222222222222',b2='33333333-3333-4333-8333-333333333333',b3='44444444-4444-4444-8444-444444444444';
const pg={object:'page',id,url:'https://www.notion.so/'+id,created_time:at,last_edited_time:at,properties:{Name:{type:'title',title:[{plain_text:'Synthetic Notion page'}]}}};
const block=(id,type,has_children=false,text='')=>({id,type,has_children,[type]:{rich_text:[{plain_text:text}]}});
test('Notion explicit page scope, nested blocks and pagination; no cross-page following',async()=>{
 const requests=[];
 const a=new NotionPagesAdapter({pageIds:[id],token:()=> 'fixture-token',fetcher:async(url,opts)=>{
  requests.push(url);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer fixture-token');
  if(url.endsWith('/pages/'+id))return json(pg);
  if(url.includes('/blocks/'+id+'/children')){
   if(url.includes('start_cursor='))return json({object:'list',results:[block(b2,'child_page',true)],has_more:false});
   return json({object:'list',results:[block(b1,'paragraph',true,'parent text')],has_more:true,next_cursor:'next'});
  }
  if(url.includes('/blocks/'+b1+'/children'))return json({object:'list',results:[block(b3,'paragraph',false,'nested text')],has_more:false});
  throw Error('Unexpected traversal');
 }});
 const batch=await a.discover();
 assert.equal(batch.complete,true);assert.equal(batch.items.length,1);assert.equal(a.coverage.blocks,3);assert.equal(a.coverage.full_workspace,false);
 const body=JSON.parse(batch.items[0].text);assert.equal(body.blocks[0].children[0].text,'nested text');assert.equal(body.blocks[1].omitted,true);
 assert.ok(!requests.some(u=>u.includes('/blocks/'+b2+'/children')));
 assert.equal((await a.normalize(batch.items[0],source('notion','notion-pages','restricted'),at))[0].authorship.kind,'unknown');
});
test('Notion unauthorized or modified pages stop without guessing deletion',async()=>{
 const a=new NotionPagesAdapter({pageIds:[id],token:()=> 'fixture-token',fetcher:async()=>json({},403)});
 await assert.rejects(()=>a.discover());
 let count=0;
 const b=new NotionPagesAdapter({pageIds:[id],token:()=> 'fixture-token',fetcher:async u=>u.includes('/pages/')?json(++count===1?pg:{...pg,last_edited_time:'2026-01-02T00:00:00Z'}):json({object:'list',results:[],has_more:false})});
 await assert.rejects(()=>b.discover());
});
const msg=(id,role,text)=>({id,author:{role},create_time:1767225600,content:{content_type:'text',parts:[text]}});
const conversation={id:'fixture-conversation',current_node:'u2',mapping:{
 root:{id:'root',parent:null,message:null},
 u1:{id:'u1',parent:'root',message:msg('u1','user','First user message')},
 a1:{id:'a1',parent:'u1',message:msg('a1','assistant','AI generated text')},
 u2:{id:'u2',parent:'a1',message:msg('u2','user','Second user message')},
 unused:{id:'unused',parent:'u1',message:msg('unused','user','Inactive branch')}
}};
test('ChatGPT offline export active path: user submissions only and unknown original authorship',async t=>{
 const root=tmp(t),a=new ChatGPTExportAdapter({root,files:['conversations.json'],read:()=>[conversation]});
 const batch=await a.discover();assert.equal(batch.complete,true);assert.equal(batch.items.length,2);
 assert.equal(a.coverage.assistant_skipped,1);assert.ok(!JSON.stringify(batch).includes('Inactive branch'));assert.ok(!JSON.stringify(batch).includes('AI generated text'));
 assert.equal((await a.normalize(batch.items[0],source('chatgpt','chatgpt-export','restricted'),at))[0].authorship.kind,'unknown');
 const partial=new ChatGPTExportAdapter({root,files:['conversations.json'],read:()=>[{...conversation,current_node:null}]});
 assert.equal((await partial.discover()).complete,false);
 assert.throws(()=>new ChatGPTExportAdapter({root,files:['../conversations.json']}));
});
test('all eight instances configure with explicit source scopes and private aliases',t=>{
 const root=tmp(t);
 const sources=[
  [source('github','github-public'),{owner:'example'}],
  [source('cosense','cosense-snapshot'),{project:'example',snapshotPath:'/fixture/seed.json'}],
  [source('qiita','qiita-public'),{handle:'example'}],
  [source('sizu','sizu-rss','public','a'),{handle:'example-a'}],
  [source('sizu','sizu-rss','public','b'),{handle:'example-b'}],
  [source('speakerdeck','speakerdeck-rss'),{handle:'example'}],
  [source('notion','notion-pages','restricted'),{pageIds:[id]}],
  [source('chatgpt','chatgpt-export','restricted'),{files:['conversations.json']}]
 ].map(([source,options])=>({source,options}));
 const entries=configure({schema_version:1,sources},{root});
 assert.equal(entries.length,8);assert.notEqual(entries[3].fingerprint,entries[4].fingerprint);
 assert.equal(entries[3].source.person_id,entries[4].source.person_id);
 assert.throws(()=>configure({schema_version:1,sources:[{...sources[6],source:{...sources[6].source,scope:'public'}}]},{root}));
 assert.throws(()=>configure({schema_version:1,sources:[{...sources[6],options:{pageIds:[id],token:'fixture-token'}}]},{root}));
});
test('offline ChatGPT import persists encrypted user evidence and idempotently replays',async t=>{
 const root=tmp(t),s=source('chatgpt','chatgpt-export','restricted'),key=randomBytes(32);
 writeFileSync(join(root,'conversations.json'),JSON.stringify([conversation]),{mode:0o600});
 writeFileSync(join(root,'sources.json'),JSON.stringify({schema_version:1,sources:[{source:s,options:{files:['conversations.json']}}]}),{mode:0o600});
 assert.deepEqual(await runLocal(root,key,{now:()=>at}),[{provider:'chatgpt',status:'complete',count:2,inserted:2}]);
 assert.deepEqual(await runLocal(root,key,{now:()=>at}),[{provider:'chatgpt',status:'complete',count:2,inserted:0}]);
 const store=new PrivateStore(root,key);try{assert.equal(store.all().length,2);assert.equal(store.coverage(s.source_id).coverage.assistant_skipped,1)}finally{store.close()}
});
