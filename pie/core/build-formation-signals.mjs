// Local-only signal extraction. Logs counts, never content or profile labels.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {lstatSync} from 'node:fs';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';

function optionalJson(path){
 try{lstatSync(path)}catch(e){if(e.code==='ENOENT')return null;throw e}
 return JSON.parse(readSecure(path));
}
export function buildLocalFormationSignals(dir,key,{asOf=new Date().toISOString()}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const rules=JSON.parse(readSecure(join(root,'formation-rules.json')));
 const proposals=optionalJson(join(root,'formation-proposals.json'));
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  return store.buildFormationSignals({sources:entries.map(e=>e.source),rules,proposals,asOf});
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/build-formation-signals.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(buildLocalFormationSignals(args[1],key),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE formation signal build failed. Verify local source registry, evidence, rules, proposals, and key. No source data was logged.');process.exitCode=1}
