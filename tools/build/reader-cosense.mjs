// Sync inputs only. No public-site staging or browser import.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyCore,verifyCoreRelease} from './core-release.mjs';

const distribution={
  lock:'config/vivia-cosense.lock.json',
  paths:{'public-page.js':'cosense/public-page.js','public-reader.mjs':'cosense/node/public-reader.mjs'}
};
export const verifyCosense=root=>verifyCore(root,distribution);
export const verifyCosenseRelease=(root,get)=>verifyCoreRelease(root,distribution,get);

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const mode=process.argv[2];
  assert.ok(['check','verify-release'].includes(mode),'expected check or verify-release');
  const pin=mode==='check'?verifyCosense(process.cwd()).pin:await verifyCosenseRelease(process.cwd());
  console.log('READER_COSENSE',mode,pin.version,pin.commit,Object.keys(pin.assets).length);
}
