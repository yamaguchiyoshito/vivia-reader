import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {cpSync, mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyGraph,verifyGraphRelease,inlineRelations,relationsSource} from '../tools/build/reader-graph.mjs';
import {relationModel,similarPages} from '../apps/reader/src/data/relations.js';

test('graph pin checks both offline copies, even when only one is consumed',t=>{
  const root=mkdtempSync(join(tmpdir(),'reader-graph-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const dir='packages/knowledge/core/graph';
  for(const path of ['config/vivia-graph.lock.json',dir])cpSync(path,join(root,path),{recursive:true});
  const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:'pipe'});
  git('init','-q');git('add','.');
  const {assets}=verifyGraph(root);
  assert.deepEqual(Object.keys(assets).sort(),['connections.js','relations.js']);
  for(const name of Object.keys(assets)){
    const file=join(root,dir,name);
    writeFileSync(file,Buffer.alloc(assets[name].length));
    assert.throws(()=>verifyGraph(root),/drift/);
    writeFileSync(file,assets[name]);
  }
  git('rm','--cached',dir+'/relations.js');
  assert.throws(()=>verifyGraph(root),/ls-files/);
});

test('staging keeps the Reader signature and rejects unexpected graph imports and calls',()=>{
  const {assets}=verifyGraph(process.cwd());
  const source=readFileSync(relationsSource,'utf8');
  const flat=inlineRelations(source,assets);
  assert.match(flat,/export function relationModel\(books, connections, catalog, illustrations\)/);
  assert.doesNotMatch(flat,/buildRelations|knowledge\/core|buildConnections/);
  assert.throws(()=>inlineRelations(source+source,assets),/one graph import/);
  assert.throws(()=>inlineRelations(source.replace('buildRelations(books','buildRelations(data'),assets),/one graph call/);
  assert.throws(()=>inlineRelations(source,{'relations.js':Buffer.from('export {}')}),/signature/);
});

test('Reader owns catalog access, image and excerpt fallback, cancellation and ranking',async t=>{
  const a='a'.repeat(24), b='b'.repeat(24);
  const books=[{id:a,title:'朝の川'},{id:b,title:'朝の空',excerpt:'短い抜粋'}];
  const {readArticle,pages}=relationModel(books,{linked:[a],edges:{[b]:{[a]:null}}},[{id:a}],[{id:b,image:'sky.png'}]);
  const fetcher=t.mock.method(globalThis,'fetch',async url=>{
    assert.ok(url.pathname.endsWith('/data/'+a+'.json'));
    return Response.json({title:books[0].title,lines:['朝の川','全文']});
  });
  assert.deepEqual(await readArticle(pages[1]),{title:'朝の空',image:'sky.png',lines:[{text:'朝の空'},{text:'短い抜粋'}]});
  await assert.rejects(readArticle(pages[0],AbortSignal.abort()),{name:'AbortError'});
  assert.equal(fetcher.mock.callCount(),0);
  assert.deepEqual((await readArticle(pages[0])).lines,[{text:'朝の川'},{text:'全文'}]);
  assert.equal(fetcher.mock.callCount(),1);
  assert.deepEqual(similarPages('朝の空',[...pages,{title:'無関係'}]).map(p=>p.id),[b,a]);
});

test('release verification retries a temporary gateway error and fails closed on a bad digest',async t=>{
  const calls=new Map();
  t.mock.method(globalThis,'fetch',async url=>{
    const n=(calls.get(url)??0)+1;
    calls.set(url,n);
    if(url.startsWith('https://raw.githubusercontent.com/')&&n===1)return new Response('',{status:503});
    return new Response('{}');
  });
  await assert.rejects(verifyGraphRelease(process.cwd()),/manifest.json release mismatch/);
  assert.deepEqual([...calls.values()].sort(),[1,2]);
});

test('persistent 503 uses the same commit and path via the API and still verifies its bytes',async t=>{
  const {pin}=verifyGraph(process.cwd());
  const calls=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    calls.push(url);
    if(url.startsWith('https://raw.githubusercontent.com/'))return new Response('',{status:503});
    if(url.startsWith('https://api.github.com/')){
      assert.equal(options.headers.Accept,'application/vnd.github.raw+json');
      assert.equal(url,'https://api.github.com/repos/'+pin.repository+'/contents/manifest.json?ref='+pin.commit);
    }
    return new Response('corrupt');
  });
  await assert.rejects(verifyGraphRelease(process.cwd()),/manifest.json release mismatch/);
  assert.equal(calls.filter(url=>url.startsWith('https://api.github.com/')).length,1);
  assert.equal(calls.filter(url=>url.startsWith('https://raw.githubusercontent.com/')).length,2);
});
