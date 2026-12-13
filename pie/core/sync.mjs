// Local-only orchestration. Config and encryption key never enter the repository.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ingest, registry } from './evidence.mjs';
import { validateContract } from './validate.mjs';
import { PrivateStore, privateDirectory, keyFromHex, readSecure } from './private-store.mjs';
import { GitHubAdapter } from '../adapters/github.mjs';
import { CosenseSnapshotAdapter } from '../adapters/cosense-snapshot.mjs';
import { QiitaAdapter } from '../adapters/qiita.mjs';
import { PublicFeedAdapter } from '../adapters/public-feed.mjs';
import { NotionPagesAdapter } from '../adapters/notion-pages.mjs';
import { ChatGPTExportAdapter } from '../adapters/chatgpt-export.mjs';

function plainObject(x){return x!==null&&typeof x==='object'&&!Array.isArray(x)}
// The adapter registry defines the only allowed options and access scope.
// Extension requires a new registry entry, not changes to Evidence contracts.
const factories=new Map([
 ['github-public',{provider:'github',scope:'public',keys:['owner','readmeRepos','maxPages'],make:o=>new GitHubAdapter(o),identity:o=>o.owner.toLowerCase()}],
 ['cosense-snapshot',{provider:'cosense',scope:'public',keys:['project','snapshotPath'],make:o=>new CosenseSnapshotAdapter(o),identity:o=>o.project}],
 ['qiita-public',{provider:'qiita',scope:'public',keys:['handle','maxPages'],make:o=>new QiitaAdapter(o),identity:o=>o.handle.toLowerCase()}],
 ['sizu-rss',{provider:'sizu',scope:'public',keys:['handle'],make:o=>new PublicFeedAdapter({...o,provider:'sizu'}),identity:o=>o.handle.toLowerCase()}],
 ['speakerdeck-rss',{provider:'speakerdeck',scope:'public',keys:['handle'],make:o=>new PublicFeedAdapter({...o,provider:'speakerdeck'}),identity:o=>o.handle.toLowerCase()}],
 ['notion-pages',{provider:'notion',scope:'restricted',keys:['pageIds','maxBlocks'],make:o=>new NotionPagesAdapter(o),identity:(_,s)=>s.account_id}],
 ['chatgpt-export',{provider:'chatgpt',scope:'restricted',keys:['files','maxFileBytes'],make:(o,root)=>new ChatGPTExportAdapter({...o,root}),identity:(_,s)=>s.account_id}]
]);
export function configure(config,{root}={}){
 if(!plainObject(config)||config.schema_version!==1||!Array.isArray(config.sources)||!config.sources.length)throw Error('Invalid local configuration');
 const entries=config.sources.map(entry=>{
  if(!plainObject(entry)||!validateContract('source',entry.source)||!plainObject(entry.options))throw Error('Invalid source configuration');
  const source=entry.source,options=entry.options;
  const factory=factories.get(source.adapter_id);
  if(!factory||source.provider!==factory.provider||source.scope!==factory.scope||source.capabilities.delta||source.capabilities.deletion)throw Error('Invalid adapter or scope');
  if(Object.keys(options).some(k=>!factory.keys.includes(k)))throw Error('Unknown adapter option');
  const adapter=factory.make(options,root),identity=factory.identity(options,source);
  const fingerprint=createHash('sha256').update(JSON.stringify([source.provider,source.adapter_id,source.person_id,source.account_id,identity])).digest('hex');
  return {source,adapter,fingerprint};
 });
 registry(entries.map(x=>x.source));
 return entries;
}
export async function runLocal(dir,key,{now=()=>new Date().toISOString(),provider=null,excludeProvider=null}={}){
 const root=privateDirectory(dir);
 const entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const enabled=entries.filter(e=>e.source.enabled),providers=new Set(enabled.map(e=>e.source.provider));
 if(provider!==null&&excludeProvider!==null||[provider,excludeProvider].some(p=>p!==null&&!providers.has(p)))throw Error('Invalid sync provider selection');
 const selected=enabled.filter(e=>(provider===null||e.source.provider===provider)&&(excludeProvider===null||e.source.provider!==excludeProvider));
 if((provider!==null||excludeProvider!==null)&&!selected.length)throw Error('No selected sources');
 const store=new PrivateStore(root,key);
 try{
  for(const e of selected)store.assertSource(e.source.source_id,e.fingerprint);
  const results=[];
  for(const {source,adapter,fingerprint} of selected){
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
 if(![2,4].includes(args.length)||args[0]!=='--store-dir'||args.length===4&&!['--provider','--exclude-provider'].includes(args[2]))throw Error('Usage: node pie/core/sync.mjs --store-dir /private/path [--provider NAME | --exclude-provider NAME]');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{
  const result=await runLocal(args[1],key,{provider:args[2]==='--provider'?args[3]:null,excludeProvider:args[2]==='--exclude-provider'?args[3]:null});
  console.log(JSON.stringify(result,null,2));
  if(result.some(r=>r.status!=='complete'))process.exitCode=2;
 }finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('PIE sync failed. Check local configuration, permissions, key, lock and network. No source data was logged.');process.exitCode=1});
