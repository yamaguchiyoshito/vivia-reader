import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {cpSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {bridges,inlineKnowledge,verifyKnowledge,verifyRelease} from '../tools/build/reader-knowledge.mjs';

const lock='config/vivia-knowledge.lock.json';
const fragment='packages/knowledge/core/parser/fragments.js';
const schema='schemas/epistemic-seed.schema.json';
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'reader-core-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const path of [lock,'packages/knowledge/core',schema])cpSync(path,join(root,path),{recursive:true});
  const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:'pipe'});
  git('init','-q');git('add','.');
  return {root,git};
}

test('offline pin rejects local drift, missing files, symlinks, untracked files and floating versions',t=>{
  const {root,git}=fixture(t);
  const {pin}=verifyKnowledge(root);
  const path=join(root,fragment);
  writeFileSync(path,'drift');
  assert.throws(()=>verifyKnowledge(root),/drift/);
  rmSync(path);
  assert.throws(()=>verifyKnowledge(root),/ENOENT/);
  symlinkSync(join(process.cwd(),fragment),path);
  assert.throws(()=>verifyKnowledge(root),/regular file/);
  rmSync(path);cpSync(fragment,path);
  writeFileSync(join(root,lock),JSON.stringify({...pin,version:'latest'}));
  assert.throws(()=>verifyKnowledge(root),/latest/);
  cpSync(lock,join(root,lock));
  git('rm','--cached',schema);
  assert.throws(()=>verifyKnowledge(root),/ls-files/);
});

test('release check compares four assets against their commit and lock without installing them',async t=>{
  const {root}=fixture(t);
  const {pin,assets}=verifyKnowledge(root);
  const paths={'fragments.js':'parser/fragments.js','seeds.js':'model/seeds.js',
    'seed-compiler.mjs':'parser/node/seed-compiler.mjs','epistemic-seed.schema.json':'model/schemas/epistemic-seed.schema.json'};
  const files=Object.fromEntries(Object.entries(paths).map(([file,path])=>
    [file,{path:'packages/'+path,export:'./'+path.replace(/\.m?js$/,''),...pin.assets[file]}]));
  const manifest=Buffer.from(JSON.stringify({schema:2,name:'vivia-core',version:pin.version,assets:files}));
  const tag='https://github.com/'+pin.repository+'/releases/download/v'+pin.version+'/';
  const fixed='https://raw.githubusercontent.com/'+pin.repository+'/'+pin.commit+'/';
  const map=new Map([[tag+'manifest.json',manifest],[fixed+'manifest.json',manifest]]);
  for(const [file,entry] of Object.entries(files)){
    map.set(tag+file,assets[file]);map.set(fixed+entry.path,assets[file]);
  }
  const get=async url=>{assert.ok(map.has(url));return map.get(url)};
  await assert.rejects(verifyRelease(root,get),/manifest.json release mismatch/);
  pin.manifestSha256=createHash('sha256').update(manifest).digest('hex');
  writeFileSync(join(root,lock),JSON.stringify(pin));
  assert.deepEqual(await verifyRelease(root,get),pin);
  map.set(fixed+files['seed-compiler.mjs'].path,Buffer.from('different'));
  await assert.rejects(verifyRelease(root,get),/commit mismatch/);
  map.set(fixed+files['seed-compiler.mjs'].path,assets['seed-compiler.mjs']);
  map.set(tag+'seeds.js',Buffer.from('different'));
  await assert.rejects(verifyRelease(root,get),/release mismatch/);
  assert.deepEqual(verifyKnowledge(root).assets,assets);
});

test('bridges require exactly one import and never publish the Node compiler',()=>{
  const {assets}=verifyKnowledge(process.cwd());
  for(const source of Object.keys(bridges)){
    const text=readFileSync(source,'utf8');
    const flat=inlineKnowledge(source,text,assets);
    assert.doesNotMatch(flat,/node:crypto|\.\.\/core\/|seed-compiler|createSeedValidator|createFragmentParser/);
    assert.throws(()=>inlineKnowledge(source,text+text,assets),/exactly one/);
    assert.throws(()=>inlineKnowledge(source,text.replace('../core/','./'),assets),/exactly one/);
    const corrupt={...assets};
    for(const name of ['seeds.js','fragments.js'])corrupt[name]=Buffer.concat([assets[name],assets[name]]);
    assert.throws(()=>inlineKnowledge(source,text,corrupt),/region|exactly one/);
  }
});
