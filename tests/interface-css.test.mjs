import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { run, verifyInterface } from '../tools/build/interface-css.mjs';

const cssPath='apps/reader/src/styles/interface.css';
const lock='config/vivia-ui.lock.json';
const css=readFileSync(cssPath);
const baseline='40feea4a030ff4900ac0cfc0f780475a6675e9e2';
const sha=data=>createHash('sha256').update(data).digest('hex');
const manifest=Buffer.from(JSON.stringify({
  schema:1,name:'vivia-ui',version:'1.2.3',file:'interface.css',
  compatibility:{commit:baseline,file:cssPath,variables:44},
  bytes:css.length,sha256:sha(css)
}));
const pin={schema:1,active:'vivia-ui',version:'1.2.3',commit:'a'.repeat(40),manifestSha256:sha(manifest),cssSha256:sha(css)};
const put=(root,file,data)=>writeFileSync(join(root,file),data);
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'vivia-css-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for (const file of [lock,cssPath]) mkdirSync(join(dir,dirname(file)),{recursive:true});
  put(dir,lock,JSON.stringify(pin,null,2)+'\n');
  put(dir,cssPath,css);
  return dir;
}
test('P02A frozen bytes and 44 declarations match the tracked Reader lock',()=>{
  verifyInterface(process.cwd());
});
test('offline rollback selects original bytes, sync verifies both release and immutable commit',async t=>{
  const root=fixture(t), before=readFileSync(join(root,lock));
  const offline=()=>assert.fail('unexpected network');
  assert.equal((await run('rollback',root,offline)).active,'reader-baseline');
  await run('verify-release',root,offline);
  const urls=[];
  await run('sync',root,url=>{
    urls.push(url);
    return url.endsWith('.css')?css:manifest;
  });
  assert.equal(urls.length,3);
  assert.ok(urls[0].endsWith('/download/v1.2.3/manifest.json'));
  assert.ok(urls[1].includes('/'+pin.commit+'/'));
  assert.ok(urls[2].endsWith('/download/v1.2.3/interface.css'));
  assert.deepEqual(readFileSync(join(root,lock)),before);
  assert.deepEqual(readFileSync(join(root,cssPath)),css);
});
test('failed fetch, corrupt release, commit mismatch or CSS drift cannot change either file',async t=>{
  const root=fixture(t);
  await run('rollback',root);
  const before=readFileSync(join(root,lock));
  for(const get of [
    ()=>{throw Error('offline')},()=>Buffer.from('invalid'),
    url=>url.includes('raw.githubusercontent')?Buffer.from('{}'):manifest,
    url=>url.endsWith('.css')?Buffer.concat([css,Buffer.from(' ')]):manifest
  ]){
    await assert.rejects(run('sync',root,get));
    assert.deepEqual(readFileSync(join(root,lock)),before);
    assert.deepEqual(readFileSync(join(root,cssPath)),css);
  }
});
test('staging refuses tampered CSS, link changes and a moving version',t=>{
  const root=fixture(t);
  put(root,'vds-interface.css',css);
  put(root,'index.html','<link rel="stylesheet" href="./vds-interface.css?v=020">');
  verifyInterface(root,root);
  put(root,'vds-interface.css','wrong');
  assert.throws(()=>verifyInterface(root,root),/differs/);
  put(root,'vds-interface.css',css);
  put(root,'index.html','');
  assert.throws(()=>verifyInterface(root,root),/URL/);
  put(root,lock,JSON.stringify({...pin,version:'latest'}));
  assert.throws(()=>verifyInterface(root));
  put(root,lock,JSON.stringify(pin));
  put(root,cssPath,'wrong');
  assert.throws(()=>verifyInterface(root),/differs/);
});
