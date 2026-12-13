// Local-only reconstruction. No personal data or inferred labels in CLI output.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {lstatSync} from 'node:fs';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';

function optionalConfig(path){
 try{lstatSync(path)}catch(e){if(e.code==='ENOENT')return {};throw e}
 const x=JSON.parse(readSecure(path));
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!['cutoffs','policy'].includes(k)))throw Error('Invalid reconstruction configuration');
 return x;
}
export function buildLocalFormation(dir,key,{recordedAt=new Date().toISOString(),withDividuals=false}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const config=optionalConfig(join(root,'formation-reconstruction.json'));
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  return store.buildFormationReconstruction({sources:entries.map(e=>e.source),recordedAt,withDividuals,...config});
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(![2,3].includes(args.length)||args[0]!=='--store-dir'||args.length===3&&args[2]!=='--with-dividuals')throw Error('Usage: node pie/core/build-formation.mjs --store-dir /private/path [--with-dividuals]');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(buildLocalFormation(args[1],key,{withDividuals:args.length===3}),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE formation reconstruction failed. Verify current signals, local configuration, optional dividual graph, and key. No source data was logged.');process.exitCode=1}
