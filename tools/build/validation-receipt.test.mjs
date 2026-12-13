import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sourceFingerprint,artifactFingerprint,verificationKey,receiptMatches,canReuse,createReceipt } from './validation-receipt.mjs';
import { validateObservations,validateStagedObservations } from './validate-observations.mjs';

const env={node:'22.test',platform:'linux',arch:'x64',runnerImage:'fixture',runnerImageVersion:'1',playwright:'1.51.1'};
function fixture(fn){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'vivia-receipt-')));
  try{
    const source=join(root,'source'),stage=join(root,'stage'),receipt=join(root,'cache','receipt.json');
    for(const dir of [source,stage])mkdirSync(join(dir,'analytics'),{recursive:true});
    execFileSync('git',['init','-q'],{cwd:source});
    for(const dir of [source,stage]){
      writeFileSync(join(dir,'app.js'),'export const x=1;\n');
      writeFileSync(join(dir,'analytics/latest.json'),'{}');
      writeFileSync(join(dir,'analytics/history.json'),'[]');
    }
    writeFileSync(join(source,'test.mjs'),'test version one');
    execFileSync('git',['add','.'],{cwd:source});
    fn({source,stage,receipt});
  }finally{rmSync(root,{recursive:true,force:true})}
}
test('analytics-only changes preserve the key; code, tests, knowledge and environment invalidate',()=>fixture(({source,stage})=>{
  const key=verificationKey(source,stage,env);
  for(const dir of [source,stage])writeFileSync(join(dir,'analytics/latest.json'),'{"changed":true}');
  assert.deepEqual(verificationKey(source,stage,env),key);
  writeFileSync(join(source,'test.mjs'),'test version two');
  assert.notEqual(verificationKey(source,stage,env).key,key.key);
  writeFileSync(join(source,'test.mjs'),'test version one');
  writeFileSync(join(source,'knowledge.json'),'new knowledge');
  execFileSync('git',['add','knowledge.json'],{cwd:source});
  assert.notEqual(verificationKey(source,stage,env).key,key.key);
  assert.notEqual(sourceFingerprint(source,{...env,runnerImageVersion:'2'}),sourceFingerprint(source,env));
  writeFileSync(join(stage,'app.js'),'export const x=2;');
  assert.notEqual(artifactFingerprint(stage),key.artifact);
}));
test('reuse requires exact cache hit, allowed event, and matching verified receipt',()=>fixture(({source,stage,receipt})=>{
  const key=verificationKey(source,stage,env),options={exactHit:true,allowReuse:true};
  assert.equal(canReuse(receipt,key,options),false);
  createReceipt(receipt,key);
  assert.equal(canReuse(receipt,key,options),true);
  assert.equal(canReuse(receipt,key,{...options,exactHit:false}),false);
  assert.equal(canReuse(receipt,key,{...options,allowReuse:false}),false);
  const saved=JSON.parse(readFileSync(receipt,'utf8'));
  assert.equal(receiptMatches({...saved,artifact:'0'.repeat(64)},key),false);
  writeFileSync(receipt,'broken');
  assert.equal(canReuse(receipt,key,options),false);
  symlinkSync(join(stage,'app.js'),join(stage,'unreviewed.js'));
  assert.throws(()=>artifactFingerprint(stage),/Non-regular/);
}));
const id='0123456789abcdef01234567',start='2026-12-13T00:00:00Z',end='2026-12-13T01:00:00Z';
const latest={at:end,pages:{[id]:{title:'Public article',views:12,created:1}}};
const row={start,end,changes:[{id,title:'Public article',delta:2,ageDays:1}],resets:0,new:0,removed:0};
test('observation contract accepts initialization and valid fresh data, rejects inconsistent or malformed intervals',()=>{
  assert.deepEqual(validateObservations(null,[]),{status:'not_initialized',articles:0,intervals:0});
  assert.deepEqual(validateObservations(latest,[row]),{status:'validated',articles:1,intervals:1});
  assert.throws(()=>validateObservations(latest,null),/history array/);
  assert.throws(()=>validateObservations(latest,[{...row,changes:[{...row.changes[0],delta:-1}]}]),/interval change/);
  assert.throws(()=>validateObservations(latest,[row,row]),/interval order/);
  assert.throws(()=>validateObservations({...latest,at:'2026-12-13T02:00:00Z'},[row]),/latest\/history mismatch/);
  assert.throws(()=>validateObservations({...latest,pages:{[id]:{...latest.pages[id],views:-1}}},[row]),/article record/);
});
test('real checked-in public observation snapshot conforms',()=>{
  assert.ok(['validated','not_initialized'].includes(validateStagedObservations(process.cwd()).status));
});
