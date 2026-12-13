// Local review workflow. No network, LLM calls, or plaintext stdout.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {hash,canonical} from './graph-evidence.mjs';
import {batchFromTemporal,batchFromPilot,registerReviewBatch,applyReview,projectReview} from './review-engine.mjs';

export function runLocalReview(dir,key,mode){
 const root=privateDirectory(dir),store=new PrivateStore(root,key);
 try{
  let ledger=store.readReviewLedger(),batch;
  if(mode==='--prepare'){
   const snapshot=store.readTemporalHistory().snapshots.at(-1);
   if(!snapshot)throw Error('Build a temporal profile before review');
   const g=store.readGraph(),d=store.readDividualGraph();
   if(!g||!d||snapshot.profile.parent_graph_hash!==hash(canonical(g))||snapshot.profile.parent_dividual_hash!==hash(canonical(d)))throw Error('Rebuild temporal profile before preparing a new batch');
   batch=batchFromTemporal(snapshot);
   ledger=registerReviewBatch(ledger,batch);
  }else if(mode==='--apply'){
   const request=JSON.parse(readSecure(join(root,'review-decisions.json')));
   ledger=applyReview(ledger,request);batch=ledger.batches.find(b=>b.batch_id===request.batch_id);
  }else if(mode==='--import-pilot'){
   // Explicit local action; reapply only the supplied human decisions, never
   // trust precomputed status or a replacement ledger from an imported file.
   const packet=JSON.parse(readSecure(join(root,'pilot-reviewed-package.json')));
   batch=batchFromPilot(packet.source_report);
   ledger=applyReview(registerReviewBatch(ledger,batch),packet.submission);
  }else throw Error('Unknown review command');
  store.saveReviewLedger(ledger);
  const projection=projectReview(ledger,batch.batch_id);
  // An explicit local review command may create a private, readable review view.
  // No excerpts, credentials or raw conversations are added to the view.
  const view={batch,projection};
  const filename='review-view-'+hash(canonical(view))+'.json';
  const path=join(root,filename),body=JSON.stringify(view,null,2)+'\n';
  try{writeFileSync(path,body,{mode:0o600,flag:'wx'})}
  catch(e){if(e.code!=='EEXIST'||readSecure(path)!==body)throw Error('Cannot write private review view')}
  return {view_file:filename,batches:ledger.batches.length,submissions:ledger.events.length,counts:projection.counts};
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==3||args[0]!=='--store-dir'||!['--prepare','--apply','--import-pilot'].includes(args[2]))throw Error('Usage: node pie/core/review-local.mjs --store-dir /private/path --prepare|--apply|--import-pilot');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(runLocalReview(args[1],key,args[2]),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE review failed. Verify review batch, explicit decisions, local permissions, key and temporal history. No source data was logged.');process.exitCode=1}
