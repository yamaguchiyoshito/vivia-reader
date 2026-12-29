// The publish checks run in parts on separate runners. A check that sits in no part,
// or a part that no runner is given, would let an unverified site be published.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {READER_PARTS,PUBLISH_PARTS,SCENE_SCRIPTS,partSelector} from '../scripts/smoke-parts.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('every check in the Reader contract sits in exactly one part',()=>{
  const lines=read('scripts/smoke-reader-routes.mjs').split('\n');
  const launch=lines.findIndex(l=>l.startsWith('  browser=await chromium.launch('));
  const end=lines.findIndex(l=>l.startsWith('}finally{await browser?.close()'));
  assert.ok(launch>0&&end>launch);
  const marks=[];
  lines.forEach((line,i)=>{const m=line.match(/\/\/ part:(\w+)$/);if(m)marks.push({i,name:m[1],open:line.startsWith("  if(only('"+m[1]+"')){")})});
  assert.deepEqual(marks.filter(m=>m.open).map(m=>m.name),READER_PARTS);
  assert.equal(marks.length,READER_PARTS.length*2);
  marks.forEach((m,k)=>{
    assert.equal(m.open,k%2===0,'Parts must not nest: '+m.name);
    if(!m.open){assert.equal(m.name,marks[k-1].name);assert.equal(lines[m.i],'  }// part:'+m.name)}
    // Nothing may run between the parts: a part opens right after the launch or the part before it.
    assert.equal(m.i,k===0?launch+1:m.open?marks[k-1].i+1:m.i,'Code outside a part before '+m.name);
  });
  assert.equal(marks.at(-1).i+1,end,'Code after the last part');
});

test('the workflows give every part a runner',()=>{
  for(const path of ['.github/workflows/observe.yml','.github/workflows/diurnal-preview.yml']){
    const m=read(path).match(/^\s+part: \[([^\]]+)\]$/m);
    assert.ok(m,path);
    assert.deepEqual(m[1].split(',').map(x=>x.trim()),PUBLISH_PARTS,path);
    assert.match(read(path),/node scripts\/smoke-parts\.mjs "\$PART" /,path);
  }
  for(const script of SCENE_SCRIPTS)read('scripts/'+script);
});

test('publishing waits for every part, or for a receipt of the same inputs',()=>{
  const flow=read('.github/workflows/observe.yml'),deploy=flow.slice(flow.indexOf('\n  deploy:'));
  assert.match(deploy,/needs: \[build, models, verify\]/);
  assert.ok(deploy.includes("needs.build.result == 'success' && ((needs.models.result == 'success' && needs.verify.result == 'success') || (needs.models.result == 'skipped' && needs.verify.result == 'skipped' && needs.build.outputs.reuse == 'true'))"));
});

test('an unknown part is an error, and no part means all of them',()=>{
  assert.throws(()=>partSelector('nope'));
  assert.throws(()=>partSelector('')('nope'));
  const all=partSelector('');assert.ok(READER_PARTS.every(all));
  const one=partSelector('maps');assert.deepEqual(READER_PARTS.filter(one),['maps']);
});
