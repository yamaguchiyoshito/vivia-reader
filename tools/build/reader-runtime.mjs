// P02B: never execute downloaded JavaScript. Only the three frozen Reader byte sequences
// can be installed. Build, test and rollback consume the tracked local copies offline.
import assert from 'node:assert/strict';
import {createHash, randomUUID} from 'node:crypto';
import {readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const lock = 'config/vivia-runtime.lock.json';
const project = 'yamaguchiyoshito/vivia-ui';
const reader = '847009dacf6ce0f6b62d91cb88ee396e2aa33dd6';
const directory = 'apps/reader/src/runtime';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const parts = {
  clock: {
    asset:'ambient-clock.js', local:'animation/ambient.js', public:'ambient.js',
    hash:'5bd8b3cd2f4bff6d098632fe19b507811c092e683beb43b8ced1fc769b5a6885'
  },
  frames: {
    asset:'frames.js', local:'animation/frames.js', public:'frame-scheduler.js',
    hash:'887c85407b6639f69b0c25a9863b751d291c48d27a4a3b603193a8776d4ed39b'
  },
  fullscreen: {
    asset:'fullscreen.js', local:'fullscreen/index.js', public:'fullscreen.js',
    hash:'f7da3801853e713a842a2d3448bfe505973ce6583d73880008bf978314084414'
  }
};
const names = Object.keys(parts);

function loadPin(root) {
  const pin = JSON.parse(readFileSync(join(root,lock),'utf8'));
  assert.equal(pin.schema,1);
  assert.deepEqual(Object.keys(pin.providers).sort(),names.slice().sort());
  for (const name of names) assert.ok(['vivia-ui','reader-baseline'].includes(pin.providers[name]));
  return pin;
}

function validatePin(pin) {
  assert.match(pin.version,/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.match(pin.commit,/^[0-9a-f]{40}$/);
  assert.match(pin.manifestSha256,/^[0-9a-f]{64}$/);
}

// Match byte boundaries, not line numbers. Atmosphere state and rendering remain Reader-owned.
function limits(bytes,name) {
  if (name !== 'clock') return [0,bytes.length];
  const marker = '// Only visible-active time;';
  const start = bytes.indexOf(marker);
  const end = bytes.indexOf('\n}\n',start);
  assert.ok(start >= 0 && start === bytes.lastIndexOf(marker) && end > start,'ambiguous clock block');
  return [start,end+3];
}

function localPart(root,name) {
  const spec = parts[name];
  const path = join(root,directory,spec.local);
  const bytes = readFileSync(path);
  const [start,end] = limits(bytes,name);
  assert.equal(digest(bytes.subarray(start,end)),spec.hash,'local drift: '+name);
  return {path,bytes,start,end};
}

export function verifyRuntime(root, staged) {
  const pin = loadPin(root);
  if (Object.values(pin.providers).includes('vivia-ui')) validatePin(pin);
  for (const name of names) {
    const {bytes} = localPart(root,name);
    if (staged) assert.deepEqual(readFileSync(join(staged,parts[name].public)),bytes,'staged drift: '+name);
  }
  return pin;
}

async function download(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('HTTP '+response.status+' for '+url);
  return Buffer.from(await response.arrayBuffer());
}

async function verifiedParts(pin,selected,get) {
  validatePin(pin);
  const base = 'https://github.com/'+project+'/releases/download/v'+pin.version+'/';
  const manifest = await get(base+'runtime.json');
  assert.equal(digest(manifest),pin.manifestSha256,'runtime manifest integrity');
  const fixed = 'https://raw.githubusercontent.com/'+project+'/'+pin.commit+'/runtime.json';
  assert.deepEqual(await get(fixed),manifest,'runtime commit mismatch');
  const info = JSON.parse(manifest.toString('utf8'));
  assert.equal(info.schema,1);
  assert.equal(info.name,'vivia-ui');
  assert.equal(info.reader,reader);
  assert.equal(info.version,pin.version);
  return Promise.all(selected.map(async name=>{
    const {asset,hash} = parts[name];
    const entry = info.assets[asset];
    assert.equal(entry.sha256,hash,'baseline mismatch: '+name);
    const bytes = await get(base+asset);
    assert.equal(digest(bytes),hash,'release drift: '+name);
    assert.equal(bytes.length,entry.bytes);
    return {name,bytes};
  }));
}

function replace(path,bytes) {
  const temp = path+'.'+randomUUID();
  try {
    writeFileSync(temp,bytes,{flag:'wx'});
    renameSync(temp,path);
  } finally { rmSync(temp,{force:true}); }
}

export async function run(mode, which='all', root=process.cwd(), get=download) {
  assert.ok(['check','sync','rollback','verify-release'].includes(mode),'unknown command');
  assert.ok(which==='all' || names.includes(which),'unknown runtime part');
  const pin = verifyRuntime(root);
  if (mode==='check') return pin;
  const selected = which==='all' ? names : [which];
  if (mode==='rollback') {
    // Identical tracked bytes are already the baseline. No network and no application write.
    for (const name of selected) pin.providers[name]='reader-baseline';
  } else {
    const requested = selected.filter(n=>mode==='sync'||pin.providers[n]==='vivia-ui');
    if (!requested.length) return pin;
    const verified = await verifiedParts(pin,requested,get);
    if (mode==='verify-release') return pin;
    // Validate every asset before replacing a file. An interrupted sync cannot mix behaviors.
    for (const {name,bytes} of verified) {
      const local = localPart(root,name);
      const next = Buffer.concat([local.bytes.subarray(0,local.start),bytes,local.bytes.subarray(local.end)]);
      assert.deepEqual(next,local.bytes,'P02B must preserve all Reader bytes');
      replace(local.path,next);
      pin.providers[name]='vivia-ui';
    }
  }
  replace(join(root,lock),JSON.stringify(pin,null,2)+'\n');
  return verifyRuntime(root);
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const mode=process.argv[2]??'check';
  const pin=await run(mode,process.argv[3]);
  console.log('READER_RUNTIME',mode,pin.version,pin.providers);
}
