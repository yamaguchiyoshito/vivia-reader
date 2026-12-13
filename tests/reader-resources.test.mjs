import test from 'node:test';
import assert from 'node:assert/strict';
import {createResourceCache,createReaderData,DATA_LIMITS} from '../apps/reader/src/data/resources.js';

const A='000000000000000000000001',B='000000000000000000000002',C='000000000000000000000003';
const result=(value,bytes=1)=>({value,bytes});
const turn=()=>new Promise(resolve=>setImmediate(resolve));
test('one in-flight request is shared and a single cancellation does not cancel the other subscriber',async()=>{
  const cache=createResourceCache({maxEntries:2,maxBytes:20});
  let finish,shared,calls=0;
  const load=signal=>{calls++;shared=signal;return new Promise(r=>{finish=r})};
  const a=new AbortController(),b=new AbortController();
  const first=cache.get('a',load,a.signal),second=cache.get('a',load,b.signal);
  const rejection=assert.rejects(first,{name:'AbortError'});
  await turn();assert.equal(calls,1);a.abort();await rejection;
  assert.equal(shared.aborted,false);finish(result('ok',2));assert.equal(await second,'ok');
  assert.equal(await cache.get('a',()=>assert.fail('duplicate fetch')),'ok');
  assert.deepEqual(cache.stats(),{started:1,hits:1,joined:1,aborted:0,failed:0,evicted:0,entries:1,bytes:2,pending:0});
});
test('all subscribers cancel underlying work; late old completion cannot overwrite a new result',async()=>{
  const cache=createResourceCache({maxEntries:2,maxBytes:20});
  let finish,shared;const a=new AbortController(),b=new AbortController();
  const load=signal=>{shared=signal;return new Promise(r=>{finish=r})};
  const first=cache.get('a',load,a.signal),second=cache.get('a',load,b.signal);
  const p=Promise.all([assert.rejects(first,{name:'AbortError'}),assert.rejects(second,{name:'AbortError'})]);
  await turn();a.abort();b.abort();await p;assert.ok(shared.aborted);assert.equal(cache.stats().pending,0);
  assert.equal(await cache.get('a',()=>result('fresh')),'fresh');
  finish(result('stale'));await turn();
  assert.equal(await cache.get('a',()=>assert.fail('fresh entry missing')),'fresh');
  assert.equal(cache.stats().aborted,1);
});
test('already-aborted consumers start no work and rejected loads are not cached',async()=>{
  const cache=createResourceCache({maxEntries:2,maxBytes:20}),a=new AbortController();
  a.abort();await assert.rejects(cache.get('a',()=>assert.fail('unexpected load'),a.signal),{name:'AbortError'});
  await assert.rejects(cache.get('a',()=>{throw Error('temporary')}),/temporary/);
  assert.equal(await cache.get('a',()=>result('recovered')),'recovered');
  assert.equal(cache.stats().started,2);assert.equal(cache.stats().failed,1);
});
test('LRU count and byte limits, oversized entries, and recency updates are enforced',async()=>{
  const cache=createResourceCache({maxEntries:2,maxBytes:6});
  await cache.get('a',()=>result('a',3));await cache.get('b',()=>result('b',3));
  await cache.get('a',()=>assert.fail('a missing'));
  await cache.get('c',()=>result('c',3));assert.equal(cache.stats().evicted,1);
  await cache.get('a',()=>assert.fail('recent a evicted'));
  assert.equal(await cache.get('b',()=>result('b2',4)),'b2');
  assert.equal(cache.stats().entries,1);assert.equal(cache.stats().bytes,4);
  assert.equal(await cache.get('big',()=>result('big',7)),'big');
  assert.equal(await cache.get('big',()=>result('new big',7)),'new big');
  assert.equal(cache.stats().entries,1);assert.equal(cache.stats().bytes,4);
});
test('reader data shares validated bodies, returns isolated mutable objects, and preserves snapshot URLs',async()=>{
  const requests=[];
  const fetcher=async(url,opts)=>{
    requests.push({path:url.pathname,search:url.search,cache:opts.cache});
    const value=url.pathname.endsWith('/catalog.json')?[]:url.pathname.endsWith('/seeds.json')?{pages:[],seeds:[]}:{title:'A',lines:['A','本文'],nested:{n:1}};
    return new Response(JSON.stringify(value));
  };
  const data=createReaderData({baseURL:'https://fixture.invalid/vivia-reader/reader-resources.js?v=r04c1',fetcher});
  const [a,b]=await Promise.all([data.readArticle(A),data.readArticle(A)]);
  a.lines[1].text='changed';a.nested.n=2;
  assert.equal(b.lines[1].text,'本文');assert.equal(b.nested.n,1);
  const again=await data.readArticle(A);assert.equal(again.lines[1].text,'本文');assert.equal(again.nested.n,1);
  assert.equal(requests.length,1);assert.equal(data.stats().articles.joined,1);assert.equal(data.stats().articles.hits,1);
  const [x,y]=await Promise.all([data.snapshot('catalog'),data.snapshot('catalog')]);assert.equal(x,y);
  await data.snapshot('seeds');await data.snapshot('seeds');
  assert.deepEqual(requests,[
    {path:'/vivia-reader/data/'+A+'.json',search:'',cache:undefined},
    {path:'/vivia-reader/data/catalog.json',search:'',cache:undefined},
    {path:'/vivia-reader/data/seeds.json',search:'?v=vds0140',cache:'no-cache'}
  ]);
  assert.equal(data.stats().snapshots.entries,2);
  await assert.rejects(data.readArticle('../secret'),/Invalid article ID/);
  await assert.rejects(data.snapshot('unknown'),/Unknown snapshot/);
  assert.equal(requests.length,3);assert.equal(DATA_LIMITS.articles.maxEntries,64);
});
test('HTTP, parse and schema failures are not retained; article and snapshot limits are independent',async()=>{
  const queue=[new Response('unavailable',{status:503}),new Response('not JSON'),new Response('{"title":"bad","lines":[1]}'),new Response('{"title":"good","lines":["good"]}')];
  const data=createReaderData({baseURL:'https://fixture.invalid/resources.js',fetcher:async()=>queue.shift()});
  await assert.rejects(data.readArticle(A),/記事を読み込めません/);
  await assert.rejects(data.readArticle(A),SyntaxError);
  await assert.rejects(data.readArticle(A),/Invalid public JSON/);
  assert.equal((await data.readArticle(A)).title,'good');
  assert.equal(data.stats().articles.failed,3);assert.equal(data.stats().articles.entries,1);
  const other=createReaderData({baseURL:'https://fixture.invalid/resources.js',limits:{articles:{maxEntries:1,maxBytes:1024},snapshots:{maxEntries:2,maxBytes:1024}},fetcher:async url=>new Response(url.pathname.endsWith('/catalog.json')?'[]':'{"title":"good","lines":["good"]}')});
  await other.snapshot('catalog');await other.readArticle(A);await other.readArticle(B);await other.readArticle(C);
  assert.equal(other.stats().articles.entries,1);assert.equal(other.stats().articles.evicted,2);assert.equal(other.stats().snapshots.entries,1);
});
