import assert from 'node:assert/strict';
import test from 'node:test';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {inlineExcerpt,run} from '../tools/build/reader-excerpt.mjs';
import {routeExcerpt} from '../packages/knowledge/excerpt.js';
import * as articles from '../apps/reader/src/data/articles.js';

const lock='config/vivia-core.lock.json',moduleFile='packages/knowledge/excerpt.js';
const original='tools/build/baselines/reader-excerpt.txt';
const baseline=readFileSync(original);
const source=readFileSync('apps/reader/src/data/articles.js','utf8');
const offline=()=>{throw Error('unexpected network access')};
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'reader-excerpt-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const file of [lock,moduleFile,original]){
    mkdirSync(join(root,dirname(file)),{recursive:true});
    copyFileSync(file,join(root,file));
  }
  const read=file=>readFileSync(join(root,file));
  const write=(file,data)=>writeFileSync(join(root,file),data);
  const pin=JSON.parse(read(lock));
  const manifest=Buffer.from(JSON.stringify({schema:1,name:'vivia-core',version:pin.version,
    entry:'packages/parser/excerpt.js',export:'routeExcerpt',file:'excerpt.js',bytes:baseline.length,sha256:pin.sha256},null,2)+'\n');
  const get=url=>url.endsWith('manifest.json')?manifest:baseline;
  return {root,read,write,pin,get};
}

test('old export and both builders share the same standalone excerpt',()=>{
  assert.equal(articles.routeExcerpt,routeExcerpt);
  for(const name of ['shelf','landscape']){
    const builder=readFileSync('scripts/build-'+name+'.mjs','utf8');
    assert.ok(builder.includes("import {routeExcerpt} from '../packages/knowledge/excerpt.js';"));
    assert.doesNotMatch(builder,/apps\/reader|articles\.js/);
  }
  assert.equal(routeExcerpt([{}, {text:'code:js'}, {text:'   hidden'}, {text:'[[水面]]'}, {text:'光'}],180,2),'水面 光');
});

test('missing, duplicated and altered bridge or vendored code fail closed',async t=>{
  const {root,write}=fixture(t);
  assert.throws(()=>inlineExcerpt(root,source+source),/exactly one/);
  assert.throws(()=>inlineExcerpt(root,source.replace('export {routeExcerpt};','')),/exactly one/);
  write(moduleFile,'modified');
  assert.throws(()=>inlineExcerpt(root,source),/excerpt drift/);
  await assert.rejects(run('check',root,offline),/excerpt drift/);
  assert.equal((await run('rollback',root,offline)).active,'reader-baseline');
  assert.ok(inlineExcerpt(root,source).includes(baseline.toString()));
});

test('rollback repairs a missing module offline and rejects a damaged baseline',async t=>{
  const {root,read,write,get}=fixture(t);
  rmSync(join(root,moduleFile));
  await run('rollback',root,offline);
  assert.deepEqual(read(moduleFile),baseline);
  assert.equal((await run('check',root,offline)).active,'reader-baseline');
  assert.equal((await run('sync',root,get)).active,'vivia-core');
  const previous=read(lock);
  write(original,'wrong');
  await assert.rejects(run('rollback',root,offline),/baseline drift/);
  assert.deepEqual(read(lock),previous);
  assert.deepEqual(read(moduleFile),baseline);
});

test('bad download, commit or manifest cannot replace the last good pair',async t=>{
  const {root,read,get}=fixture(t);
  await run('rollback',root,offline);
  const previous=read(lock);
  await assert.rejects(run('sync',root,offline),/network/);
  for(const piece of ['manifest.json','excerpt.js']){
    for(const fixed of [true,false]){
      const corrupt=url=>url.includes('raw.githubusercontent.com')===fixed&&url.endsWith(piece)?Buffer.from('altered'):get(url);
      await assert.rejects(run('sync',root,corrupt),/drift|mismatch/);
      assert.deepEqual(read(lock),previous);
      assert.deepEqual(read(moduleFile),baseline);
    }
  }
  await run('sync',root,get);
  await run('verify-release',root,get);
});

test('aliases and alternate repository names are rejected before any request',async t=>{
  const {root,pin,write}=fixture(t);
  for(const patch of [{version:'latest'},{version:'^0.1.0'},{commit:'main'},{repository:'untrusted/other'},{file:'../other.js'}]){
    write(lock,JSON.stringify({...pin,...patch}));
    await assert.rejects(run('sync',root,offline),assert.AssertionError);
  }
});
