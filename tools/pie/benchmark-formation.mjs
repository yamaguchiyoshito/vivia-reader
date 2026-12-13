// Synthetic benchmark only. No private store, network, or real data.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {normalize} from '../../pie/core/evidence.mjs';
import {buildFormationSignals} from '../../pie/core/formation-signals.mjs';
import {buildFormationReconstruction} from '../../pie/core/formation-reconstruction.mjs';
import {advanceFormationCheckpoint,completeFormationCheckpoint} from '../../pie/core/formation-backfill.mjs';

const args=process.argv.slice(2);
const n=args.length===0?1000:args.length===2&&args[0]==='--records'?Number(args[1]):NaN;
if(!Number.isSafeInteger(n)||n<100||n>30000)throw Error('Usage: node tools/pie/benchmark-formation.mjs [--records 100..30000]');
const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const asOf='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
const date=(month,day=1)=>new Date(Date.UTC(2022,month,day)).toISOString();
const rules={schema_version:1,rules:[
 ...Array.from({length:6},(_,i)=>({axis:'object',key:'topic-'+i,label:'Synthetic topic '+i,aliases:['synthetic topic '+i]})),
 ...[['context','workshop','in workshop'],['method','compare','compare plots'],['objective','create','create habitats'],['commitment','build','built a plot']].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))
]};
const item=(i,month,observed)=>normalize({external_id:'fixture:'+i,title:'Synthetic note',item_type:'document',text:'synthetic topic '+i%6+' in workshop compare plots create habitats built a plot fixture '+i,created_at:date(month,1+i%27),origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'}},source,observed);
const evidence=Array.from({length:n},(_,i)=>item(i,i%24,asOf));
const cutoffs=Array.from({length:24},(_,i)=>new Date(Date.UTC(2022,i+1,1)-1).toISOString());
function timed(fn){const start=performance.now(),value=fn();return {value,ms:Number((performance.now()-start).toFixed(1))}}
const signal=timed(()=>buildFormationSignals({evidence,sources:[source],rules,asOf}).snapshot);
const base={snapshot:signal.value,evidence,sources:[source],cutoffs};
const full=timed(()=>buildFormationReconstruction(base));
const cold=timed(()=>advanceFormationCheckpoint({...base,batchSize:241}));
assert.deepEqual(completeFormationCheckpoint(base,cold.value.checkpoint),full.value);
const added=[...evidence,item(n,22,later)];
const nextSignal=timed(()=>buildFormationSignals({evidence:added,sources:[source],rules,asOf:later,previous:signal.value}));
const next={...base,snapshot:nextSignal.value.snapshot,evidence:added};
const nextFull=timed(()=>buildFormationReconstruction(next));
const delta=timed(()=>advanceFormationCheckpoint({...next,previous:cold.value.checkpoint,batchSize:241}));
const final=timed(()=>completeFormationCheckpoint(next,delta.value.checkpoint));
assert.deepEqual(final.value,nextFull.value);
console.log(JSON.stringify({synthetic_records:n,cutoffs:cutoffs.length,signal_ms:signal.ms,full_reconstruction_ms:full.ms,cold_checkpoint_ms:cold.ms,delta_signal_ms:nextSignal.ms,delta_signal_cache_hits:nextSignal.value.stats.cache_hits,full_after_add_ms:nextFull.ms,delta_checkpoint_ms:delta.ms,delta_finalize_ms:final.ms,delta_reused:delta.value.stats.reused,delta_computed:delta.value.stats.computed,differential_equal:true,node:process.version},null,2));
