import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXPERIENCES,resolveRoute,createModelMemo,mountExperience} from '../apps/reader/src/app/experiences.js';
import {renderExperienceMarkup} from '../tools/build/sync-experience-markup.mjs';

const expected=['shidoku','rail','map','wandering','rain','ripple','shoreline','shoka','trail','islands','discovery','observe'];
const get=id=>EXPERIENCES.find(e=>e.id===id);
test('registry owns exact public routes, labels, aliases, retry policy and generated static markup',()=>{
  assert.deepEqual(EXPERIENCES.map(e=>e.id),expected);
  assert.equal(new Set(EXPERIENCES.map(e=>e.id)).size,EXPERIENCES.length);
  for(const id of expected)assert.equal(resolveRoute('#'+id).entry,get(id));
  for(const hash of ['','#unknown','#__proto__','#shidoku/invalid'])assert.equal(resolveRoute(hash).entry.id,'shidoku');
  assert.equal(resolveRoute('#bottle').entry.id,'shoreline');
  assert.equal(resolveRoute('#bottle').alias,'shoreline');
  const article='0123456789abcdef01234567';
  assert.equal(resolveRoute('#shidoku/'+article).resumeId,article);
  assert.equal(get('rail').title,'最大路線図');assert.equal(get('rail').label,'路線');
  assert.equal(get('wandering').retry,'replace');assert.equal(get('ripple').retry,'reload');
  const html=readFileSync(new URL('../apps/reader/index.html',import.meta.url),'utf8');
  assert.equal(renderExperienceMarkup(html),html);
  assert.equal(renderExperienceMarkup(html.replace('>試読</a>','>WRONG</a>')),html);
});
test('registry plans share the intended data dependencies',()=>{
  assert.equal(get('trail').data,get('discovery').data);assert.equal(get('trail').data,get('islands').data);
  assert.equal(get('wandering').data,get('shoreline').data);
  assert.equal(get('map').data,get('rain').data);assert.equal(get('rail').data,get('shidoku').data);
  assert.deepEqual(get('ripple').data.sources,['seeds','seeds-fallback']);
  assert.deepEqual(get('observe').data.sources,['analytics/latest.json','analytics/history.json']);
  assert.ok(EXPERIENCES.every(e=>typeof e.load==='function'&&typeof e.mount==='function'&&typeof e.data.load==='function'));
});
test('model memo deduplicates in-flight work and allows retry after failure',async()=>{
  const memo=createModelMemo();let calls=0;
  const load=()=>{calls++;return 42};
  const a=memo('world',load),b=memo('world',load);assert.equal(a,b);assert.equal(await a,42);assert.equal(calls,1);
  await assert.rejects(memo('relations',()=>{throw Error('temporary')}),/temporary/);
  assert.equal(await memo('relations',()=>7),7);
});
test('mount dispatch uses only selected module and data, and aborted mounts do not attach',async()=>{
  const log=[],controller=new AbortController(),panel={},data=['pages'],module={};
  const entry={load:()=>{log.push('module');return module},data:{load:()=>{log.push('data');return data}},mount:(m,p,d,ctx)=>{assert.equal(m,module);assert.equal(p,panel);assert.equal(d,data);assert.equal(ctx.resumeId,'resume');log.push('mount')}};
  await mountExperience(entry,panel,controller.signal,'resume',{});
  assert.deepEqual(log,['module','data','mount']);
  const slow=new AbortController();let finish;
  const pending=mountExperience({...entry,data:{load:()=>new Promise(r=>{finish=r})}},panel,slow.signal,'resume',{});
  slow.abort();finish(data);await pending;
  assert.deepEqual(log,['module','data','mount','module']);
});
