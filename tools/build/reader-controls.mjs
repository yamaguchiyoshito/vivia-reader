// P02C compares the inline control blocks. Scene code, CSS order and public URLs stay local.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const lock='config/vivia-controls.lock.json';
const project='yamaguchiyoshito/vivia-ui';
const baseline='876cce524c90bb0e578a0f8c34dabb8d657f34db';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const assets={
  'control.js':{
    source:'apps/reader/src/runtime/world/surface.js', staged:'world-surface.js',
    ranges:[['const icons={',8]],
    hash:'89b97ac5ac99e274791ec745b2d427fa49297fec348ee1b6dfdb3bca0663b4d8'
  },
  'control.css':{
    source:'apps/reader/src/styles/world.css', staged:'world.css',
    ranges:[['.world-stage button:disabled,',3],['.world-control{',4]],
    hash:'51c97b14bf010047ab866b2f7d8567a66c29ec37c783efd22f243df471b52b9e'
  }
};

// Locate complete lines in the original order. The two CSS blocks must never move
// together in Reader, as scene-specific rules sit between them in the cascade.
function extract(path,spec) {
  const lines=readFileSync(path,'utf8').split('\n');
  let end=0;
  const block=spec.ranges.map(([marker,count])=>{
    const matches=lines.flatMap((line,i)=>line.startsWith(marker)?[i]:[]);
    assert.ok(matches.length===1 && matches[0]>=end,'missing, repeated or reordered block: '+marker);
    const [start]=matches;
    end=start+count;
    assert.ok(end<lines.length,'incomplete control block: '+marker);
    return lines.slice(start,end).join('\n')+'\n';
  }).join('');
  assert.equal(sha(block),spec.hash,'control drift: '+path);
  return Buffer.from(block);
}

function validate(pin) {
  assert.match(pin.version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.match(pin.commit,/^[0-9a-f]{40}$/);
  assert.match(pin.manifestSha256,/^[0-9a-f]{64}$/);
}

export function verifyControls(root,staged) {
  const pin=JSON.parse(readFileSync(join(root,lock),'utf8'));
  assert.equal(pin.schema,1);
  assert.ok(['reader-baseline','vivia-ui'].includes(pin.active),'unknown controls provider');
  if(pin.active==='vivia-ui')validate(pin);
  for(const spec of Object.values(assets)){
    extract(join(root,spec.source),spec);
    // Staged JavaScript is built from the checked source; only the stylesheet is published as written.
    if(staged&&spec.staged.endsWith('.css'))extract(join(staged,spec.staged),spec);
  }
  return pin;
}

async function download(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('HTTP '+response.status+' for '+url);
  return Buffer.from(await response.arrayBuffer());
}

async function verifyRelease(root,pin,get) {
  validate(pin);
  const url='https://github.com/'+project+'/releases/download/v'+pin.version+'/';
  const manifest=await get(url+'controls.json');
  assert.equal(sha(manifest),pin.manifestSha256,'controls manifest integrity');
  const fixed='https://raw.githubusercontent.com/'+project+'/'+pin.commit+'/controls.json';
  assert.deepEqual(await get(fixed),manifest,'controls commit mismatch');
  const info=JSON.parse(manifest.toString('utf8'));
  assert.equal(info.schema,1);
  assert.equal(info.name,'vivia-ui');
  assert.equal(info.version,pin.version);
  assert.equal(info.reader,baseline);
  // Only Reader's two assets are consumed. Never execute downloaded code.
  for(const [name,spec] of Object.entries(assets)){
    const entry=info.assets[name];
    assert.equal(entry.sha256,spec.hash,'controls baseline mismatch: '+name);
    const bytes=await get(url+name);
    assert.equal(sha(bytes),spec.hash,'release drift: '+name);
    assert.equal(bytes.length,entry.bytes);
    assert.deepEqual(bytes,extract(join(root,spec.source),spec),'local mismatch: '+name);
  }
}

export async function run(mode,root=process.cwd(),get=download){
  assert.ok(['check','sync','verify-release','rollback'].includes(mode),'unknown controls command');
  const pin=verifyControls(root);
  if(mode==='check')return pin;
  if(mode==='sync'||(mode==='verify-release'&&pin.active==='vivia-ui'))await verifyRelease(root,pin,get);
  if(mode==='verify-release')return pin;
  // The two verified blocks are already embedded in the Reader sources. Switch
  // their provenance together and never rewrite the surrounding application.
  assert.deepEqual(verifyControls(root),pin,'controls lock changed during verification');
  pin.active=mode==='rollback'?'reader-baseline':'vivia-ui';
  const path=join(root,lock),temp=path+'.'+randomUUID();
  try {
    writeFileSync(temp,JSON.stringify(pin,null,2)+'\n',{flag:'wx'});
    renameSync(temp,path);
  } finally {rmSync(temp,{force:true})}
  return verifyControls(root);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const mode=process.argv[2]??'check';
  const pin=await run(mode);
  console.log('READER_CONTROLS',mode,pin.version,pin.active);
}
