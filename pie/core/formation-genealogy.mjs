// M8.4: two-clock candidate genealogy plus immutable interpretation history.
import {canonical,hash} from './graph-evidence.mjs';
import {prepareFormationReconstruction,RECONSTRUCTION_VERSION} from './formation-reconstruction.mjs';
import {reconstructPrefix} from './formation-prefix.mjs';
import {buildGenealogyView,validateGenealogyView} from './formation-genealogy-graph.mjs';

export const GENEALOGY_VERSION='pie-formation-genealogy-v1';
const digest=x=>hash(canonical(x));
const eq=(a,b)=>canonical(a)===canonical(b);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const strict=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function buildFormationGenealogy({reconstruction,signals,evidence,sources}){
 const p=reconstruction?.profile;
 if(!p||p.engine_version!==RECONSTRUCTION_VERSION||p.privacy!=='private'||!iso(p.as_of)||!iso(reconstruction.recorded_at)||reconstruction.recorded_at<p.as_of||reconstruction.snapshot_id!==digest([reconstruction.previous_id,reconstruction.recorded_at,p])||p.parent_signals_hash!==digest(signals)||p.person_ref!==signals?.person_ref||p.as_of!==signals.as_of||!Array.isArray(p.prefixes)||!p.prefixes.length)throw Error('Stale or invalid reconstruction parent');
 const prepared=prepareFormationReconstruction({snapshot:signals,evidence,sources});
 const views={};
 for(const mode of ['retrospective','known_at_cutoff']){
  const prefixes=p.prefixes.map(x=>{
   const v=x[mode];
   if(!v||x.source_cutoff!==v.source_cutoff||v.mode!==mode||!iso(v.source_cutoff)||v.source_cutoff>p.as_of||v.knowledge_cutoff!==(mode==='retrospective'?p.as_of:v.source_cutoff))throw Error('Invalid genealogy prefix parent');
   return v;
  });
  if(prefixes.at(-1).source_cutoff!==p.as_of){
   // Explicit reconstruction grids may end before the latest source cutoff.
   // At the current knowledge time both modes have the same visible Evidence.
   prefixes.push(mode==='retrospective'?p.current:reconstructPrefix(prepared,p.as_of,p.as_of,mode,p.policy));
  }
  if(prefixes.at(-1).source_cutoff!==p.as_of||prefixes.at(-1).knowledge_cutoff!==p.as_of)throw Error('Invalid genealogy current cutoff');
  views[mode]=buildGenealogyView(prefixes,prepared,mode);
 }
 return {schema_version:1,engine_version:GENEALOGY_VERSION,privacy:'private',scope:'genealogy_candidates_not_causal_or_identity_assertions',person_ref:p.person_ref,as_of:p.as_of,parent_reconstruction_ref:reconstruction.snapshot_id,parent_signals_hash:p.parent_signals_hash,views,coverage:structuredClone(p.coverage)};
}
export function emptyGenealogyHistory(){return {schema_version:1,engine_version:GENEALOGY_VERSION,privacy:'private',snapshots:[]}}
export function validateGenealogyHistory(history){
 if(!strict(history,['schema_version','engine_version','privacy','snapshots'])||history.schema_version!==1||history.engine_version!==GENEALOGY_VERSION||history.privacy!=='private'||!Array.isArray(history.snapshots)||history.snapshots.length>1000)throw Error('Invalid genealogy history');
 let prior=null;
 for(const s of history.snapshots){
  const p=s?.profile;
  if(!strict(s,['snapshot_id','previous_id','recorded_at','profile'])||p?.schema_version!==1||p.engine_version!==GENEALOGY_VERSION||p.privacy!=='private'||typeof p.person_ref!=='string'||!iso(p.as_of)||!iso(s.recorded_at)||s.recorded_at<p.as_of||s.previous_id!==(prior?.snapshot_id??null)||s.snapshot_id!==digest([s.previous_id,s.recorded_at,p])||prior&&(prior.recorded_at>=s.recorded_at||prior.profile.person_ref!==p.person_ref))throw Error('Invalid genealogy history chain');
  for(const mode of ['retrospective','known_at_cutoff']){
   if(p.views?.[mode]?.mode!==mode)throw Error('Missing genealogy view');
   validateGenealogyView(p.views[mode]);
  }
  prior=s;
 }
 return history;
}
export function appendGenealogyHistory(history,profile,recordedAt){
 validateGenealogyHistory(history);
 const prior=history.snapshots.at(-1);
 if(prior&&eq(prior.profile,profile))return history;
 if(history.snapshots.length===1000)throw Error('Genealogy history capacity reached; do not silently delete');
 const previous_id=prior?.snapshot_id??null;
 const entry={snapshot_id:digest([previous_id,recordedAt,profile]),previous_id,recorded_at:recordedAt,profile};
 return validateGenealogyHistory({...history,snapshots:[...history.snapshots,entry]});
}
