// The publish checks run in parts on separate runners. A check that sits in no part,
// or a part that no runner is given, would let an unverified site be published.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {READER_PARTS,PUBLISH_PARTS,SCENE_SCRIPTS,QUICK_WIDTH,partSelector,widths} from '../scripts/smoke-parts.mjs';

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
  // The preview before a merge runs every part at every width.
  const preview=read('.github/workflows/diurnal-preview.yml'),m=preview.match(/^\s+part: \[([^\]]+)\]$/m);
  assert.deepEqual(m[1].split(',').map(x=>x.trim()),PUBLISH_PARTS);
  assert.ok(preview.includes("VIVIA_SMOKE_QUICK: ${{ inputs.quick && '1' || '0' }}")&&/quick:[^]*?default: false/.test(preview));
  // Publishing runs the parts the build job chose.
  const publish=read('.github/workflows/observe.yml');
  assert.match(publish,/^\s+part: \$\{\{ fromJSON\(needs\.build\.outputs\.parts\) \}\}$/m);
  assert.ok(publish.includes('run: node tools/build/select-checks.mjs "$([ "$EVENT" = workflow_dispatch ] && echo --all || echo --published)"'));
  for(const flow of [preview,publish])assert.match(flow,/node scripts\/smoke-parts\.mjs "\$PART" /);
  for(const script of SCENE_SCRIPTS)read('scripts/'+script);
});

test('publishing waits for the chosen checks, or for a receipt of the same inputs',()=>{
  const flow=read('.github/workflows/observe.yml'),deploy=flow.slice(flow.indexOf('\n  deploy:'));
  assert.match(deploy,/needs: \[build, models, verify\]/);
  const checked="needs.models.result == 'success' && (needs.verify.result == 'success' || (needs.verify.result == 'skipped' && needs.build.outputs.parts == '[]'))";
  assert.ok(deploy.includes("if: ${{ !cancelled() && needs.build.result == 'success' && (("+checked+") || (needs.models.result == 'skipped' && needs.verify.result == 'skipped' && needs.build.outputs.reuse == 'true')) }}"));
});

test('the quick run keeps the phone width, and the full run keeps every width',()=>{
  assert.deepEqual(widths([1440,390],true),[QUICK_WIDTH]);
  assert.deepEqual(widths([320,390,768,1440],true),[QUICK_WIDTH]);
  assert.deepEqual(widths([1440,390],false),[1440,390]);
  assert.throws(()=>widths([768,1440],true));
});

test('an unknown part is an error, and no part means all of them',()=>{
  assert.throws(()=>partSelector('nope'));
  assert.throws(()=>partSelector('')('nope'));
  const all=partSelector('');assert.ok(READER_PARTS.every(all));
  const one=partSelector('maps');assert.deepEqual(READER_PARTS.filter(one),['maps']);
});
