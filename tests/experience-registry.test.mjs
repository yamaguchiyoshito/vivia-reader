import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXPERIENCES,resolveRoute,createModelMemo,mountExperience,ExperienceModuleError,retryFor} from '../apps/reader/src/app/experiences.js';
import {renderExperienceMarkup} from '../tools/build/sync-experience-markup.mjs';

const expected=['shidoku','rail','map','strata','zukan','wandering','rain','ripple','dive','shoreline','sky','galaxy','fog','town','platform','corner','towers','garden','branches','section','cities','airships','weight','wall','sprawl','shoka','offing','trail','islands','discovery','observe'];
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
  assert.equal(get('rail').title,'路線');assert.equal(get('rail').label,'路線');
  assert.equal(get('wandering').retry,'replace');assert.equal(get('ripple').retry,'reload');
  const html=readFileSync(new URL('../apps/reader/index.html',import.meta.url),'utf8');
  assert.equal(renderExperienceMarkup(html),html);
  assert.equal(renderExperienceMarkup(html.replace('>試読</a>','>WRONG</a>')),html);
});
test('registry plans share the intended data dependencies',()=>{
  assert.equal(get('trail').data,get('discovery').data);assert.equal(get('trail').data,get('islands').data);
  assert.equal(get('wandering').data,get('shoreline').data);
  assert.equal(get('sky').data,get('shidoku').data);assert.equal(get('fog').data,get('shidoku').data);
  assert.equal(get('map').data,get('rain').data);assert.deepEqual([...get('rail').data.sources],['railway','shelf','catalog']);
  assert.deepEqual([...get('galaxy').data.sources],['galaxy','shelf','catalog']);assert.equal(get('galaxy').environment,'night');
  assert.deepEqual([...get('strata').data.sources],['shelf','railway','strata','catalog']);assert.equal(get('strata').environment,'day');
  assert.deepEqual([...get('zukan').data.sources],['shelf','catalog','railway','strata','figures']);assert.equal(get('zukan').environment,'day');
  assert.deepEqual([...get('garden').data.sources],['landscape','strata','shelf']);assert.equal(get('garden').environment,'shared');
  assert.deepEqual([...get('offing').data.sources],['shelf','railway','landscape']);assert.equal(get('offing').environment,'day');
  assert.deepEqual([...get('branches').data.sources],['railway','branch-shapes']);assert.equal(get('branches').environment,'day');assert.equal(get('branches').label,'梢');
  assert.deepEqual([...get('towers').data.sources],['named-words','shelf']);assert.equal(get('towers').environment,'night');assert.equal(get('towers').label,'名');
  assert.deepEqual([...get('section').data.sources],['landscape','shelf','railway','strata']);assert.equal(get('section').environment,'day');assert.equal(get('section').label,'断面');
  assert.deepEqual([...get('airships').data.sources],['ship-plates','shelf','railway']);assert.equal(get('airships').environment,'day');assert.equal(get('airships').label,'船');
  assert.deepEqual([...get('cities').data.sources],['railway','shelf']);assert.equal(get('cities').environment,'day');assert.equal(get('cities').label,'街');
  assert.deepEqual([...get('sprawl').data.sources],['unnamed-words','shelf']);assert.equal(get('sprawl').environment,'day');assert.equal(get('sprawl').label,'増');
  assert.deepEqual([...get('weight').data.sources],['railway','shelf','figures']);assert.equal(get('weight').environment,'day');assert.equal(get('weight').label,'重');
  assert.deepEqual([...get('wall').data.sources],['shelf','volumes','strata','figures','catalog']);assert.equal(get('wall').environment,'day');assert.equal(get('wall').label,'壁');
  assert.deepEqual([...get('town').data.sources],['landscape','analytics/history.json']);assert.equal(get('town').environment,'night');
  assert.equal(get('platform').data,get('shoka').data);assert.equal(get('platform').environment,'night');assert.equal(get('platform').label,'ホーム');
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

test('every registry entry has a deferred import, without shell Experience imports',()=>{
  const shell=readFileSync(new URL('../apps/reader/src/app/index.js',import.meta.url),'utf8');
  assert.doesNotMatch(shell,/from\s+['"][^'"]*\/experiences\//);
  for(const entry of EXPERIENCES)assert.match(entry.load.toString(),/\bimport\(/,entry.id);
});
test('module errors require a fresh document while data failures retain existing retry policy',async()=>{
  const controller=new AbortController(),error=Error('temporary module failure');
  const entry={retry:'remount',load:()=>Promise.reject(error),data:{load:()=>[]},mount:()=>assert.fail('unexpected mount')};
  await assert.rejects(mountExperience(entry,{},controller.signal,null,{}),e=>{
    assert.ok(e instanceof ExperienceModuleError);assert.equal(e.cause,error);
    assert.equal(retryFor(entry,e),'replace');return true;
  });
  const dataError=Error('temporary data failure');
  await assert.rejects(mountExperience({...entry,load:()=>({}),data:{load:()=>Promise.reject(dataError)}},{},controller.signal,null,{}),e=>{
    assert.equal(e,dataError);assert.equal(retryFor(entry,e),'remount');return true;
  });
  assert.equal(retryFor(get('wandering'),dataError),'replace');
  assert.equal(retryFor(get('ripple'),dataError),'reload');
});

test('diurnal navigation is a partition with shared reading and independent appearance',async()=>{
  const {experiencesFor,environmentFor,appearanceFor,switchDestination}=await import('../apps/reader/src/app/experiences.js');
  assert.deepEqual(experiencesFor('day').map(e=>e.id),['shidoku','rail','map','strata','zukan','rain','garden','branches','section','cities','airships','weight','wall','sprawl','shoka','offing','trail','islands','discovery','observe']);
  assert.deepEqual(experiencesFor('night').map(e=>e.id),['shidoku','wandering','rain','ripple','dive','shoreline','sky','galaxy','fog','town','platform','corner','towers','garden']);
  assert.equal(environmentFor(get('shoreline'),'day'),'night');
  assert.equal(environmentFor(get('map'),'night'),'day');
  assert.equal(environmentFor(get('shidoku'),'night'),'night');
  assert.equal(switchDestination(get('shidoku'),'night'),'shidoku');
  // 庭 is the same view by day and by night, like reading.
  assert.equal(environmentFor(get('garden'),'night'),'night');assert.equal(switchDestination(get('garden'),'night'),'garden');
  assert.equal(switchDestination(get('map'),'night'),'rain');
  // 雨景 is the night default and is also open by day: it stays when the environment changes.
  assert.equal(environmentFor(get('rain'),'day'),'day');assert.equal(switchDestination(get('rain'),'day'),'rain');
  assert.equal(switchDestination(get('ripple'),'day'),'map');
  assert.equal(switchDestination(get('map'),'night',{night:'ripple'}),'ripple');
  assert.equal(switchDestination(get('map'),'night',{night:'observe'}),'rain');
  assert.equal(appearanceFor('night','auto'),'dark');
  assert.equal(appearanceFor('day','auto'),'light');
  assert.equal(appearanceFor('day','dark'),'dark');
  assert.equal(appearanceFor('night','light'),'light');
});
