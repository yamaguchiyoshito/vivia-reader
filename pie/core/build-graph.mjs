// Build private, reviewable graph candidates from the local evidence store.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {generateGraph} from './interest-graph.mjs';

export function buildLocalGraph(dir,key,{asOf=new Date().toISOString()}={}){
 const root=privateDirectory(dir);
 const entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const rules=JSON.parse(readSecure(join(root,'graph-rules.json')));
 const proposalPath=join(root,'graph-proposals.json');
 const proposals=existsSync(proposalPath)?JSON.parse(readSecure(proposalPath)):null;
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  const graph=generateGraph({evidence:store.all(),sources:entries.map(e=>e.source),rules,proposals,asOf});
  if(!graph.coverage.eligible_records)throw Error('No eligible evidence; run sync first');
  graph.source_coverage=entries.filter(e=>e.source.enabled).map(e=>{
   const c=store.coverage(e.source.source_id);
   return {source_id:e.source.source_id,status:c?.status??'not_synced',last_success_at:c?.last_success_at??null,coverage:c?.coverage??null};
  });
  store.saveGraph(graph);
  return {nodes:graph.nodes.length,relations:graph.relations.length,signals:graph.signals.length,assertions:graph.assertions.length,coverage:graph.coverage};
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/build-graph.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(buildLocalGraph(args[1],key),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE graph build failed. Verify private configuration, evidence, rules, key and proposal anchors. No source data was logged.');process.exitCode=1}
