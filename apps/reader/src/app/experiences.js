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
import {createResourceCache} from '../data/resources.js?v=r04c1';
const freeze=Object.freeze;
const plan=(sources,load)=>freeze({sources:freeze(sources),load});
const single=name=>plan([name],(ctx,signal)=>ctx.snapshot(name,signal));
function composed(id,names,importModel,compose){
  return plan(names,(ctx,signal)=>ctx.memo(id,sharedSignal=>Promise.all([loadModule(importModel),...names.map(name=>ctx.snapshot(name,sharedSignal))])
    .then(([module,...data])=>{sharedSignal.throwIfAborted();return compose(module,...data)}),signal));
}
const catalog=single('catalog'),shelf=single('shelf'),landscape=single('landscape');
const relations=composed('relations',['shelf','connections','catalog','landscape'],
  ()=>import('../data/relations.js?v=r04c1'),(m,books,links,catalog,landscape)=>m.relationModel(books,links,catalog,landscape.pages));
const world=composed('world',['shelf','landscape','connections','catalog'],
  ()=>import('../runtime/world/encounter.js'),(m,...data)=>m.makeWorld(...data));
const seedSources=['seeds','seeds-fallback'];
const seeds=plan(seedSources,async(ctx,signal)=>{
  const m=await loadModule(()=>import('../../../../packages/knowledge/seeds/model.js?v=vds0140'));
  if(signal.aborted)return;
  return m.loadSeedLibrary(()=>ctx.snapshot(seedSources[0],signal),()=>ctx.snapshot(seedSources[1],signal),signal);
});
// The observe module owns the independently refreshed analytics reads.
const observation=plan(['analytics/latest.json','analytics/history.json'],()=>undefined);
const mountScene=(m,panel,data,{signal})=>m.mount(panel,data,signal);
const normalError='記事を読み込めませんでした。';
function experience(id,label,load,data,mount,options={}){
  return freeze({id,label,title:label,load,data,mount,retry:'remount',errorMessage:normalError,errorDetails:false,...options});
}
export const EXPERIENCES=freeze([
  experience('shidoku','試読',()=>import('../experiences/reading/index.js?v=vds020'),catalog,(m,panel,pages,ctx)=>{
    const {signal,resumeId,savedPassage,readPage,routeExcerpt,sourceURL}=ctx;
    const resume=resumeId?{id:resumeId,passage:savedPassage(resumeId)}:null;
    return m.mountReader(panel,pages,{signal,readPage,routeExcerpt,url:sourceURL,resume});
  }),
  experience('rail','路線',()=>import('../experiences/rail/index.js?v=vds020-r04c1'),catalog,(m,panel,pages,ctx)=>{
    const host=panel.ownerDocument.createElement('div');
    host.id='vivia-project-rail';
    const shadow=host.attachShadow({mode:'open'});
    panel.replaceChildren(host);
    return m.mountWhole(shadow,m.network(pages.filter(page=>page.station)),ctx.signal,
      {readPage:ctx.readPage,routeExcerpt:ctx.routeExcerpt,articlePreviewBody:ctx.articlePreviewBody});
  },{title:'最大路線図'}),
  experience('map','地図',()=>import('../experiences/map/index.js?v=vds020-r04c1'),landscape,
    (m,panel,data,{signal})=>m.mountMap(panel,data,signal)),
  experience('wandering','散策',()=>import('../experiences/wandering/index.js?v=vds0150-landscape5-r04c1'),world,mountScene,
    {retry:'replace',errorMessage:'散策を読み込めませんでした。',errorDetails:true}),
  experience('rain','雨景',()=>import('../experiences/rain/index.js?v=vds030-r04c1'),landscape,
    (m,panel,data,{signal})=>m.mountRain(panel,data.pages,signal)),
  experience('ripple','波紋',()=>import('../experiences/ripple/index.js?v=vds0140-r04c1'),seeds,
    (m,panel,data,{signal})=>m.mountRipple(panel,data,signal),{retry:'reload',errorDetails:true}),
  experience('shoreline','波際',()=>import('../experiences/shoreline/index.js?v=vds0200-memory1-r04c1'),world,mountScene),
  experience('shoka','書架',()=>import('../experiences/shelf/index.js?v=vds020-r04c1'),shelf,
    (m,panel,data,{signal})=>m.mountShelf(panel,data,signal)),
  experience('trail','道筋',()=>import('../experiences/trail/index.js?v=vds020-r04c1'),relations,mountScene),
  experience('islands','浮島',()=>import('../experiences/islands/index.js?v=vds020-r04c1'),relations,mountScene),
  experience('discovery','発見',()=>import('../experiences/discovery/index.js?v=vds020-r04c1'),relations,mountScene),
  experience('observe','観測',()=>import('../experiences/observe/index.js?v=vds020-r04d1'),observation,
    (m,panel,data,{signal})=>m.mount(panel,signal))
]);
const byId=new Map(EXPERIENCES.map(entry=>[entry.id,entry]));
export const DEFAULT_EXPERIENCE=EXPERIENCES[0].id;

export function resolveRoute(hash){
  const requested=hash.startsWith('#')?hash.slice(1):hash;
  const alias=requested==='bottle'?'shoreline':null;
  const resumeId=/^shidoku\/([a-f0-9]{24})$/.exec(requested)?.[1];
  return {entry:byId.get(alias??requested)??byId.get(DEFAULT_EXPERIENCE),resumeId,alias};
}

export function createModelMemo(){
  // There are only two composed plans. Count-bound their completed values;
  // this is not a bound on the retained heap of the mounted experiences.
  const models=createResourceCache({maxEntries:2,maxBytes:0});
  return (id,load,signal)=>models.get(id,async sharedSignal=>({value:await load(sharedSignal),bytes:0}),signal);
}
export async function mountExperience(entry,panel,signal,resumeId,context){
  if(signal.aborted)return;
  const [module,data]=await Promise.all([loadModule(()=>entry.load(context)),entry.data.load(context,signal)]);
  if(signal.aborted)return;
  return entry.mount(module,panel,data,{...context,signal,resumeId});
}
