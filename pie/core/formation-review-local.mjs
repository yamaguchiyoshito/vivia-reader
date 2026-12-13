// Explicit local human review. No automatic submission, network, or private stdout.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {canonical,hash} from './graph-evidence.mjs';

export function runLocalFormationReview(dir,key,mode,{recordedAt=new Date().toISOString()}={}){
 const root=privateDirectory(dir),store=new PrivateStore(root,key);
 try{
  let result;
  if(mode==='--prepare')result=store.prepareFormationReview();
  else if(mode==='--apply')result=store.applyFormationReview(JSON.parse(readSecure(join(root,'formation-review-decisions.json'))),recordedAt);
  else throw Error('Unknown formation review command');
  const view=store.readFormationReviewView(result.batch_id);
  // Explicit opt-in local plaintext view includes referenced anchored snippets.
  // Never overwrite an existing file or follow a symlink.
  const filename='formation-review-view-'+hash(canonical(view))+'.json';
  const path=join(root,filename),body=JSON.stringify(view,null,2)+'\n';
  try{writeFileSync(path,body,{mode:0o600,flag:'wx'})}
  catch(e){if(e.code!=='EEXIST'||readSecure(path)!==body)throw Error('Cannot write private formation review view')}
  return {view_file:filename,inserted:result.inserted,counts:view.projection.counts,queue_count:view.projection.queue.length};
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==3||args[0]!=='--store-dir'||!['--prepare','--apply'].includes(args[2]))throw Error('Usage: node pie/core/formation-review-local.mjs --store-dir /private/path --prepare|--apply');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(runLocalFormationReview(args[1],key,args[2]),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE formation review failed. Verify local history, explicit decisions, permissions, and key. No source data was logged.');process.exitCode=1}
