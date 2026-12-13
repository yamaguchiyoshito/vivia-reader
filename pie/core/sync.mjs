// Local-only orchestration. Config and encryption key never enter the repository.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ingest, registry } from './evidence.mjs';
import { validateContract } from './validate.mjs';
import { PrivateStore, privateDirectory, keyFromHex, readSecure } from './private-store.mjs';
import { GitHubAdapter } from '../adapters/github.mjs';
import { CosenseSnapshotAdapter } from '../adapters/cosense-snapshot.mjs';

function plainObject(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
export function configure(config){
 if(!plainObject(config)||config.schema_version!==1||!Array.isArray(config.sources)||!config.sources.length)throw Error('Invalid local configuration');
 const entries=config.sources.map(entry=>{
  if(!plainObject(entry)||!validateContract('source',entry.source)||!plainObject(entry.options))throw Error('Invalid source configuration');
  const source=entry.source,options=entry.options;
  if(source.scope!=='public'||source.capabilities.delta||source.capabilities.deletion)throw Error('Only public full-scan sources supported in this milestone');
  let adapter,identity;
  if(source.provider==='github'&&source.adapter_id==='github-public'){
   if(Object.keys(options).some(k=>!['owner','readmeRepos','maxPages'].includes(k)))throw Error('Unknown GitHub option');
   adapter=new GitHubAdapter(options);identity=options.owner.toLowerCase();
  }else if(source.provider==='cosense'&&source.adapter_id==='cosense-snapshot'){
   if(Object.keys(options).some(k=>!['project','snapshotPath'].includes(k)))throw Error('Unknown Cosense option');
   adapter=new CosenseSnapshotAdapter(options);identity=options.project;
  }else throw Error('Unsupported source adapter');
  const fingerprint=createHash('sha256').update(JSON.stringify([source.provider,source.adapter_id,source.person_id,source.account_id,identity])).digest('hex');
  return {source,adapter,fingerprint};
 });
 registry(entries.map(x=>x.source));
 return entries;
}
export async function runLocal(dir,key,{now=()=>new Date().toISOString()}={}){
 const root=privateDirectory(dir);
 const entries=configure(JSON.parse(readSecure(join(root,'sources.json'))));
 const store=new PrivateStore(root,key);
 try{
  for(const e of entries)store.assertSource(e.source.source_id,e.fingerprint);
  const results=[];
  for(const {source,adapter,fingerprint} of entries){
   if(!source.enabled)continue;
   const result=await ingest({source,adapter,store,cursor:store.cursor(source.source_id),now:now()});
   store.commit({...result,coverage:adapter.coverage??null,source_fingerprint:fingerprint});
   // Return counts and status only; do not print content, titles, URLs, credentials or source IDs.
   results.push({provider:source.provider,status:result.status,count:result.count,inserted:result.inserted});
  }
  return results;
 }finally{store.close()}
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/sync.mjs --store-dir /path/to/private-directory');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{
  const result=await runLocal(args[1],key);
  console.log(JSON.stringify(result,null,2));
  if(result.some(r=>r.status!=='complete'))process.exitCode=2;
 }finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('PIE sync failed. Check local configuration, permissions, key, lock and network. No source data was logged.');process.exitCode=1});
