// Local-only generation of reviewable dividual hypotheses.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {generateDividualGraph} from './dividual-engine.mjs';

export function buildLocalDividualGraph(dir,key,{asOf=new Date().toISOString()}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const rules=JSON.parse(readSecure(join(root,'dividual-rules.json')));
 const p=join(root,'dividual-proposals.json'),proposals=existsSync(p)?JSON.parse(readSecure(p)):null;
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  const graph=store.readGraph(),snapshot=generateDividualGraph({evidence:store.all(),sources:entries.map(e=>e.source),graph,rules,proposals,asOf});
  if(!snapshot.coverage.eligible_records)throw Error('No eligible evidence');
  snapshot.source_coverage=entries.filter(e=>e.source.enabled).map(e=>{
   const c=store.coverage(e.source.source_id);
   return {source_id:e.source.source_id,status:c?.status??'not_synced',last_success_at:c?.last_success_at??null,coverage:c?.coverage??null};
  });
  store.saveDividualGraph(snapshot);
  return {contexts:snapshot.contexts.length,dividual_candidates:snapshot.dividuals.length,relation_candidates:snapshot.relations.length,insufficient_recurrence:snapshot.review_queue.length,coverage:snapshot.coverage};
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/build-dividuals.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(buildLocalDividualGraph(args[1],key),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE dividual build failed. Verify local configuration, current graph, evidence, rules, proposal anchors and key. No source data was logged.');process.exitCode=1}
