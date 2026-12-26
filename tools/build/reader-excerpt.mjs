// P05A uses a fixed local ESM module. Only explicit sync and verification use the network.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const project='yamaguchiyoshito/vivia-core';
const lock='config/vivia-core.lock.json';
const moduleFile='packages/knowledge/excerpt.js';
const original='tools/build/baselines/reader-excerpt.txt';
const originalSum='1188559c6c8f8134fc7aa667d464510d063e48a71fba38a8b21cbe6264046b42';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const bridge="import {routeExcerpt} from '../../../../packages/knowledge/excerpt.js';\nexport {routeExcerpt};\n";

function read(root,path){
  const file=join(realpathSync(root),path);
  assert.ok(lstatSync(file).isFile()&&realpathSync(file)===file,'Not a regular file: '+path);
  return readFileSync(file);
}

function config(root){
  const pin=JSON.parse(read(root,lock));
  assert.equal(pin.schema,1);
  assert.ok(['vivia-core','reader-baseline'].includes(pin.active),'unknown excerpt provider');
  assert.equal(pin.repository,project);
  assert.match(pin.version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.match(pin.commit,/^[a-f0-9]{40}$/);
  assert.match(pin.manifestSha256,/^[a-f0-9]{64}$/);
  assert.equal(pin.readerBaseline,'795e7f0743cfbf5e72f607a848ddc1b9bbc1ace2');
  assert.equal(pin.file,'excerpt.js');
  // P05A permits a provider change only. A semantic update needs explicit review.
  assert.equal(pin.sha256,originalSum,'excerpt must match the Reader baseline');
  return pin;
}

function asset(root,pin){
  const bytes=read(root,moduleFile);
  assert.equal(digest(bytes),pin.active==='reader-baseline'?originalSum:pin.sha256,'excerpt drift');
  return bytes;
}

// Keep articles.js byte-identical in the flat public artifact, including offline previews.
export function inlineExcerpt(root,source){
  const parts=source.split(bridge);
  assert.equal(parts.length,2,'expected exactly one excerpt import and re-export');
  return parts[0]+asset(root,config(root)).toString('utf8')+parts[1];
}

async function download(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('HTTP '+response.status+' for '+url);
  return Buffer.from(await response.arrayBuffer());
}
async function release(pin,get){
  const prefix='https://github.com/'+project+'/releases/download/v'+pin.version+'/';
  const fixed='https://raw.githubusercontent.com/'+project+'/'+pin.commit+'/';
  const manifest=await get(prefix+'manifest.json');
  assert.equal(digest(manifest),pin.manifestSha256,'manifest drift');
  assert.deepEqual(await get(fixed+'manifest.json'),manifest,'manifest commit mismatch');
  const bytes=await get(prefix+'excerpt.js');
  assert.equal(digest(bytes),pin.sha256,'release drift');
  assert.deepEqual(JSON.parse(manifest),{schema:1,name:'vivia-core',version:pin.version,
    entry:'packages/parser/excerpt.js',export:'routeExcerpt',file:'excerpt.js',bytes:bytes.length,sha256:pin.sha256});
  assert.deepEqual(await get(fixed+'packages/parser/excerpt.js'),bytes,'excerpt commit mismatch');
  return bytes;
}

function replace(root,path,bytes){
  const file=join(realpathSync(root),path),temp=file+'.'+randomUUID();
  assert.equal(realpathSync(join(file,'..')),join(file,'..'),'unsafe parent');
  try{
    writeFileSync(temp,bytes,{flag:'wx'});
    renameSync(temp,file);
  }finally{rmSync(temp,{force:true})}
}

export async function run(mode,root=process.cwd(),get=download){
  assert.ok(['check','verify-release','sync','rollback'].includes(mode),'unknown excerpt command');
  const pin=config(root);
  if(mode==='check'){
    asset(root,pin);
    return pin;
  }
  const data=mode==='rollback'?read(root,original):await release(pin,get);
  assert.equal(digest(data),originalSum,'baseline drift');
  if(mode==='verify-release'){
    assert.deepEqual(asset(root,pin),data);
    return pin;
  }
  assert.deepEqual(config(root),pin,'excerpt pin changed while loading');
  // Both providers have the same digest, so even an interruption between renames
  // leaves the previous lock valid. Never execute unverified downloaded code.
  replace(root,moduleFile,data);
  pin.active=mode==='rollback'?'reader-baseline':'vivia-core';
  replace(root,lock,JSON.stringify(pin,null,2)+'\n');
  asset(root,pin);
  return pin;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const mode=process.argv[2]??'check';
  const pin=await run(mode);
  console.log('READER_EXCERPT',mode,pin.active,pin.version,pin.sha256);
}
