import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { run, verifyRuntime } from '../tools/build/reader-runtime.mjs';

const file='config/vivia-runtime.lock.json';
const folder='apps/reader/src/runtime/';
const paths={
  'ambient-clock.js':folder+'animation/ambient.js',
  'frames.js':folder+'animation/frames.js',
  'fullscreen.js':folder+'fullscreen/index.js'
};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'reader-runtime-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const files={},assets={};
  for(const [name,path] of Object.entries(paths)){
    const to=join(root,path);
    mkdirSync(dirname(to),{recursive:true});
    cpSync(path,to);
    const src=readFileSync(path);
    const bytes=name==='ambient-clock.js'
      ? Buffer.from(src.toString().match(/\/\/ Only visible-active time;[\s\S]+?\n}\n/)[0]) : src;
    files[name]=bytes;
    assets[name]={bytes:bytes.length,sha256:sha(bytes)};
  }
  const version='1.2.3';
  files['runtime.json']=Buffer.from(JSON.stringify({
    schema:1,name:'vivia-ui',version,reader:'847009dacf6ce0f6b62d91cb88ee396e2aa33dd6',assets
  }));
  const pin={
    schema:1,version,commit:'b'.repeat(40),manifestSha256:sha(files['runtime.json']),
    providers:{clock:'vivia-ui',frames:'vivia-ui',fullscreen:'vivia-ui'}
  };
  mkdirSync(join(root,'config'));
  writeFileSync(join(root,file),JSON.stringify(pin,null,2)+'\n');
  const urls=[];
  const get=url=>{urls.push(url);return files[url.split('/').at(-1)]};
  const state=()=>[file,...Object.values(paths)].map(p=>sha(readFileSync(join(root,p))));
  return {root,files,get,urls,state};
}

test('each component rolls back offline and restores independently with identical bytes',async t=>{
  const {root,get,state,urls}=fixture(t),initial=state();
  const offline=()=>assert.fail('unexpected request');
  await run('rollback','all',root,offline);
  await run('verify-release','all',root,offline);
  for (const [name,asset] of Object.entries({clock:'ambient-clock.js',frames:'frames.js',fullscreen:'fullscreen.js'})){
    const before=verifyRuntime(root).providers;
    const pin=await run('sync',name,root,get);
    assert.deepEqual(pin.providers,{...before,[name]:'vivia-ui'});
    assert.ok(urls.at(-1).endsWith('/download/v1.2.3/'+asset));
    assert.ok(urls.at(-2).includes('/'+'b'.repeat(40)+'/runtime.json'));
    assert.deepEqual(state().slice(1),initial.slice(1));
  }
  assert.deepEqual(state(),initial);
  const result=await run('rollback','frames',root,offline);
  assert.deepEqual(result.providers,{clock:'vivia-ui',frames:'reader-baseline',fullscreen:'vivia-ui'});
});

test('failed or inconsistent downloads do not change any source or lock',async t=>{
  const {root,get,state}=fixture(t);
  await run('rollback','all',root);
  const before=state();
  for(const fail of ['runtime.json','raw.githubusercontent.com','ambient-clock.js','frames.js','fullscreen.js']){
    await assert.rejects(run('sync','all',root,url=>url.includes(fail)?Buffer.from('invalid'):get(url)));
    assert.deepEqual(state(),before);
  }
  await assert.rejects(run('sync','all',root,()=>{throw Error('offline')}),/offline/);
  assert.deepEqual(state(),before);
});

test('clock extraction preserves local surroundings and refuses ambiguous markers',async t=>{
  const {root,get}=fixture(t),path=join(root,paths['ambient-clock.js']);
  const extended='// local scene\n'+readFileSync(path,'utf8')+'// local rendering\n';
  writeFileSync(path,extended);
  await run('sync','clock',root,get);
  assert.equal(readFileSync(path,'utf8'),extended);
  writeFileSync(path,extended+'// Only visible-active time;\n');
  assert.throws(()=>verifyRuntime(root),/ambiguous/);
});

test('staged runtime and local identity are enforced even in fallback mode',async t=>{
  const {root}=fixture(t);
  await run('rollback','all',root);
  for (const [asset,out] of Object.entries({'ambient-clock.js':'ambient.js','frames.js':'frame-scheduler.js','fullscreen.js':'fullscreen.js'})){
    cpSync(join(root,paths[asset]),join(root,out));
  }
  verifyRuntime(root,root);
  writeFileSync(join(root,'fullscreen.js'),'changed');
  assert.throws(()=>verifyRuntime(root,root),/staged drift/);
  writeFileSync(join(root,paths['frames.js']),'changed');
  assert.throws(()=>verifyRuntime(root),/local drift/);
});

test('Reader keeps one frame queue and the original versioned URLs for each importer',()=>{
  const layout=JSON.parse(readFileSync('config/public-site-layout.json'));
  const imports=Object.values(layout.importRelocations).flat().map(r=>r.publishedSpecifier);
  const contract={
    'frame-scheduler.js':['./frame-scheduler.js?v=r04e2a'],
    'fullscreen.js':['./fullscreen.js?v=r04d2b2'],
    'ambient.js':['./ambient.js?v=diurnal1','./ambient.js?v=vds030-diurnal1']
  };
  for(const [file,urls] of Object.entries(contract)){
    const used=imports.filter(i=>i.split('?')[0]==='./'+file);
    assert.deepEqual([...new Set(used)].sort(),urls);
  }
});
