// Main-branch validation cache. Never caches deployable files, private data, or credentials.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const version=1;
const analytics=new Set(['analytics/latest.json','analytics/history.json']);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const ordered=rows=>rows.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const json=path=>JSON.parse(readFileSync(path,'utf8'));

function regularBytes(root,path) {
  const full=resolve(root,path);
  if(!full.startsWith(root+sep)||realpathSync(full)!==full||!lstatSync(full).isFile())throw Error('Non-regular fingerprint input: '+path);
  return readFileSync(full);
}
export function sourceFingerprint(root,environment) {
  root=realpathSync(root);
  const paths=execFileSync('git',['ls-files','-z','--cached'],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}).split('\0').filter(Boolean);
  if(new Set(paths).size!==paths.length)throw Error('Unmerged source paths');
  // Conservative by construction: every tracked byte, except the two explicitly
  // schema-checked observation files. New code, tests, configs and data invalidate.
  const inputs=ordered(paths.filter(p=>!analytics.has(p)).map(path=>({path,sha256:digest(regularBytes(root,path))})));
  return digest(JSON.stringify({version,environment,inputs}));
}
export function artifactFingerprint(root) {
  root=realpathSync(root);
  function walk(dir){
    return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
      const full=join(dir,e.name),path=relative(root,full).split(sep).join('/');
      if(e.isDirectory())return walk(full);
      if(!e.isFile())throw Error('Non-regular staged artifact: '+path);
      if(analytics.has(path))return [];
      return [{path,sha256:digest(regularBytes(root,path))}];
    });
  }
  return digest(JSON.stringify(ordered(walk(root))));
}
export function environmentFingerprint() {
  return {node:process.version,platform:process.platform,arch:process.arch,
    runnerImage:process.env.ImageOS??null,runnerImageVersion:process.env.ImageVersion??null,
    playwright:'1.51.1'};
}
export function verificationKey(root,stage,environment=environmentFingerprint()) {
  const source=sourceFingerprint(root,environment),artifact=artifactFingerprint(stage);
  return {version,source,artifact,key:digest(JSON.stringify({version,source,artifact}))};
}
const validKey=x=>x?.version===version&&['source','artifact','key'].every(k=>typeof x[k]==='string'&&/^[a-f0-9]{64}$/.test(x[k]))&&
  x.key===digest(JSON.stringify({version,source:x.source,artifact:x.artifact}));
export function receiptMatches(receipt,key) {
  return validKey(key)&&validKey(receipt)&&receipt.validation==='full-suite-passed'&&
    ['version','source','artifact','key'].every(k=>receipt[k]===key[k]);
}
export function canReuse(path,key,{exactHit=false,allowReuse=false}={}) {
  if(!exactHit||!allowReuse)return false;
  try{return receiptMatches(json(path),key)}catch{return false}
}
export function createReceipt(path,key) {
  if(!validKey(key))throw Error('Invalid verification key');
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,JSON.stringify({...key,validation:'full-suite-passed'})+'\n');
}
export function readKey(path){const key=json(path);if(!validKey(key))throw Error('Invalid verification key');return key}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [command,...args]=process.argv.slice(2);
  if(command==='fingerprint'){
    const [root,stage,keyFile]=args;
    const key=verificationKey(root,stage);mkdirSync(dirname(keyFile),{recursive:true});writeFileSync(keyFile,JSON.stringify(key)+'\n');
    if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'key='+key.key+'\n',{flag:'a'});
    console.log('VALIDATION_FINGERPRINT '+JSON.stringify(key));
  }else if(command==='check'){
    const [keyFile,receiptFile,exactHit,allowReuse]=args;
    const reuse=canReuse(receiptFile,readKey(keyFile),{exactHit:exactHit==='true',allowReuse:allowReuse==='true'});
    if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'reuse='+reuse+'\n',{flag:'a'});
    console.log('VALIDATION_REUSE '+JSON.stringify({reuse,exactHit:exactHit==='true',allowReuse:allowReuse==='true'}));
  }else if(command==='record'){
    const [keyFile,receiptFile,root,stage]=args,key=readKey(keyFile);
    const actual=verificationKey(root,stage);
    if(actual.key!==key.key)throw Error('Inputs or staged artifact changed during validation');
    createReceipt(receiptFile,key);
  }else throw Error('Unknown validation-receipt command');
}
