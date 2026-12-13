// Local-only typed cross-document associations. No model calls or private stdout.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {lstatSync,writeFileSync} from 'node:fs';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {hash,canonical} from './graph-evidence.mjs';
function optionalJson(path){
 try{lstatSync(path)}catch(e){if(e.code==='ENOENT')return null;throw e}
 return JSON.parse(readSecure(path));
}
export function runLocalFormationLinks(dir,key,{recordedAt=new Date().toISOString(),inspect=false}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  if(inspect){
   const s=store.readFormationLinkHistory().snapshots.at(-1);
   if(!s)throw Error('Build temporal links first');
   // Explicit inspection only. This is sensitive, permission-0600 plaintext.
   const name='formation-links-view-'+hash(canonical(s))+'.json',path=join(root,name),body=JSON.stringify(s,null,2)+'\n';
   try{writeFileSync(path,body,{mode:0o600,flag:'wx'})}catch(e){if(e.code!=='EEXIST'||readSecure(path)!==body)throw Error('Cannot write private link view')}
   return {view_file:name,links:s.profile.views.retrospective.links.length};
  }
  const rules=JSON.parse(readSecure(join(root,'formation-link-rules.json'))),proposals=optionalJson(join(root,'formation-link-proposals.json'));
  return store.buildFormationLinks({sources:entries.map(e=>e.source),rules,proposals,recordedAt});
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(![2,3].includes(args.length)||args[0]!=='--store-dir'||args.length===3&&args[2]!=='--inspect')throw Error('Usage: node pie/core/build-formation-links.mjs --store-dir /private/path [--inspect]');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(runLocalFormationLinks(args[1],key,{inspect:args.length===3}),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE temporal link build failed. Verify current signals, local bridge configuration, proposal anchors, and key. No source data was logged.');process.exitCode=1}
