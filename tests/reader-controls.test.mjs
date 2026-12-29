import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {run,verifyControls} from '../tools/build/reader-controls.mjs';

const lock='config/vivia-controls.lock.json';
const js='apps/reader/src/runtime/world/surface.js';
const css='apps/reader/src/styles/world.css';
const sha=data=>createHash('sha256').update(data).digest('hex');
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'reader-controls-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const read=file=>readFileSync(join(root,file),'utf8');
  const write=(file,data)=>{
    mkdirSync(join(root,dirname(file)),{recursive:true});
    writeFileSync(join(root,file),data);
  };
  for(const file of [js,css])write(file,readFileSync(file));
  // Keep unrelated imports and scene rules free to move.
  const part=(file,start,end)=>{
    const source=read(file);
    const offset=source.indexOf(start);
    return source.slice(offset,source.indexOf('\n',source.indexOf(end,offset))+1);
  };
  const files={
    'control.js':Buffer.from(part(js,'const icons={','export function setIcon(')),
    'control.css':Buffer.from(part(css,'.world-stage button:disabled,','.world-stage button:focus-visible,')+
      part(css,'.world-control{','.world-control.text{'))
  };
  const assets=Object.fromEntries(Object.entries(files).map(([name,data])=>
    [name,{sha256:sha(data),bytes:data.length}]));
  files['controls.json']=Buffer.from(JSON.stringify({
    schema:1,name:'vivia-ui',version:'1.2.3',reader:'876cce524c90bb0e578a0f8c34dabb8d657f34db',assets
  }));
  const pin={
    schema:1,version:'1.2.3',commit:'a'.repeat(40),
    manifestSha256:sha(files['controls.json']),active:'vivia-ui'
  };
  write(lock,JSON.stringify(pin,null,2)+'\n');
  const state=()=>[lock,js,css].map(path=>sha(read(path)));
  const urls=[];
  const get=url=>{urls.push(url);return files[url.split('/').at(-1)]};
  return {root,read,write,state,get,urls,pin};
}

test('both controls roll back offline and sync without overwriting scene edits',async t=>{
  const {root,read,write,state,get,urls,pin}=fixture(t);
  write(js,'// additional import boundary\n'+read(js));
  write(css,read(css).replace('.world-words{','/* scene */\n.world-words{'));
  const original=state();
  assert.equal((await run('rollback',root,get)).active,'reader-baseline');
  await run('verify-release',root,get);
  await run('check',root,get);
  assert.deepEqual(urls,[]);
  await run('sync',root,get);
  const base='https://github.com/yamaguchiyoshito/vivia-ui/releases/download/v1.2.3/';
  assert.deepEqual(urls,[base+'controls.json',
    'https://raw.githubusercontent.com/yamaguchiyoshito/vivia-ui/'+pin.commit+'/controls.json',
    base+'control.js',base+'control.css']);
  assert.deepEqual(state(),original);
});

test('corrupt release, unexpected commit and offline failures cannot activate either part',async t=>{
  const {root,state,get}=fixture(t);
  await run('rollback',root);
  const before=state();
  for(const [match,reason] of [
    [/download.*controls.json$/,/manifest integrity/],[/raw\.githubusercontent/,/commit mismatch/],
    [/control\.css$/,/release drift/],[/control\.js$/,/release drift/]
  ]){
    await assert.rejects(run('sync',root,url=>match.test(url)?Buffer.from('changed'):get(url)),reason);
    assert.deepEqual(state(),before);
  }
  await assert.rejects(run('sync',root,()=>{throw Error('offline')}),/offline/);
  assert.deepEqual(state(),before);
});

test('invalid release identifiers never reach the network',async t=>{
  const {root,pin,write,get,urls}=fixture(t);
  for(const change of [{version:'latest'},{commit:'main'},{manifestSha256:'bad'},{active:'remote'}]){
    write(lock,JSON.stringify({...pin,...change}));
    await assert.rejects(run('sync',root,get));
  }
  assert.deepEqual(urls,[]);
});

test('local drift or repeated anchors fail even after rollback',async t=>{
  const {root,read,write}=fixture(t);
  await run('rollback',root);
  for(const [file,marker] of [[js,'icons={'],[css,'opacity:.45'],[css,'min-width:44px;min-height:44px;display:inline-flex']]){
    const original=read(file);
    write(file,original.replace(marker,marker+' '));
    assert.throws(()=>verifyControls(root),/control drift/);
    write(file,original);
  }
  write(css,read(css)+'\n.world-control{}\n');
  assert.throws(()=>verifyControls(root),/repeated/);
});

test('the staged stylesheet must match the controls; staged JavaScript is built from the checked source',t=>{
  const {root,read,write}=fixture(t);
  // A staged module is the bundler's output, not the source text, so it is not read here.
  write('world-surface.js','export * from "./m/hash/world-surface.js";\n');
  write('world.css',read(css));
  verifyControls(root,root);
  const original=read('world.css');
  write('world.css',original.replace('outline:2px','changed'));
  assert.throws(()=>verifyControls(root,root),/control drift/);
  write('world.css',original);
  const source=read(js);
  write(js,source.replace('aria-hidden','changed'));
  assert.throws(()=>verifyControls(root,root),/control drift/);
  write(js,source);
});
