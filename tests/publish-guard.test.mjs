import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publishDecision} from '../tools/build/publish-guard.mjs';

const A='a'.repeat(40),B='b'.repeat(40);

test('an older build does not replace a newer commit on Pages',()=>{
  // Pages has B, and B contains A: this run is late.
  assert.equal(publishDecision(A,B,()=>true).publish,false);
});

test('a newer or unrelated build publishes',()=>{
  assert.equal(publishDecision(B,A,()=>false).publish,true);
  // The same commit staged again (the hourly run, a manual run) publishes.
  assert.equal(publishDecision(A,A,()=>{throw Error('not asked')}).publish,true);
});

test('what cannot be read publishes, as before the guard',()=>{
  assert.equal(publishDecision(A,'',()=>true).publish,true);
  assert.equal(publishDecision('',B,()=>true).publish,true);
  assert.equal(publishDecision(A,'not a commit',()=>true).publish,true);
  assert.equal(publishDecision(A,B,()=>{throw Error('unknown commit')}).publish,true);
});

test('the publish job asks the guard before it deploys',()=>{
  const flow=readFileSync(new URL('../.github/workflows/observe.yml',import.meta.url),'utf8'),deploy=flow.slice(flow.indexOf('\n  deploy:'));
  const guard=deploy.indexOf('run: node tools/build/publish-guard.mjs "$BUILT"'),publish=deploy.indexOf('uses: actions/deploy-pages@v4');
  assert.ok(guard>0&&publish>guard);
  assert.ok(deploy.includes('BUILT: ${{ needs.build.outputs.sha }}'));
  assert.ok(deploy.includes("if: steps.guard.outputs.publish == 'true'\n        uses: actions/deploy-pages@v4"));
  assert.ok(deploy.includes('deployments: read')&&deploy.includes('fetch-depth: 0'));
});
