// Only verify-release uses the network. Never execute downloaded code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';

const repository='yamaguchiyoshito/vivia-core';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function read(root,path){
  const file=join(realpathSync(root),path);
  assert.ok(lstatSync(file).isFile()&&realpathSync(file)===file,'Not a regular file: '+path);
  return readFileSync(file);
}

export function verifyCore(root,{lock,paths}){
  const local=file=>file.endsWith('.json')?'schemas/'+file:'packages/knowledge/core/'+paths[file];
  const names=Object.keys(paths);
  execFileSync('git',['ls-files','--error-unmatch',lock,...names.map(local)],{cwd:root,stdio:'pipe'});
  const pin=JSON.parse(read(root,lock));
  assert.equal(pin.schema,1);
  assert.equal(pin.repository,repository);
  assert.match(pin.version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.match(pin.commit,/^[0-9a-f]{40}$/);
  assert.match(pin.manifestSha256,/^[0-9a-f]{64}$/);
  assert.deepEqual(Object.keys(pin.assets).sort(),[...names].sort());
  const assets={};
  for(const file of names){
    const bytes=read(root,local(file));
    assert.deepEqual(pin.assets[file],{bytes:bytes.length,sha256:sha(bytes)},file+' drift');
    assets[file]=bytes;
  }
  return {pin,assets};
}

async function download(url,alternate){
  for(let attempt=0; ;attempt++){
    // On persistent raw-host gateway failures, read the same immutable
    // commit and path through the Contents API. Never fall back to a branch.
    const api=attempt===2&&alternate;
    const response=await fetch(api||url,{
      signal:AbortSignal.timeout(30000),
      headers:api?{Accept:'application/vnd.github.raw+json'}:{}
    });
    if(response.ok)return Buffer.from(await response.arrayBuffer());
    await response.body?.cancel();
    if(attempt>=2||![502,503,504].includes(response.status))throw Error('HTTP '+response.status+' for '+url);
    await wait(500*2**attempt);
  }
}
export async function verifyCoreRelease(root,distribution,get=download){
  const {paths}=distribution;
  const {pin,assets}=verifyCore(root,distribution);
  const tag='https://github.com/'+repository+'/releases/download/v'+pin.version+'/';
  const fixed='https://raw.githubusercontent.com/'+repository+'/'+pin.commit+'/';
  async function compare(name,path,digest){
    const api='https://api.github.com/repos/'+repository+'/contents/'+path+'?ref='+pin.commit;
    const [release,source]=await Promise.all([get(tag+name),get(fixed+path,api)]);
    assert.equal(sha(release),digest,name+' release mismatch');
    assert.ok(release.equals(source),name+' commit mismatch');
    return release;
  }
  const manifest=JSON.parse(await compare('manifest.json','manifest.json',pin.manifestSha256));
  assert.equal(manifest.schema,2);
  assert.equal(manifest.name,'vivia-core');
  assert.equal(manifest.version,pin.version);
  for(const file of Object.keys(assets)){
    const path='packages/'+paths[file];
    const entry=manifest.assets[file];
    assert.deepEqual(entry,{path,export:'./'+paths[file].replace(/\.m?js$/,''),...pin.assets[file]});
    await compare(file,path,entry.sha256);
  }
  return pin;
}
