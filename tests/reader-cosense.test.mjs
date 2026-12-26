import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyCosense} from '../tools/build/reader-cosense.mjs';
import {fetchJSON,listPages,listLinks} from '../scripts/sync-scrapbox.mjs';
import {libraryLines,seedDetailPath} from '../scripts/public-cosense.mjs';

function fixture(t) {
  const root=mkdtempSync(join(tmpdir(),'vivia-read-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}

test('both sync workflows require the exact tracked pair before network access',t=>{
  const root=fixture(t),lock='config/vivia-cosense.lock.json',dir='packages/knowledge/core/cosense';
  for(const path of [lock,dir])cpSync(path,join(root,path),{recursive:true});
  const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:'pipe'});
  git('init','-q');git('add','.');
  const {assets}=verifyCosense(root);
  for(const file of ['public-page.js','node/public-reader.mjs']){
    const path=join(root,dir,file),bytes=assets[file.split('/').at(-1)];
    writeFileSync(path,Buffer.alloc(bytes.length));
    assert.throws(()=>verifyCosense(root),/drift/);
    writeFileSync(path,bytes);
  }
  git('rm','--cached',dir+'/public-page.js');
  assert.throws(()=>verifyCosense(root),/ls-files/);
  for(const task of ['library','scrapbox']){
    const yaml=readFileSync('.github/workflows/sync-'+task+'.yml','utf8');
    const verify=yaml.indexOf('node tools/build/reader-cosense.mjs check');
    assert.ok(verify!==-1&&verify<yaml.indexOf('node scripts/sync-'+task+'.mjs'));
    assert.match(yaml,/group: vivia-public-cosense-read/);
  }
});

test('Reader provides the project and user agent for three anonymous endpoints',async()=>{
  const page={id:'c'.repeat(24),title:'雨 / 水?#',created:1,updated:2};
  const lines=[{id:'one',text:page.title}];
  const paths=['/api/pages/vivia?sort=created&limit=100&skip=0','/api/pages/vivia/search/titles',
    '/api/pages/v2/vivia/'+encodeURIComponent(page.title)];
  const results=[{count:1,pages:[page]},[{...page,links:[]}],{...page,lines}];
  const calls=[];
  const get=path=>fetchJSON(path,async (url,init)=>{
    calls.push({url,method:init.method,credentials:init.credentials,redirect:init.redirect,
      headers:Object.fromEntries(new Headers(init.headers))});
    return Response.json(results[calls.length-1]);
  });
  assert.deepEqual((await listPages(get)).get(page.id),page);
  assert.deepEqual((await listLinks(get)).get(page.id).links,[]);
  assert.equal(seedDetailPath(page.title),paths[2]);
  assert.deepEqual(await libraryLines(page,get),lines);
  assert.deepEqual(calls,paths.map(path=>({url:'https://scrapbox.io'+path,method:'GET',credentials:'omit',
    redirect:'error',headers:{accept:'application/json','user-agent':'vivia-reader-seed-sync/1.0'}})));
  await assert.rejects(get('/api/pages/v2/other/test'),/Unexpected public read path/);
  assert.equal(calls.length,3);
});

test('both CLI entry points fail without overwriting existing files on HTTP 403',t=>{
  const root=fixture(t);
  for(const dir of ['editorial','data'])mkdirSync(join(root,dir));
  for(const path of ['data/catalog.json','data/shelf.json','editorial/landscape-history.json',
    'editorial/railway-history.json','editorial/library-state.json','editorial/seed-state.json']){
    writeFileSync(join(root,path),path.startsWith('data/')?'[]\n':'{"entries":[]}\n');
  }
  const inventory=()=>['data','editorial'].flatMap(dir=>readdirSync(join(root,dir)).sort()
    .map(name=>[dir,name,readFileSync(join(root,dir,name),'utf8')]));
  const before=inventory();
  const mock='globalThis.fetch=async()=>new Response(null,{status:403})';
  for(const [task,path] of [['library',root],['scrapbox',join(root,'editorial/seed-state.json')]]){
    const result=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),
      'scripts/sync-'+task+'.mjs',path],{encoding:'utf8',timeout:10000});
    assert.equal(result.status,1);
    assert.match(result.stderr,/Error: HTTP 403/);
    assert.deepEqual(inventory(),before);
  }
});
