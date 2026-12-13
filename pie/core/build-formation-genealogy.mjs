// Local-only genealogy generation. Emit aggregate counts, not personal content.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
export function buildLocalFormationGenealogy(dir,key,{recordedAt=new Date().toISOString()}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  return store.buildFormationGenealogy({sources:entries.map(e=>e.source),recordedAt});
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/build-formation-genealogy.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(buildLocalFormationGenealogy(args[1],key),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE formation genealogy failed. Verify current reconstruction, source registry, committed Evidence, and key. No source data was logged.');process.exitCode=1}
