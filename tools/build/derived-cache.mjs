// Two deterministic public derivations. Cache data, not trusted executable code.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { verifyKnowledge } from './reader-knowledge.mjs';

// Check the local distribution before loading either validator, even on a cache hit.
verifyKnowledge(fileURLToPath(new URL('../../',import.meta.url)));
const { validateFragmentIndex }=await import('../../packages/knowledge/fragments/index.js');
const { validateSeedLibrary }=await import('../../packages/knowledge/seeds/model.js');

const version=1;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const readJSON=path=>JSON.parse(readFileSync(path,'utf8'));
const outputs={fragments:['fragments.json'],seeds:['seeds.json','seeds-fallback.json']};
const implementation={
  fragments:['scripts/build-fragments.mjs','packages/knowledge/fragments/index.js','packages/knowledge/core/parser/fragments.js'],
  seeds:['scripts/build-seeds.mjs','scripts/seed-compiler.mjs','packages/knowledge/seeds/model.js',
    'packages/knowledge/core/parser/node/seed-compiler.mjs','packages/knowledge/core/model/seeds.js','schemas/epistemic-seed.schema.json']
};
const excerptInputs=['config/vivia-core.lock.json','packages/knowledge/excerpt.js','tools/build/reader-excerpt.mjs'];
const shared=['tools/build/core-release.mjs','config/vivia-knowledge.lock.json','tools/build/reader-knowledge.mjs','tools/build/derived-cache.mjs','tools/build/stage-site.mjs','config/public-site-layout.json'];
const rawBody=/^data\/[a-f0-9]{24}\.json$/;

function regular(root,path){
  const full=resolve(root,path);
  if(!full.startsWith(root+sep)||realpathSync(full)!==full||!lstatSync(full).isFile())throw Error('Non-regular derived input: '+path);
  return readFileSync(full);
}
export function runtimeIdentity(){
  return {node:process.version,icu:process.versions.icu,unicode:process.versions.unicode,platform:process.platform,arch:process.arch,locale:Intl.DateTimeFormat().resolvedOptions().locale};
}
export function planDerived(root,entries,environment=runtimeIdentity()){
  root=realpathSync(root);
  const state='editorial/seed-state.json',synced=existsSync(join(root,state));
  if(synced)execFileSync('git',['ls-files','--error-unmatch',state],{cwd:root,stdio:'pipe'});
  const tasks={};
  for(const name of Object.keys(outputs)){
    const data=entries.filter(e=>{
      if(name==='seeds'&&synced)return false;
      return rawBody.test(e.target)||e.target==='data/landscape.json'||
        (name==='seeds'&&['data/shelf.json','data/connections.json'].includes(e.target));
    }).map(e=>({path:e.target,source:e.source,sha256:digest(regular(root,e.source))}));
    // Synced seeds come from editorial state, independent of shelf and landscape.
    const dependencies=name==='seeds'&&synced?[state]:excerptInputs;
    const code=[...shared,...implementation[name],...dependencies].map(path=>({path,sha256:digest(regular(root,path))}));
    const inputs=[...data,...code].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
    const mode=name==='seeds'?(synced?'synced':'bootstrap'):'fixed-snapshot';
    tasks[name]={name,mode,key:digest(JSON.stringify({version,name,mode,environment,inputs})),outputs:outputs[name]};
  }
  return tasks;
}
function validate(name,bytes,dataDir,mode,root){
  if(name==='fragments'){
    const value=JSON.parse(bytes[0]),pages=readJSON(join(dataDir,'landscape.json')).pages;
    const valid=validateFragmentIndex(pages,value);
    if(value.version!==1||JSON.stringify(valid.entries)!==JSON.stringify(value.entries)||
       value.stats?.total!==Object.values(value.entries).reduce((n,items)=>n+items.length,0))throw Error('Invalid fragment cache contents');
    // Verify original body offsets too, rather than accepting a silently filtered index.
    for(const [id,items] of Object.entries(value.entries)){
      const body=items.some(f=>f.source==='stored-body')?readJSON(join(dataDir,id+'.json')):null;
      for(const f of items)if(f.source==='stored-body'&&body.lines[f.line]?.slice(f.start,f.end)!==f.text)throw Error('Fragment provenance mismatch');
    }
  }else{
    if(!bytes[0].equals(bytes[1]))throw Error('Seed mirror mismatch');
    const value=validateSeedLibrary(JSON.parse(bytes[0]));
    if(value.mode!==mode)throw Error('Seed mode mismatch');
    if(mode==='synced'&&value.asOf!==readJSON(join(root,'editorial/seed-state.json')).asOf)throw Error('Seed source time mismatch');
  }
}
function loadCache(path,task,dataDir,root){
  try{
    const cached=JSON.parse(regular(realpathSync(dirname(path)),path.split(sep).at(-1)));
    if(cached.version!==version||cached.key!==task.key||cached.name!==task.name||!Array.isArray(cached.files)||cached.files.length!==task.outputs.length)return null;
    const bytes=cached.files.map((f,i)=>{
      if(f.name!==task.outputs[i]||typeof f.data!=='string')throw Error('Unexpected cached output');
      const bytes=Buffer.from(f.data,'base64');
      if(digest(bytes)!==f.sha256)throw Error('Cached output digest mismatch');
      return bytes;
    });
    validate(task.name,bytes,dataDir,task.mode,root);
    return bytes;
  }catch{return null}
}
function saveCache(path,task,bytes){
  mkdirSync(dirname(path),{recursive:true});
  const tmp=mkdtempSync(join(dirname(path),'.derived-'));
  try{
    const entry=join(tmp,'entry.json');
    writeFileSync(entry,JSON.stringify({version,name:task.name,key:task.key,files:bytes.map((b,i)=>({name:task.outputs[i],sha256:digest(b),data:b.toString('base64')}))})+'\n');
    renameSync(entry,path);
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
export function runDerived(root,dataDir,tasks,{cacheRoot=null}={}){
  const results=[];
  for(const task of Object.values(tasks)){
    const start=performance.now(),path=cacheRoot?resolve(cacheRoot,task.name+'.json'):null;
    let bytes=path?loadCache(path,task,dataDir,root):null;
    const reused=Boolean(bytes);
    if(reused){
      for(let i=0;i<task.outputs.length;i++)writeFileSync(join(dataDir,task.outputs[i]),bytes[i]);
    }else{
      const script=task.name==='fragments'?'scripts/build-fragments.mjs':'scripts/build-seeds.mjs';
      const args=task.name==='fragments'?[dataDir,join(dataDir,'fragments.json')]:[dataDir,join(root,'editorial/seed-state.json'),join(dataDir,'seeds.json')];
      execFileSync(process.execPath,[join(root,script),...args],{cwd:root,stdio:'inherit'});
      bytes=task.outputs.map(name=>readFileSync(join(dataDir,name)));
      validate(task.name,bytes,dataDir,task.mode,root);
      if(path)try{saveCache(path,task,bytes)}catch(e){console.warn('Derived cache write unavailable:',e.code??'error')}
    }
    const result={task:task.name,mode:task.mode,key:task.key,decision:reused?'reuse':'build',ms:Math.round((performance.now()-start)*100)/100,bytes:bytes.reduce((n,b)=>n+b.length,0)};
    console.log('DERIVED_TASK '+JSON.stringify(result));results.push(result);
  }
  return results;
}
