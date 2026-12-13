// Paired fixed-step CPU kernel measurement; no browser/compositor in this benchmark.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {createWaveClock} from '../../apps/reader/src/experiences/shoreline/model/waves.js';
import {createSurfaceFields} from '../../apps/reader/src/experiences/shoreline/model/residue.js';
import {createShoreRenderer} from '../../apps/reader/src/experiences/shoreline/rendering/renderer.js';
import {createSurfaceFields as referenceFields} from '../../tests/fixtures/shoreline-residue-reference.mjs';
import {createShoreRenderer as originalRenderer} from '../../tests/fixtures/shoreline-renderer-reference.mjs';
import {createShoreRenderer as a1Renderer} from '../../tests/fixtures/shoreline-renderer-a1-reference.mjs';
import {installRasterCapture} from '../../tests/fixtures/shoreline-canvas.mjs';
import {environment,stats,report} from '../benchmark/shared.mjs';
const capture=installRasterCapture(),rows=[];
const a1=process.argv.includes('--a1');
const referenceRenderer=a1?a1Renderer:originalRenderer;
function run(scenario,old){
 const {cols,rows,W,H}=scenario,seed=42,clock=createWaveClock(seed);
 const field=(old&&!a1?referenceFields:createSurfaceFields)(clock,seed,cols,rows),renderer=(old?referenceRenderer:createShoreRenderer)();
 // Warm the initial raster and both loops. Match the exact simulated time.
 for(let i=0;i<=15;i++){const t=i/30;field.advance(t);renderer.render(capture.context,W,H,t,clock,field)}
 const step=[],raster=[];
 for(let i=16;i<=75;i++){
  const t=i/30,a=performance.now();field.advance(t);const b=performance.now();
  renderer.render(capture.context,W,H,t,clock,field);const c=performance.now();
  step.push(b-a);raster.push(c-b);
 }
 const digest=createHash('sha256');
 for(const array of [field.foam,field.film,field.wet,field.depth,field.everWet,capture.read().data])digest.update(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
 return {step,raster,total:step.map((ms,i)=>ms+raster[i]),digest:digest.digest('hex')};
}
try{
 for(const scenario of [{name:'desktop',cols:512,rows:240,W:1440,H:700},{name:'mobile',cols:384,rows:160,W:390,H:680}]){
  const before=[],after=[];
  for(let i=0;i<3;i++){
   for(const old of i%2===0?[true,false]:[false,true]){
    (old?before:after).push(run(scenario,old));
   }
   assert.equal(before[i].digest,after[i].digest,scenario.name+' output bytes');
  }
  const summarize=runs=>Object.fromEntries(['step','raster','total'].map(k=>[k,stats(runs.flatMap(x=>x[k]))]));
  const a=summarize(before),b=summarize(after),row={scenario,before:a,after:b,raw:{before,after},exact:true};
  rows.push(row);
  console.log('SHORELINE_KERNEL '+JSON.stringify({scenario:scenario.name,steps:a.step.count,beforeStepP50:a.step.p50,afterStepP50:b.step.p50,beforeRasterP50:a.raster.p50,afterRasterP50:b.raster.p50,beforeTotalP50:a.total.p50,afterTotalP50:b.total.p50,beforeTotalP95:a.total.p95,afterTotalP95:b.total.p95,exact:true}));
 }
 report(process.argv[2]??'benchmark-results/shoreline-hotloops.json',{schemaVersion:1,referenceCommit:a1?'94aea8403f7ce292f3b784347097893db4b7b37f':'01b7182cfdd928612cd5be4c8e99a2459f466189',environment:environment(),method:'60 fixed 30Hz steps per repetition, 3 alternating repetitions, actual grid and pixel buffers; CPU kernel and mocked vector canvas only',rows});
}finally{capture.restore()}
