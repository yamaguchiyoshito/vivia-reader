import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXPERIENCES,resolveRoute,createModelMemo,mountExperience,ExperienceModuleError,retryFor} from '../apps/reader/src/app/experiences.js';
import {renderExperienceMarkup} from '../tools/build/sync-experience-markup.mjs';

const expected=['shidoku','discovery','strata','rain','branches','ripple','dive','shoreline','sky','galaxy','fog','rail','map','zukan','shoka','trail','islands','seams','garden','town','corner','section','cities','airships','weight','wall','sprawl','offing','towers','wandering','platform','maze','seatrain','traces','zenji','kakkoku','foam','phase','observe'];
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
  assert.deepEqual([...get('traces').data.sources],['record-book','catalog']);assert.equal(get('traces').pack,'traces');assert.equal(get('traces').label,'覆字');assert.equal(get('traces').environment,'shared');
  assert.deepEqual([...get('strata').data.sources],['shelf','railway','strata','catalog']);assert.equal(get('strata').environment,'day');
  assert.deepEqual([...get('zukan').data.sources],['shelf','catalog','railway','strata','figures']);assert.equal(get('zukan').environment,'day');
  assert.deepEqual([...get('garden').data.sources],['landscape','strata','shelf']);assert.equal(get('garden').environment,'shared');
  assert.deepEqual([...get('offing').data.sources],['shelf','railway','landscape']);assert.equal(get('offing').environment,'day');
  assert.deepEqual([...get('branches').data.sources],['railway','branch-shapes']);assert.equal(get('branches').environment,'day');assert.equal(get('branches').label,'冬梢');
  assert.deepEqual([...get('towers').data.sources],['named-words','shelf']);assert.equal(get('towers').environment,'night');assert.equal(get('towers').label,'言塔');
  assert.deepEqual([...get('section').data.sources],['landscape','shelf','railway','strata']);assert.equal(get('section').environment,'day');assert.equal(get('section').label,'断面');
  assert.deepEqual([...get('airships').data.sources],['ship-plates','shelf','railway']);assert.equal(get('airships').environment,'day');assert.equal(get('airships').label,'空船');
  assert.deepEqual([...get('seams').data.sources],['shelf','connections','figures']);assert.equal(get('seams').environment,'day');assert.equal(get('seams').label,'継目');
  assert.deepEqual([...get('cities').data.sources],['railway','shelf']);assert.equal(get('cities').environment,'day');assert.equal(get('cities').label,'群街');
  assert.deepEqual([...get('sprawl').data.sources],['unnamed-words','shelf']);assert.equal(get('sprawl').environment,'day');assert.equal(get('sprawl').label,'増殖');
  assert.deepEqual([...get('weight').data.sources],['railway','shelf','figures']);assert.equal(get('weight').environment,'day');assert.equal(get('weight').label,'重力');
  assert.deepEqual([...get('wall').data.sources],['shelf','volumes','strata','figures','catalog']);assert.equal(get('wall').environment,'day');assert.equal(get('wall').label,'巨壁');
  assert.deepEqual([...get('town').data.sources],['landscape','analytics/history.json']);assert.equal(get('town').environment,'night');
  assert.deepEqual([...get('kakkoku').data.sources],['record-book','railway','analytics/history.json']);assert.equal(get('kakkoku').environment,'shared');assert.equal(get('kakkoku').pack,'traces');assert.equal(get('kakkoku').label,'各刻');
  assert.deepEqual([...get('phase').data.sources],['railway','shelf']);assert.equal(get('phase').environment,'shared');assert.equal(get('phase').pack,'matter');assert.equal(get('phase').label,'相転');
  assert.deepEqual([...get('seatrain').data.sources],['railway','shelf','catalog']);assert.equal(get('seatrain').environment,'shared');assert.equal(get('seatrain').pack,'otherworld');assert.equal(get('seatrain').label,'海線');
  assert.deepEqual([...get('maze').data.sources],['unnamed-words','named-words','shelf','record-book','catalog']);assert.equal(get('maze').environment,'shared');assert.equal(get('maze').pack,'otherworld');assert.equal(get('maze').label,'歩成');
  assert.equal(get('platform').data,get('shoka').data);assert.equal(get('platform').environment,'night');assert.equal(get('platform').label,'列車');
  assert.deepEqual(get('ripple').data.sources,['seeds','seeds-fallback']);
  assert.deepEqual(get('observe').data.sources,['analytics/latest.json','analytics/history.json']);
  assert.ok(EXPERIENCES.every(e=>typeof e.load==='function'&&typeof e.mount==='function'&&typeof e.data.load==='function'));
});
test('every tab name is two kanji',()=>{
  // The owner's rule for tab names, kept for the tabs to come. A word that does not exist is fine.
  for(const entry of EXPERIENCES){assert.match(entry.label,/^\p{Script=Han}{2}$/u,entry.id+' '+entry.label)}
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

test('day and night change inside a pack, with the tools shared and independent appearance',async()=>{
  const {experiencesFor,environmentFor,appearanceFor,switchDestination}=await import('../apps/reader/src/app/experiences.js');
  assert.deepEqual(experiencesFor('day','nature').map(e=>e.id),['shidoku','discovery','strata','rain','branches','observe']);
  assert.deepEqual(experiencesFor('night','nature').map(e=>e.id),['shidoku','rain','ripple','dive','shoreline','sky','galaxy','fog']);
  assert.deepEqual(experiencesFor('day','city').map(e=>e.id),['shidoku','discovery','rail','map','zukan','shoka','trail','islands','seams','garden','observe']);
  assert.deepEqual(experiencesFor('night','city').map(e=>e.id),['shidoku','garden','town','corner']);
  assert.deepEqual(experiencesFor('day','otherworld').map(e=>e.id),['shidoku','discovery','section','cities','airships','weight','wall','sprawl','offing','maze','seatrain','observe']);
  assert.deepEqual(experiencesFor('night','otherworld').map(e=>e.id),['shidoku','towers','wandering','platform','maze','seatrain']);
  // An unknown pack reads as the first one.
  assert.deepEqual(experiencesFor('day','nowhere'),experiencesFor('day','nature'));
  assert.equal(environmentFor(get('shoreline'),'day'),'night');
  assert.equal(environmentFor(get('map'),'night'),'day');
  assert.equal(environmentFor(get('shidoku'),'night'),'night');
  assert.equal(switchDestination(get('shidoku'),'night'),'shidoku');
  // 庭 is the same view by day and by night, like reading.
  assert.equal(environmentFor(get('garden'),'night'),'night');assert.equal(switchDestination(get('garden'),'night'),'garden');
  // The other time of day opens in the same pack: its default, or the screen last seen there.
  assert.equal(switchDestination(get('map'),'night'),'town');
  assert.equal(switchDestination(get('strata'),'night'),'rain');
  assert.equal(switchDestination(get('wall'),'night'),'towers');
  assert.equal(environmentFor(get('rain'),'day'),'day');assert.equal(switchDestination(get('rain'),'day'),'rain');
  assert.equal(switchDestination(get('ripple'),'day'),'strata');
  assert.equal(switchDestination(get('town'),'day'),'map');
  assert.equal(switchDestination(get('strata'),'night',{nature:{night:'ripple'}}),'ripple');
  // A remembered screen of another pack or of the other time of day is not used.
  assert.equal(switchDestination(get('strata'),'night',{nature:{night:'town'}}),'rain');
  assert.equal(switchDestination(get('strata'),'night',{nature:{night:'branches'}}),'rain');
  // A tool that is open by day only leaves for the pack the reader is in.
  assert.equal(switchDestination(get('observe'),'night',{},'city'),'town');
  assert.equal(switchDestination(get('observe'),'night'),'rain');
  assert.equal(appearanceFor('night','auto'),'dark');
  assert.equal(appearanceFor('day','auto'),'light');
  assert.equal(appearanceFor('day','dark'),'dark');
  assert.equal(appearanceFor('night','light'),'light');
});
test('packs partition the screens, each with a face by day and by night',async()=>{
  const {PACKS,TOOL_PACK,DEFAULT_PACK,DEFAULT_EXPERIENCE,normalizePack,ownedPacks,packFor,packScreens,packCounts,packDestination,packSwitchCollapsed}=await import('../apps/reader/src/app/experiences.js');
  assert.deepEqual(PACKS.map(p=>[p.id,p.label,p.question,p.included]),[['nature','自然','何が育ったか',true],['city','都市','どこへ行けるか',true],['otherworld','異界','見えていないものは何か',false],['traces','痕跡','何をくり返し書いてきたか',false],['matter','物質','この記録は、どんな物質としてふるまうか',false]]);
  assert.equal(DEFAULT_PACK,'nature');assert.equal(DEFAULT_EXPERIENCE,'shidoku');
  assert.deepEqual(packScreens('nature').map(e=>e.id),['strata','rain','branches','ripple','dive','shoreline','sky','galaxy','fog']);
  assert.deepEqual(packScreens('city').map(e=>e.id),['rail','map','zukan','shoka','trail','islands','seams','garden','town','corner']);
  assert.deepEqual(packScreens('otherworld').map(e=>e.id),['section','cities','airships','weight','wall','sprawl','offing','towers','wandering','platform','maze','seatrain']);
  assert.deepEqual(packScreens(TOOL_PACK).map(e=>e.id),['shidoku','discovery','observe']);
  assert.equal(PACKS.reduce((n,p)=>n+packScreens(p.id).length,0)+packScreens(TOOL_PACK).length,EXPERIENCES.length);
  assert.deepEqual(packCounts('nature'),{day:3,night:7});assert.deepEqual(packCounts('traces'),{day:3,night:3});assert.deepEqual(packScreens('traces').map(e=>e.id),['traces','zenji','kakkoku']);assert.deepEqual(packCounts('matter'),{day:2,night:2});assert.deepEqual(packScreens('matter').map(e=>e.id),['foam','phase']);assert.deepEqual(packCounts('city'),{day:8,night:3});assert.deepEqual(packCounts('otherworld'),{day:9,night:5});
  for(const p of PACKS){
    for(const mode of ['day','night']){
      const entry=get(p.defaults[mode]);
      assert.equal(entry.pack,p.id);assert.ok(entry.environment==='shared'||entry.environment===mode,p.id+' '+mode);
      assert.equal(packDestination(p.id,mode),entry.id);
    }
    for(const id of p.covers)assert.equal(get(id).pack,p.id);
  }
  assert.equal(normalizePack('city'),'city');assert.equal(normalizePack('tool'),'nature');assert.equal(normalizePack(undefined),'nature');
  // What is not included is there only once it was added; unknown names are dropped.
  assert.deepEqual(ownedPacks(),['nature','city']);assert.deepEqual(ownedPacks('otherworld'),['nature','city']);
  assert.deepEqual(ownedPacks(['otherworld','nowhere','nature']),['nature','city','otherworld']);
  assert.equal(packFor(get('wall'),'nature'),'otherworld');assert.equal(packFor(get('shidoku'),'city'),'city');assert.equal(packFor(get('shidoku')),'nature');
  assert.equal(packDestination('city','night',{city:{night:'corner'}}),'corner');
  assert.equal(packDestination('city','night',{city:{night:'garden'}}),'garden');
  assert.equal(packDestination('city','night',{city:{night:'map'}}),'town');
  assert.equal(packDestination('otherworld','day',{otherworld:{day:'strata'}}),'section');
  // The switch lists five packs on a wide header and three on a narrow one; past that it folds.
  assert.equal(packSwitchCollapsed(5,false),false);assert.equal(packSwitchCollapsed(6,false),true);
  assert.equal(packSwitchCollapsed(3,true),false);assert.equal(packSwitchCollapsed(4,true),true);
});
