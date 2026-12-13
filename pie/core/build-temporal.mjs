// Local-only reconstruction of temporal profile snapshots.
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {configure} from './sync.mjs';
import {PrivateStore,privateDirectory,keyFromHex,readSecure} from './private-store.mjs';
import {buildTemporalProfile} from './temporal-engine.mjs';
export function buildLocalTemporalProfile(dir,key,{asOf=new Date().toISOString(),gapDays=90}={}){
 const root=privateDirectory(dir),entries=configure(JSON.parse(readSecure(join(root,'sources.json'))),{root});
 const store=new PrivateStore(root,key);
 try{
  for(const {source,fingerprint} of entries)store.assertSource(source.source_id,fingerprint);
  const graph=store.readGraph(),dividual=store.readDividualGraph();
  const history=store.readTemporalHistory(),latest=history.snapshots.at(-1),previous=latest?.profile??null;
  const coverage=entries.filter(e=>e.source.enabled).map(e=>{
   const c=store.coverage(e.source.source_id);
   return {source_id:e.source.source_id,status:c?.status??'not_synced',last_success_at:c?.last_success_at??null,coverage:c?.coverage??null};
  });
  const input={evidence:store.all(),sources:entries.map(e=>e.source),graph,dividual,coverage,asOf,gapDays,previous};
  // Reconstruct with the same predecessor to verify exact replay of an existing observation.
  if(previous&&Date.parse(previous.observed_at)===Date.parse(asOf))input.previous=history.snapshots.at(-2)?.profile??null;
  const profile=buildTemporalProfile(input);
  const inserted=store.saveTemporalProfile(profile);
  const state_counts={};
  for(const e of profile.entities)state_counts[e.timeline.state]=(state_counts[e.timeline.state]??0)+1;
  return {inserted,snapshots:history.snapshots.length+Number(inserted),entities:profile.entities.length,changes:profile.delta.changes.length,state_counts,coverage_sufficient_for_absence:profile.coverage.sufficient};
 }finally{store.close()}
}
function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/build-temporal.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);
 try{console.log(JSON.stringify(buildLocalTemporalProfile(args[1],key),null,2))}finally{key.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main()}catch{console.error('PIE temporal build failed. Verify current graphs, evidence, private configuration, observation time and key. No source data was logged.');process.exitCode=1}
