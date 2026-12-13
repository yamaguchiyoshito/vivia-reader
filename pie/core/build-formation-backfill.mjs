// One bounded local reconstruction batch, then idempotent downstream finalization.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {lstatSync} from 'node:fs';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {projectFormationReview} from './formation-review.mjs';
import {prioritizeFormationReview} from './formation-review-priority.mjs';

function optionalConfig(path,keys){
 try{lstatSync(path)}catch(e){if(e.code==='ENOENT')return {};throw e}
 const x=JSON.parse(readSecure(path));
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!keys.includes(k)))throw Error('Invalid formation backfill configuration');
 return x;
}
export function runLocalFormationBackfill(dir,key,{recordedAt=new Date().toISOString()}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const reconstruction=optionalConfig(join(root,'formation-reconstruction.json'),['cutoffs','policy']);
 const options=optionalConfig(join(root,'formation-backfill.json'),['batchSize','withDividuals','reviewLimit']);
 const {batchSize=8,withDividuals=false,reviewLimit=20}=options;
 if(!Number.isSafeInteger(reviewLimit)||reviewLimit<1||reviewLimit>500)throw Error('Invalid review queue limit');
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  const sources=entries.map(e=>e.source);
  const result=store.advanceFormationBackfill({sources,recordedAt,withDividuals,batchSize,...reconstruction});
  if(!result.ready)return {...result,stage:'prefixes'};
  const genealogy=store.buildFormationGenealogy({sources,recordedAt});
  const review=store.prepareFormationReview();
  const projection=projectFormationReview(store.readFormationReviewLedger(),review.batch_id);
  const queue=prioritizeFormationReview(projection,{limit:reviewLimit});
  return {...result,stage:'complete',genealogy_inserted:genealogy.inserted,review_batch_inserted:review.inserted,review_pending:queue.total,review_selected:queue.selected.length,review_deferred:queue.deferred};
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/build-formation-backfill.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(runLocalFormationBackfill(args[1],key),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE formation backfill failed. Verify local signals, configuration, parent histories, and key. No source data was logged.');process.exitCode=1}
