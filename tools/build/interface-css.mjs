// The stage and rollback paths never contact GitHub. Only explicit updates fetch a release.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const lockPath = 'config/vivia-ui.lock.json';
const cssPath = 'apps/reader/src/styles/interface.css';
const repository = 'yamaguchiyoshito/vivia-ui';
const readerCommit = '40feea4a030ff4900ac0cfc0f780475a6675e9e2';
const baseline = '9ea41b0e3a7eca4f9720f5bb2eef11110aa85cf9ee4d567f02bb7893c7e05a8b';
const sha = data => createHash('sha256').update(data).digest('hex');

function readLock(root, requireRelease = false) {
  const pin = JSON.parse(readFileSync(join(root, lockPath), 'utf8'));
  assert.equal(pin.schema, 1);
  assert.ok(['vivia-ui','reader-baseline'].includes(pin.active), 'unknown provider');
  assert.equal(pin.cssSha256, baseline, 'P02A requires the original Reader CSS');
  if (pin.active === 'reader-baseline' && !requireRelease) return pin;
  assert.match(pin.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.match(pin.commit, /^[a-f0-9]{40}$/);
  assert.match(pin.manifestSha256, /^[a-f0-9]{64}$/);
  return pin;
}

function verifyBytes(bytes) {
  assert.equal(sha(bytes), baseline, 'interface.css differs from the approved Reader baseline');
  assert.equal(bytes.toString('utf8').match(/^  --vds-interface-/gm)?.length, 44);
}

// Check the bytes after all transforms and before the staging directory becomes visible.
export function verifyInterface(root, staged) {
  const pin = readLock(root);
  verifyBytes(readFileSync(join(root, cssPath)));
  if (staged) {
    verifyBytes(readFileSync(join(staged,'vds-interface.css')));
    const html = readFileSync(join(staged,'index.html'),'utf8');
    assert.ok(html.includes('<link rel="stylesheet" href="./vds-interface.css?v=020">'), 'CSS URL changed');
  }
  return pin;
}

async function download(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error('Cannot download '+url+': HTTP '+response.status);
  return Buffer.from(await response.arrayBuffer());
}

async function releaseBytes(pin, get) {
  const base = 'https://github.com/'+repository+'/releases/download/v'+pin.version+'/';
  const manifestBytes = await get(base+'manifest.json');
  assert.equal(sha(manifestBytes),pin.manifestSha256,'manifest integrity');
  const fixed = 'https://raw.githubusercontent.com/'+repository+'/'+pin.commit+'/packages/tokens/manifest.json';
  assert.deepEqual(await get(fixed),manifestBytes,'release and pinned commit disagree');
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  assert.equal(manifest.schema,1);
  assert.equal(manifest.name,'vivia-ui');
  assert.equal(manifest.version,pin.version);
  assert.equal(manifest.file,'interface.css');
  assert.equal(manifest.sha256,pin.cssSha256);
  assert.equal(manifest.compatibility.commit,readerCommit);
  assert.equal(manifest.compatibility.file,cssPath);
  assert.equal(manifest.compatibility.variables,44);
  const css = await get(base+'interface.css');
  verifyBytes(css);
  assert.equal(css.length,manifest.bytes);
  return css;
}

function replace(file, bytes) {
  const tmp = file+'.'+randomUUID();
  try {
    writeFileSync(tmp,bytes,{flag:'wx'});
    renameSync(tmp,file);
  } finally { rmSync(tmp,{force:true}); }
}

export async function run(mode, root=process.cwd(), get=download) {
  assert.ok(['check','verify-release','sync','rollback'].includes(mode), 'expected check | verify-release | sync | rollback');
  const pin = verifyInterface(root);
  if (mode === 'check') return pin;
  if (mode === 'rollback') {
    // The vendored bytes ARE the original version. Re-select local ownership offline.
    pin.active = 'reader-baseline';
  } else {
    if (mode === 'verify-release' && pin.active === 'reader-baseline') return pin;
    const css = await releaseBytes(readLock(root,true),get);
    if (mode === 'verify-release') return pin;
    replace(join(root,cssPath),css);
    pin.active = 'vivia-ui';
  }
  replace(join(root,lockPath),JSON.stringify(pin,null,2)+'\n');
  return verifyInterface(root);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const mode = process.argv[2] ?? 'check';
  const pin = await run(mode);
  console.log(mode, pin.active, pin.active==='vivia-ui' ? pin.version : readerCommit, pin.cssSha256);
}
