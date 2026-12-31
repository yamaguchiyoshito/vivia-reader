// What every pack declaration is written with: the plans that say which records a screen reads,
// and the shape of a screen and of a pack. Safe to import from Node: browser work starts at mount.
export class ExperienceModuleError extends Error {
  constructor(cause){super('モジュールを読み込めませんでした: '+String(cause?.message??cause),{cause});this.name='ExperienceModuleError'}
}
async function loadModule(load){
  try{return await load()}catch(error){throw new ExperienceModuleError(error)}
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
  const [records,book,catalog]=await Promise.all([loadModule(()=>import('../data/record-book.js')),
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
  ()=>import('../data/relations.js'),(m,books,links,catalog,landscape)=>m.relationModel(books,links,catalog,landscape.pages));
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
  const [model,...data]=await Promise.all([loadModule(()=>import('../experiences/strata/model.js')),...strataSources.map(name=>
    // The facts only add texture: without them the layers are still drawn.
    name==='strata'?ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null}):ctx.snapshot(name,signal))]);
  const [books,rail,index,catalog]=data;
  return {records:model.strataRecords(books,rail,index),reviewed:new Set(catalog.map(page=>page.id))};
});
// 図鑑's model also reads stored excerpts for 銀河; it is imported from one place.
const zukanModel=()=>import('../experiences/zukan/model.js');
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
  const [model,words,data,books,catalog]=await Promise.all([loadModule(()=>import('../experiences/galaxy/model.js')),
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
  const [model,named,books]=await Promise.all([loadModule(()=>import('../experiences/towers/model.js')),
    ctx.snapshot('named-words',signal),ctx.snapshot('shelf',signal)]);
  return model.cityModel(named,books);
});
// 梢 (#branches): the words that pages link to and nobody has written yet, at the tips of bare
// branches. The trees are a stored picture; the words are counted here from the links.
const branchSources=['railway','branch-shapes'];
const branches=plan(branchSources,async(ctx,signal)=>{
  const [model,railway,shapes]=await Promise.all([loadModule(()=>import('../experiences/branches/model.js')),
    ctx.snapshot('railway',signal),ctx.snapshot('branch-shapes',signal)]);
  return {words:model.unwrittenWords(railway),shapes};
});
// 重 (#weight): a town where weight comes from being pointed at. A page other pages link to stands
// on the ground, a page that only links out floats on a rope, a page with neither leaves downwind.
// Pictures only choose a house's ground-floor opening: without them the town is still built.
const weightSources=['railway','shelf','figures'];
const weight=plan(weightSources,async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [model,rail,books,figures]=await Promise.all([loadModule(()=>import('../experiences/weight/model.js')),
    ctx.snapshot('railway',signal),ctx.snapshot('shelf',signal),optional('figures')]);
  return model.weightModel(rail,books,figures);
});
// 増 (#sprawl): the words this library keeps using without naming them, as a city that grows by
// itself. The words are a stored index built by scripts/build-unnamed-words.py; titles and times
// come from the shelf.
const sprawlSources=['unnamed-words','shelf'];
const sprawl=plan(sprawlSources,async(ctx,signal)=>{
  const [model,unnamed,books]=await Promise.all([loadModule(()=>import('../experiences/sprawl/model.js')),
    ctx.snapshot('unnamed-words',signal),ctx.snapshot('shelf',signal)]);
  return model.cityModel(unnamed,books);
});
// 断面 (#section): the ground cut open. A shaft is a map topic, a box is a page beside the shaft of
// its word. Links and update times only add the empty places and the patches: without them the
// shafts and the boxes are still drawn.
const sectionSources=['landscape','shelf','railway','strata'];
const section=plan(sectionSources,async(ctx,signal)=>{
  const optional=name=>ctx.snapshot(name,signal).catch(error=>{if(signal?.aborted)throw error;return null});
  const [model,landscape,books,rail,index]=await Promise.all([loadModule(()=>import('../experiences/section/model.js')),
    ctx.snapshot('landscape',signal),ctx.snapshot('shelf',signal),optional('railway'),optional('strata')]);
  return model.sectionModel(landscape,books,rail,index?.facts??null);
});
// 船 (#airships): the pages mended on a later day, as ships in a sky that carries them. The planks
// are a stored index built by scripts/build-ship-plates.mjs; titles come from the shelf and the
// number of pages that point at a ship from the links. The clock is read here, once.
const airshipSources=['ship-plates','shelf','railway'];
const airships=plan(airshipSources,async(ctx,signal)=>{
  const [model,plates,books,rail]=await Promise.all([loadModule(()=>import('../experiences/airships/model.js')),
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
  const m=await loadModule(()=>import('../../../../packages/knowledge/seeds/model.js'));
  if(signal.aborted)return;
  return m.loadSeedLibrary(()=>ctx.snapshot(seedSources[0],signal),()=>ctx.snapshot(seedSources[1],signal),signal);
});
// The observe module owns the independently refreshed analytics reads.
const observation=plan(['analytics/latest.json','analytics/history.json'],()=>undefined);
// What a screen can draw from the records as they are now, said before its pack is added. A
// screen that names an `amount` answers null (it can be drawn), or {state,text}: 'none' when
// there is nothing for it to draw, 'thin' when the picture is mostly empty. The sentence is the
// screen's own. Most screens name none: the shelf then says nothing about them.
const amountOf=(importModel,data,build=(m,x)=>x)=>async(ctx,signal)=>{
  const [m,records]=await Promise.all([loadModule(importModel),data.load(ctx,signal)]);
  return m.amount(build(m,records));
};
const towersAmount=amountOf(()=>import('../experiences/towers/model.js'),towers);
const tracesAmount=amountOf(()=>import('../experiences/traces/model.js'),traces,(m,{writes,shelf,catalog})=>m.writingModel(writes,shelf,catalog??[]));
const kakkokuAmount=amountOf(()=>import('../experiences/kakkoku/model.js'),kakkoku,(m,records)=>m.kakkokuModel(records));
const mountScene=(m,panel,data,{signal,lifecycle})=>m.mount(panel,data,signal,lifecycle);
const normalError='記事を読み込めませんでした。';
function experience(id,label,environment,pack,load,data,mount,options={}){
  return freeze({id,label,environment,pack,title:label,load,data,mount,retry:'remount',errorMessage:normalError,errorDetails:false,...options});
}
// A pack is one question asked of the same pages, with a face by day and one by night. A screen
// belongs to one pack; `included` packs are in the switch from the start, the others are added
// from the shelf. `covers` are the screens whose pictures stand for a pack that is already there.
export const TOOL_PACK='tool';
// A pack may name a `look`: the colours of what surrounds its pictures (ground, tabs, the head of a
// view, legends), worn on its own screens by day and by night. `scheme` says whether that ground is
// dark or light. A pack that names none wears the Reader's own colours. The pictures are not told.
const LOOK_COLORS=freeze(['bg','paper','raised','ink','muted','rule','sage','active','action','on-active','control','focus','candidate','error']);
const look=(scheme,colors)=>freeze({scheme,colors:freeze(colors)});
const pack=(id,label,question,included,day,night,covers,screens,look=null)=>freeze({id,label,question,included,defaults:freeze({day,night}),covers:freeze(covers),screens:freeze(screens),look});
export {LOOK_COLORS,look,towersAmount,tracesAmount,kakkokuAmount,freeze,plan,single,composed,catalog,shelf,landscape,traces,zenji,foamSources,foam,mazeSources,maze,seatrainSources,seatrain,phaseSources,phase,kakkoku,relations,world,railSources,railway,strataSources,strata,zukanModel,zukanSources,zukan,gardenSources,garden,galaxySources,galaxy,town,offing,towerSources,towers,branchSources,branches,weightSources,weight,sprawlSources,sprawl,sectionSources,section,airshipSources,airships,citySources,cities,seams,wall,seedSources,seeds,observation,mountScene,experience,loadModule,pack};
