// Only verify-release uses the network. Never execute downloaded code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const repository='yamaguchiyoshito/vivia-core',lock='config/vivia-knowledge.lock.json';
const paths={
  'fragments.js':'parser/fragments.js',
  'seeds.js':'model/seeds.js',
  'seed-compiler.mjs':'parser/node/seed-compiler.mjs',
  'epistemic-seed.schema.json':'model/schemas/epistemic-seed.schema.json'
};
const local=file=>file.endsWith('.json')?'schemas/'+file:'packages/knowledge/core/'+paths[file];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function read(root,path){
  const file=join(realpathSync(root),path);
  assert.ok(lstatSync(file).isFile()&&realpathSync(file)===file,'Not a regular file: '+path);
  return readFileSync(file);
}

export function verifyKnowledge(root){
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

async function download(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('HTTP '+response.status+' for '+url);
  return Buffer.from(await response.arrayBuffer());
}
export async function verifyRelease(root,get=download){
  const {pin,assets}=verifyKnowledge(root);
  const tag='https://github.com/'+repository+'/releases/download/v'+pin.version+'/';
  const fixed='https://raw.githubusercontent.com/'+repository+'/'+pin.commit+'/';
  async function compare(name,path,digest){
    const [release,source]=await Promise.all([get(tag+name),get(fixed+path)]);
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

// Expand only the pinned module regions into the historical flat browser files.
// Exact anchors keep missing, duplicated or changed bridges from silently shipping.
function replace(text,anchor,value){
  const parts=text.split(anchor);
  assert.equal(parts.length,2,'expected exactly one '+anchor.trim());
  return parts[0]+value+parts[1];
}
function region(text,name,exports=[]){
  const start=text.split('// region '+name+'\n');
  const end=text.split('// endregion '+name+'\n');
  assert.ok(start.length===2&&end.length===2&&start[0].length<end[0].length,'invalid region '+name);
  let body=end[0].slice(text.length-start[1].length);
  for(const key of exports)body=replace(body,'function '+key+'(','export function '+key+'(');
  return body;
}
export const bridges={
  'packages/knowledge/fragments/index.js':'fragments.js',
  'packages/knowledge/seeds/model.js':'seed-model.js'
};
export function inlineKnowledge(source,text,assets){
  if(bridges[source]==='fragments.js'){
    const code=assets['fragments.js'].toString();
    const matches=code.match(/^export const charCount=.+\n/gm)??[];
    assert.equal(matches.length,1,'expected exactly one charCount');
    text=replace(text,"import {charCount,createFragmentParser} from '../core/parser/fragments.js';\nexport {charCount};\nconst parser=createFragmentParser(S);\n",
      region(code,'segmentation')+matches[0]);
    text=replace(text,'export const {extractBodyFragments,extractExcerptFragments}=parser;\n',
      region(code,'extraction',['extractBodyFragments','extractExcerptFragments']));
    return replace(text,'export const {validateFragmentIndex,excerptFallbackIndex}=parser;\n',
      region(code,'index',['validateFragmentIndex','excerptFallbackIndex']));
  }
  assert.equal(bridges[source],'seed-model.js');
  const code=assets['seeds.js'].toString();
  text=replace(text,"import {normalizeWord,countChars,classifySeed,createSeedValidator} from '../core/model/seeds.js';\nexport {normalizeWord,countChars,classifySeed};\n",
    region(code,'words'));
  return replace(text,'export const validateSeedLibrary=createSeedValidator(S.selection);\n',
    region(code,'validation',['validateSeedLibrary']));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const mode=process.argv[2];
  assert.ok(['check','verify-release'].includes(mode),'expected check or verify-release');
  const pin=mode==='check'?verifyKnowledge(process.cwd()).pin:await verifyRelease(process.cwd());
  console.log('READER_KNOWLEDGE',mode,pin.version,pin.commit,Object.keys(pin.assets).length);
}
