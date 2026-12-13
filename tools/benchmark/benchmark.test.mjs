import test from 'node:test';
import assert from 'node:assert/strict';
import { stats,percentile,manifest } from './shared.mjs';
import { mkdtempSync,writeFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('nearest-rank quantile handles empty and invalid measurements',()=>{
  assert.equal(percentile([4,1,3,2],.5),2);
  assert.equal(percentile([4,1,3,2],.95),4);
  assert.equal(stats([]).p95,null);
  assert.equal(percentile([NaN],.5),null);
});
test('content manifest is stable independent of file creation order and changes on edit',()=>{
  const a=mkdtempSync(join(tmpdir(),'vivia-bench-')),b=mkdtempSync(join(tmpdir(),'vivia-bench-'));
  try{
    writeFileSync(join(a,'b'),'b');writeFileSync(join(a,'a'),'a');
    writeFileSync(join(b,'a'),'a');writeFileSync(join(b,'b'),'b');
    assert.deepEqual(manifest(a),manifest(b));
    writeFileSync(join(b,'a'),'new');assert.notEqual(manifest(a).hash,manifest(b).hash);
  }finally{rmSync(a,{recursive:true,force:true});rmSync(b,{recursive:true,force:true})}
});
