// Canonical experience registry. Safe to import from Node: browser work starts at mount.
export class ExperienceModuleError extends Error {
  constructor(cause){super('モジュールを読み込めませんでした: '+String(cause?.message??cause),{cause});this.name='ExperienceModuleError'}
}
async function loadModule(load){
  try{return await load()}catch(error){throw new ExperienceModuleError(error)}
}
export function retryFor(entry,error){
  // Failed ESM evaluation/import is cached by the document. Network data errors
  // can be retried in place, but module errors require a fresh navigation.
  return entry.retry==='remount'&&error instanceof ExperienceModuleError?'replace':entry.retry;
}
const freeze=Object.freeze;
const plan=(sources,load)=>freeze({sources:freeze(sources),load});
const single=name=>plan([name],(ctx,signal)=>ctx.snapshot(name,signal));
function composed(id,names,importModel,compose){
  return plan(names,ctx=>ctx.memo(id,()=>Promise.all([loadModule(importModel),...names.map(name=>ctx.snapshot(name))])
    .then(([module,...data])=>compose(module,...data))));
}
const catalog=single('catalog'),shelf=single('shelf'),landscape=single('landscape');
// 覆字 (#traces): the words written most, once for every time they were written, in the order the
// pages were made. Everything it knows of the writing comes from the record book (記録帳, built by
// scripts/build-record-book.mjs): the order of the words, the titles and the days. The catalogue is
// the Reader's own list of pages that open in 試読, not a record of the writing.
const traces=plan(['record-book','catalog'],async(ctx,signal)=>{
  const [records,book,catalog]=await Promise.all([loadModule(()=>import('../data/record-book.js?v=book1')),
    ctx.snapshot('record-book',signal),ctx.snapshot('catalog',signal)]);
  return {...records.writingParts(book),catalog};
});

// 全字 (#zenji): every character written, one pixel each, in the order the pages were made. It
// reads the record book whole: when a page was made, how much it holds, and which of its lines
// came on a later day.
const zenji=plan(['record-book','catalog'],async(ctx,signal)=>{
  const [book,catalog]=await Promise.all([ctx.snapshot('record-book',signal),ctx.snapshot('catalog',signal)]);
  return {book,catalog};
});

// 泡沫 (#foam): every page a bubble, every link a film two bubbles share. The railway gives the
// links, the record book when a page was made and how long it is; the catalogue only decides
// whether a page opens in 試読 or at its source.
const foamSources=['railway','record-book','catalog'];
const foam=plan(foamSources,async(ctx,signal)=>{
  const [railway,book,catalog]=await Promise.all(foamSources.map(name=>ctx.snapshot(name,signal)));
  return {railway,book,catalog};
});

// 歩成 (#maze): a maze dug by walking. Rooms are the pages that hold a word of the two word
// indexes; titles come from the shelf and lengths from the record book. The catalogue only
// decides whether a room's page opens in 試読 or at its source.
const mazeSources=['unnamed-words','named-words','shelf','record-book','catalog'];
const maze=plan(mazeSources,async(ctx,signal)=>{
  const [unnamed,named,books,book,catalog]=await Promise.all(mazeSources.map(name=>ctx.snapshot(name,signal)));
  return {unnamed,named,books,book,catalog};
});

// 海線 (#seatrain): the links come from the rail index, the times and whether a page has words
// from the shelf. The catalogue only decides whether a page opens in 試読 or at its source.
const seatrainSources=['railway','shelf','catalog'];
const seatrain=plan(seatrainSources,async(ctx,signal)=>{
  const [railway,books,catalog]=await Promise.all(seatrainSources.map(name=>ctx.snapshot(name,signal)));
  return {railway,books,catalog};
});

// 相転 (#phase): the links come from the rail index and the day a page was made from the shelf.
// Nothing else is read: a page is the same flake on every day, and only what light can reach changes.
const phaseSources=['railway','shelf'];
const phase=plan(phaseSources,async(ctx,signal)=>{
  const [railway,shelf]=await Promise.all(phaseSources.map(name=>ctx.snapshot(name,signal)));
  return {railway,shelf};
});

// 各刻 (#kakkoku): every page has a time of its own. The record book says when a page was made and
// on which later days it was written again, the rail index which later page linked to it, and the
// history of views when it was opened. Without the history the first two still give intervals.
const kakkoku=plan(['record-book','railway','analytics/history.json'],async(ctx,signal)=>{
  const history=fetch('./analytics/history.json',{cache:'no-store',signal}).then(r=>r.ok?r.json():null)
    .catch(error=>{if(signal?.aborted)throw error;return null});
  const [book,railway,rows]=await Promise.all([ctx.snapshot('record-book',signal),ctx.snapshot('railway',signal),history]);
  return {book,railway,history:Array.isArray(rows)?rows:null};
});

const relations=composed('relations',['shelf','connections','catalog','landscape'],
  ()=>import('../data/relations.js?v=r04d2b2'),(m,books,links,catalog,landscape)=>m.relationModel(books,links,catalog,landscape.pages));
const world=composed('world',['shelf','landscape','connections','catalog'],
  ()=>import('../runtime/world/encounter.js'),(m,...data)=>m.makeWorld(...data));
// The rail draws every network of the public project; excerpts come from the shelf and only
// trial-reading articles have a published body.
const railSources=['railway','shelf','catalog'];
const railway=plan(railSources,(ctx,signal)=>Promise.all(railSources.map(name=>ctx.snapshot(name,signal))));
// 堆層 lays every shelf page down by creation time; links come from the rail index and the
// two texture facts from the strata index. Reviewed articles open in 試読.
const strataSources=['shelf','railway','strata','catalog'];
const strata=plan(strataSources,async(ctx,signal)=>{
  const [model,...data]=await Promise.all([loadModule(()=>import('../experiences/strata/model.js?v=strata3')),...strataSources.map(name=>
    // The facts only add texture: without them the layers are still drawn.
    name==='strata'?ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null}):ctx.snapshot(name,signal))]);
  const [books,rail,index,catalog]=data;
  return {records:model.strataRecords(books,rail,index),reviewed:new Set(catalog.map(page=>page.id))};
});
// 図鑑's model also reads stored excerpts for 銀河; it is imported from one place.
const zukanModel=()=>import('../experiences/zukan/model.js?v=zukan1');
// 図鑑 shows every shelf page as a card. Links, update times and images only add to the cards:
// without them the titles and excerpts are still shown.
const zukanSources=['shelf','catalog','railway','strata','figures'];
const zukan=plan(zukanSources,async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [model,books,catalog,rail,facts,figures]=await Promise.all([loadModule(zukanModel),
    ctx.snapshot('shelf',signal),ctx.snapshot('catalog',signal),optional('railway'),optional('strata'),optional('figures')]);
  return {records:model.zukanRecords(books,rail,facts,figures),reviewed:new Set(catalog.map(page=>page.id))};
});
// 庭 sets one stone for each map topic. The creation and update times only add where the hand
// came back: without either of them the stones are still drawn, on still sand.
const gardenSources=['landscape','strata','shelf'];
const garden=plan(gardenSources,async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [landscape,index,books]=await Promise.all([ctx.snapshot('landscape',signal),optional('strata'),optional('shelf')]);
  return {landscape,facts:index?.facts??null,created:books?Object.fromEntries(books.map(book=>[book.id,book.created])):null};
});
// 銀河 draws every page and link with the day they appeared. Excerpts only add to a chosen star:
// without the shelf the field is still drawn.
const galaxySources=['galaxy','shelf','catalog'];
const galaxy=plan(galaxySources,async(ctx,signal)=>{
  const [model,words,data,books,catalog]=await Promise.all([loadModule(()=>import('../experiences/galaxy/model.js?v=galaxy12')),
    loadModule(zukanModel),ctx.snapshot('galaxy',signal),
    ctx.snapshot('shelf',signal).catch(error=>{if(signal?.aborted)throw error;return null}),ctx.snapshot('catalog',signal)]);
  return model.galaxyModel(data,books,new Set(catalog.map(page=>page.id)),words.tidyExcerpt);
});
// 灯 (#town) lights the pages that somebody opened in the last three days. The view counters only
// add the lights: without them the town is still drawn, dark.
const town=plan(['landscape','analytics/history.json'],async(ctx,signal)=>{
  const history=fetch('./analytics/history.json',{cache:'no-store',signal}).then(r=>r.ok?r.json():null)
    .catch(error=>{if(signal?.aborted)throw error;return null});
  const [landscape,rows]=await Promise.all([ctx.snapshot('landscape',signal),history]);
  return {landscape,history:Array.isArray(rows)?rows:null};
});
// 沖 (#offing) sets the town at the distance that the newest creation time in the shelf gives.
// Links and topics only decide where the rooms stand: without them the town is still built.
const offing=plan(['shelf','railway','landscape'],async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [books,rail,landscape]=await Promise.all([ctx.snapshot('shelf',signal),optional('railway'),optional('landscape')]);
  return {books,rail,landscape};
});
// 名 (#towers): the words this library named, as towers. The words are a stored index built by
// scripts/build-named-words.mjs; titles and times come from the shelf.
const towerSources=['named-words','shelf'];
const towers=plan(towerSources,async(ctx,signal)=>{
  const [model,named,books]=await Promise.all([loadModule(()=>import('../experiences/towers/model.js?v=towers3')),
    ctx.snapshot('named-words',signal),ctx.snapshot('shelf',signal)]);
  return model.cityModel(named,books);
});
// 梢 (#branches): the words that pages link to and nobody has written yet, at the tips of bare
// branches. The trees are a stored picture; the words are counted here from the links.
const branchSources=['railway','branch-shapes'];
const branches=plan(branchSources,async(ctx,signal)=>{
  const [model,railway,shapes]=await Promise.all([loadModule(()=>import('../experiences/branches/model.js?v=branches1')),
    ctx.snapshot('railway',signal),ctx.snapshot('branch-shapes',signal)]);
  return {words:model.unwrittenWords(railway),shapes};
});
// 重 (#weight): a town where weight comes from being pointed at. A page other pages link to stands
// on the ground, a page that only links out floats on a rope, a page with neither leaves downwind.
// Pictures only choose a house's ground-floor opening: without them the town is still built.
const weightSources=['railway','shelf','figures'];
const weight=plan(weightSources,async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [model,rail,books,figures]=await Promise.all([loadModule(()=>import('../experiences/weight/model.js?v=weight2')),
    ctx.snapshot('railway',signal),ctx.snapshot('shelf',signal),optional('figures')]);
  return model.weightModel(rail,books,figures);
});
// 増 (#sprawl): the words this library keeps using without naming them, as a city that grows by
// itself. The words are a stored index built by scripts/build-unnamed-words.py; titles and times
// come from the shelf.
const sprawlSources=['unnamed-words','shelf'];
const sprawl=plan(sprawlSources,async(ctx,signal)=>{
  const [model,unnamed,books]=await Promise.all([loadModule(()=>import('../experiences/sprawl/model.js?v=sprawl1')),
    ctx.snapshot('unnamed-words',signal),ctx.snapshot('shelf',signal)]);
  return model.cityModel(unnamed,books);
});
// 断面 (#section): the ground cut open. A shaft is a map topic, a box is a page beside the shaft of
// its word. Links and update times only add the empty places and the patches: without them the
// shafts and the boxes are still drawn.
const sectionSources=['landscape','shelf','railway','strata'];
const section=plan(sectionSources,async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [model,landscape,books,rail,index]=await Promise.all([loadModule(()=>import('../experiences/section/model.js?v=section1')),
    ctx.snapshot('landscape',signal),ctx.snapshot('shelf',signal),optional('railway'),optional('strata')]);
  return model.sectionModel(landscape,books,rail,index?.facts??null);
});
// 船 (#airships): the pages mended on a later day, as ships in a sky that carries them. The planks
// are a stored index built by scripts/build-ship-plates.mjs; titles come from the shelf and the
// number of pages that point at a ship from the links. The clock is read here, once.
const airshipSources=['ship-plates','shelf','railway'];
const airships=plan(airshipSources,async(ctx,signal)=>{
  const [model,plates,books,rail]=await Promise.all([loadModule(()=>import('../experiences/airships/model.js?v=airships2')),
    ctx.snapshot('ship-plates',signal),ctx.snapshot('shelf',signal),ctx.snapshot('railway',signal).catch(error=>{if(signal?.aborted)throw error;return null})]);
  return model.fleetModel(plates,books,rail,Date.now()/1000);
});
// 街 (#cities): each cluster of linked pages is one city, shaped by its links. The excerpts only
// add the one sentence a city says: without the shelf the cities are still drawn.
const citySources=['railway','shelf'];
const cities=plan(citySources,async(ctx,signal)=>{
  const [railway,shelf]=await Promise.all([ctx.snapshot('railway',signal),
    ctx.snapshot('shelf',signal).catch(error=>{if(signal?.aborted)throw error;return null})]);
  return {railway,shelf};
});
// 継目: only the shelf is required. A missing link index must not imply an absent link.
const seams=plan(['shelf','connections','figures'],async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [shelf,connections,figures]=await Promise.all([ctx.snapshot('shelf',signal),optional('connections'),optional('figures')]);
  return {shelf,connections,figures};
});
// 壁 (#wall): every page as a slab whose area is its length. The lengths are a stored list; the
// last edit and the pictures are the ones 堆層 and 図鑑 already read.
const wall=plan(['shelf','volumes','strata','figures','catalog'],async(ctx,signal)=>{
  const [shelf,volumes,strata,figures,catalog]=await Promise.all(['shelf','volumes','strata','figures','catalog'].map(name=>ctx.snapshot(name,signal)));
  return {shelf,volumes,strata,figures,catalog};
});
const seedSources=['seeds','seeds-fallback'];
const seeds=plan(seedSources,async(ctx,signal)=>{
  const m=await loadModule(()=>import('../../../../packages/knowledge/seeds/model.js?v=vds0140'));
  if(signal.aborted)return;
  return m.loadSeedLibrary(()=>ctx.snapshot(seedSources[0],signal),()=>ctx.snapshot(seedSources[1],signal),signal);
});
// The observe module owns the independently refreshed analytics reads.
const observation=plan(['analytics/latest.json','analytics/history.json'],()=>undefined);
const mountScene=(m,panel,data,{signal,lifecycle})=>m.mount(panel,data,signal,lifecycle);
const normalError='記事を読み込めませんでした。';
function experience(id,label,environment,pack,load,data,mount,options={}){
  return freeze({id,label,environment,pack,title:label,load,data,mount,retry:'remount',errorMessage:normalError,errorDetails:false,...options});
}
export const EXPERIENCES=freeze([
  // 自然: what grew.
  // 試読 and 発見 are in every pack and stand first in the row; 観測 stands last.
  experience('shidoku','試読','shared','tool',()=>import('../experiences/reading/index.js?v=vds020-r04d2b1-diurnal2-nocue1-full1-side1-face1'),catalog,(m,panel,pages,ctx)=>{
    const {signal,lifecycle,resumeId,savedPassage,readPage,routeExcerpt,sourceURL}=ctx;
    const resume=resumeId?{id:resumeId,passage:savedPassage(resumeId)}:null;
    return m.mountReader(panel,pages,{signal,lifecycle,readPage,routeExcerpt,url:sourceURL,resume});
  }),
  experience('discovery','発見','day','tool',()=>import('../experiences/discovery/index.js?v=discovery4-full1'),relations,mountScene),
  experience('strata','堆層','day','nature',()=>import('../experiences/strata/index.js?v=strata9'),strata,
    (m,panel,{records,reviewed},{signal,lifecycle})=>m.mountStrata(panel,records,{signal,lifecycle,reviewed})),
  // 雨景 is the same rain by day and by night, like 庭: it stays when the environment changes.
  experience('rain','雨景','shared','nature',()=>import('../experiences/rain/index.js?v=vds030-r04e2a-diurnal2'),landscape,
    (m,panel,data,{signal,lifecycle})=>m.mountRain(panel,data.pages,signal,lifecycle)),
  experience('branches','冬梢','day','nature',()=>import('../experiences/branches/index.js?v=branches1-full1-name1'),branches,
    (m,panel,data,{signal})=>m.mountBranches(panel,data,{signal})),
  experience('ripple','波紋','night','nature',()=>import('../experiences/ripple/index.js?v=vds0140-r04e2a-diurnal2-cutup1-reach1'),seeds,
    (m,panel,data,{signal,lifecycle})=>m.mountRipple(panel,data,signal,lifecycle),{retry:'reload',errorDetails:true}),
  // 水底 falls into one article: its sentences gather in the water, are read, and rise into the light.
  experience('dive','水底','night','nature',()=>import('../experiences/dive/index.js?v=dive1-full1'),seeds,
    (m,panel,data,{signal,lifecycle})=>m.mountDive(panel,data,signal,lifecycle),{retry:'reload',errorDetails:true}),
  experience('shoreline','波際','night','nature',()=>import('../experiences/shoreline/index.js?v=vds0200-memory1-r05a2-diurnal1-wrack1'),world,mountScene),
  experience('sky','星空','night','nature',()=>import('../experiences/sky/index.js?v=sky14'),catalog,
    (m,panel,pages,ctx)=>m.mountSky(panel,pages,ctx)),
  experience('galaxy','銀河','night','nature',()=>import('../experiences/galaxy/index.js?v=galaxy14'),galaxy,
    (m,panel,model,ctx)=>m.mountGalaxy(panel,model,ctx)),
  experience('fog','霧中','night','nature',()=>import('../experiences/fog/index.js?v=situated3-full1-name1'),catalog,
    (m,panel,pages,ctx)=>m.mountFog(panel,pages,ctx)),
  // 都市: where one can go.
  experience('rail','路線','day','city',()=>import('../experiences/rail/index.js?v=vds020-r04e2a-diurnal1-networks1-history2-head1-full1'),railway,(m,panel,[index,books,catalog],ctx)=>{
    const stations=m.network(index,new Map(books.map(book=>[book.id,book.excerpt])),new Set(catalog.map(page=>page.id)));
    const host=panel.ownerDocument.createElement('div');
    host.id='vivia-project-rail';
    const shadow=host.attachShadow({mode:'open'});
    panel.replaceChildren(host);
    return m.mountWhole(shadow,stations,ctx.signal,
      {readPage:ctx.readPage,routeExcerpt:ctx.routeExcerpt,articlePreviewBody:ctx.articlePreviewBody,lifecycle:ctx.lifecycle,
        history:signal=>ctx.snapshot('railway-history',signal)});
  }),
  experience('map','地図','day','city',()=>import('../experiences/map/index.js?v=vds020-r04e2a-diurnal1-history1-head1-full1'),landscape,
    (m,panel,data,{signal,lifecycle})=>m.mountMap(panel,data,signal,lifecycle)),
  experience('zukan','図鑑','day','city',()=>import('../experiences/zukan/index.js?v=zukan3-full1'),zukan,
    (m,panel,{records,reviewed},{signal,lifecycle})=>m.mountZukan(panel,records,{signal,lifecycle,reviewed})),
  experience('shoka','書架','day','city',()=>import('../experiences/shelf/index.js?v=vds020-r04d2b2-diurnal1-head1-full1'),shelf,
    (m,panel,data,{signal,lifecycle})=>m.mountShelf(panel,data,signal,lifecycle)),
  experience('trail','道筋','day','city',()=>import('../experiences/trail/index.js?v=vds020-r04d2b2-head1-sheet1-full1'),relations,mountScene),
  experience('islands','浮島','day','city',()=>import('../experiences/islands/index.js?v=vds020-r04d2b2-diurnal1-head1-sheet1-full1'),relations,mountScene),
  experience('seams','継目','day','city',()=>import('../experiences/seams/index.js?v=seams3'),seams,
    (m,panel,data,ctx)=>m.mountSeams(panel,data,ctx)),
  experience('garden','石庭','shared','city',()=>import('../experiences/garden/index.js?v=garden5-name1'),garden,
    (m,panel,data,{signal,lifecycle})=>m.mountGarden(panel,data,{signal,lifecycle})),
  experience('town','灯火','night','city',()=>import('../experiences/town/index.js?v=town2-full1-name1'),town,
    (m,panel,data,{signal,lifecycle})=>m.mountTown(panel,data,{signal,lifecycle})),
  // 角 (#corner): alleys walked by hand; at the end a lit wall where a sentence written to someone
  // may be waiting. The alley is rendered ahead; only the sentence comes from the shelf.
  experience('corner','辻灯','night','city',()=>import('../experiences/corner/index.js?v=corner1-full1-name1'),shelf,
    (m,panel,books,{signal,lifecycle})=>m.mountCorner(panel,books,{signal,lifecycle}),{retry:'reload',errorDetails:true}),
  // 異界: what is not seen. Not shown until the pack is added.
  experience('section','断面','day','otherworld',()=>import('../experiences/section/index.js?v=section1-full1'),section,
    (m,panel,model,{signal,lifecycle})=>m.mountSection(panel,model,{signal,lifecycle})),
  experience('cities','群街','day','otherworld',()=>import('../experiences/cities/index.js?v=cities2-full1-name1'),cities,
    (m,panel,data,{signal,lifecycle})=>m.mountCities(panel,data,{signal,lifecycle})),
  experience('airships','空船','day','otherworld',()=>import('../experiences/airships/index.js?v=airships2-full1-name1'),airships,
    (m,panel,data,{signal,lifecycle})=>m.mountAirships(panel,data,{signal,lifecycle})),
  experience('weight','重力','day','otherworld',()=>import('../experiences/weight/index.js?v=weight2-full1-name1'),weight,
    (m,panel,model,{signal,lifecycle})=>m.mountWeight(panel,model,{signal,lifecycle})),
  experience('wall','巨壁','day','otherworld',()=>import('../experiences/wall/index.js?v=wall1-full1-name1'),wall,
    (m,panel,data,{signal,lifecycle})=>m.mountWall(panel,data,{signal,lifecycle})),
  experience('sprawl','増殖','day','otherworld',()=>import('../experiences/sprawl/index.js?v=sprawl1-full1-name1'),sprawl,
    (m,panel,data,{signal,lifecycle})=>m.mountSprawl(panel,data,{signal,lifecycle})),
  experience('offing','雲居','day','otherworld',()=>import('../experiences/offing/index.js?v=offing11-full1-name1'),offing,
    (m,panel,data,{signal,lifecycle})=>m.mountOffing(panel,data,{signal,lifecycle})),
  experience('towers','言塔','night','otherworld',()=>import('../experiences/towers/index.js?v=towers3-full1-name1'),towers,
    (m,panel,data,{signal,lifecycle})=>m.mountTowers(panel,data,{signal,lifecycle})),
  experience('wandering','散策','night','otherworld',()=>import('../experiences/wandering/index.js?v=vds0150-landscape5-r04e2b-diurnal1'),world,mountScene,
    {retry:'replace',errorMessage:'散策を読み込めませんでした。',errorDetails:true}),
  // ホーム (#platform): each train is one sitting; it leaves at the clock time the sitting began.
  experience('platform','列車','night','otherworld',()=>import('../experiences/platform/index.js?v=platform2-full1-name1'),shelf,
    (m,panel,books,{signal,lifecycle})=>m.mountPlatform(panel,books,signal,lifecycle),{retry:'reload',errorDetails:true}),
  // 歩成 (#maze): nothing is there before it is walked. A door is a word; the doors not taken are never built behind.
  experience('maze','歩成','shared','otherworld',()=>import('../experiences/maze/index.js?v=maze3'),maze,
    (m,panel,data,{signal,lifecycle})=>m.mountMaze(panel,data,{signal,lifecycle})),
  // 海線 (#seatrain): a train over a shallow sea that does not come back. Stations are pages, the track is the first link.
  experience('seatrain','海線','shared','otherworld',()=>import('../experiences/seatrain/index.js?v=seatrain2'),seatrain,
    (m,panel,data,{signal,lifecycle})=>m.mountSeatrain(panel,data,{signal,lifecycle})),
  // 痕跡: what was written again and again. Not shown until the pack is added.
  experience('traces','覆字','shared','traces',()=>import('../experiences/traces/index.js?v=traces11'),traces,
    (m,panel,data,{signal,lifecycle})=>m.mountTraces(panel,data,{signal,lifecycle})),
  experience('zenji','全字','shared','traces',()=>import('../experiences/zenji/index.js?v=zenji3'),zenji,
    (m,panel,data,{signal,lifecycle})=>m.mountZenji(panel,data,{signal,lifecycle})),
  // 各刻 (#kakkoku): each page a fragment that turns at the pace of its own interval.
  experience('kakkoku','各刻','shared','traces',()=>import('../experiences/kakkoku/index.js'),kakkoku,
    (m,panel,data,{signal,lifecycle})=>m.mountKakkoku(panel,data,{signal,lifecycle})),
  // 物質: how the record behaves as matter. Not shown until the pack is added.
  experience('foam','泡沫','shared','matter',()=>import('../experiences/foam/index.js'),foam,
    (m,panel,data,{signal,lifecycle})=>m.mountFoam(panel,data,{signal,lifecycle})),
  // 相転 (#phase): pages are flakes that never change; the day a page joins two islands, light crosses.
  experience('phase','相転','shared','matter',()=>import('../experiences/phase/index.js'),phase,
    (m,panel,data,{signal,lifecycle})=>m.mountPhase(panel,data,{signal,lifecycle})),
  // Tools belong to no pack: they stay at the end of the tab row in every pack.
  experience('observe','観測','day','tool',()=>import('../experiences/observe/index.js?v=vds020-r04d1-diurnal1'),observation,
    (m,panel,data,{signal})=>m.mount(panel,signal))
]);
const byId=new Map(EXPERIENCES.map(entry=>[entry.id,entry]));
export const DEFAULT_EXPERIENCE='shidoku';

// A pack is one question asked of the same pages, with a face by day and one by night. A screen
// belongs to one pack; `included` packs are in the switch from the start, the others are added
// from the shelf. `covers` are the screens whose pictures stand for a pack that is already there.
export const TOOL_PACK='tool';
const pack=(id,label,question,included,day,night,covers)=>freeze({id,label,question,included,defaults:freeze({day,night}),covers:freeze(covers)});
export const PACKS=freeze([
  pack('nature','自然','何が育ったか',true,'strata','rain',['strata','dive','galaxy','shoreline']),
  pack('city','都市','どこへ行けるか',true,'map','town',['rail','map','garden','town']),
  pack('otherworld','異界','見えていないものは何か',false,'section','towers',['section','airships','sprawl','towers']),
  pack('traces','痕跡','何をくり返し書いてきたか',false,'traces','traces',['traces']),
  pack('matter','物質','この記録は、どんな物質としてふるまうか',false,'foam','foam',['foam','phase'])
]);
const packById=new Map(PACKS.map(entry=>[entry.id,entry]));
export const DEFAULT_PACK=PACKS[0].id;
export function normalizePack(value){return packById.has(value)?value:DEFAULT_PACK}
export function ownedPacks(added){
  const extra=new Set(Array.isArray(added)?added:[]);
  return PACKS.filter(entry=>entry.included||extra.has(entry.id)).map(entry=>entry.id);
}
// A tool is shown inside whichever pack the reader is in.
export function packFor(entry,current){return entry.pack===TOOL_PACK?normalizePack(current):entry.pack}
export function packScreens(id){return EXPERIENCES.filter(entry=>entry.pack===id)}
export function packCounts(id){
  const screens=packScreens(id);
  return {day:screens.filter(e=>e.environment!=='night').length,night:screens.filter(e=>e.environment!=='day').length};
}
// The switch lists the packs side by side while they fit; past that it shows the current one
// alone and the shelf is where a pack is chosen.
export function packSwitchCollapsed(count,narrow){return count>(narrow?3:5)}

export function normalizeEnvironment(value){return value==='night'?'night':'day'}
export function normalizeAppearance(value){return value==='light'||value==='dark'?value:'auto'}
export function appearanceFor(environment,preference){return normalizeAppearance(preference)==='auto'?(environment==='night'?'dark':'light'):preference}
export function environmentFor(entry,preferred){
  return entry.environment==='shared'?normalizeEnvironment(preferred):entry.environment;
}
const opensIn=(entry,mode)=>entry.environment==='shared'||entry.environment===mode;
export function experiencesFor(environment,current){
  const mode=normalizeEnvironment(environment),place=normalizePack(current);
  return EXPERIENCES.filter(e=>opensIn(e,mode)&&(e.pack===TOOL_PACK||e.pack===place));
}
// Where a pack opens: the screen last seen there at this time of day, else its default.
export function packDestination(id,environment,last={}){
  const place=normalizePack(id),mode=normalizeEnvironment(environment);
  const remembered=byId.get(last[place]?.[mode]);
  return remembered&&remembered.pack===place&&opensIn(remembered,mode)?remembered.id:packById.get(place).defaults[mode];
}
// Day and night change inside the pack the reader is in.
export function switchDestination(entry,target,last={},current){
  const mode=normalizeEnvironment(target);
  if(opensIn(entry,mode))return entry.id;
  return packDestination(packFor(entry,current),mode,last);
}

export function resolveRoute(hash){
  const requested=hash.startsWith('#')?hash.slice(1):hash;
  const alias=requested==='bottle'?'shoreline':null;
  const resumeId=/^shidoku\/([a-f0-9]{24})$/.exec(requested)?.[1];
  return {entry:byId.get(alias??requested)??byId.get(DEFAULT_EXPERIENCE),resumeId,alias};
}

export function createModelMemo(){
  const models=new Map();
  return (id,load)=>{
    if(!models.has(id)){
      const pending=Promise.resolve().then(load).catch(error=>{models.delete(id);throw error});
      models.set(id,pending);
    }
    return models.get(id);
  };
}
export async function mountExperience(entry,panel,signal,resumeId,context){
  if(signal.aborted)return;
  const [module,data]=await Promise.all([loadModule(()=>entry.load(context)),entry.data.load(context,signal)]);
  if(signal.aborted)return;
  return entry.mount(module,panel,data,{...context,signal,resumeId});
}
