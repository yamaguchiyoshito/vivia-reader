// Regenerate the public Reader library (shelf, connections, landscape and the
// reviewed trial-reading article bodies) from the public Cosense project.
// Read-only and anonymous: no credentials and no writes to Cosense. Page bodies
// are fetched only for pages that changed and are stored only for the articles
// already listed in data/catalog.json; the catalog itself is never rewritten.
import {existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fetchJSON,listPages,listLinks,libraryLines} from './public-cosense.mjs';
import {buildShelf} from './build-shelf.mjs';
import {buildConnections} from './build-connections.mjs';
import {buildLandscape} from './build-landscape.mjs';
import {appendRailHistory,railSummary} from './build-rail-history.mjs';
import {buildGalaxy,validGalaxy} from './build-galaxy.mjs';
import {articleFacts,previewFacts,validStrata,STRATA_VERSION} from '../apps/reader/src/experiences/strata/model.js';
import {buildFigures,validFigures} from '../apps/reader/src/experiences/zukan/model.js';
import {buildVolumes,validVolumes} from '../apps/reader/src/experiences/wall/model.js';
import {validNamedWords} from '../apps/reader/src/experiences/towers/model.js';
import {namedPlan,namedAdvance,validNamedState,NAMED_FETCH_LIMIT} from './build-named-words.mjs';

export const STATE_VERSION=1,HISTORY_VERSION=1;
// Bodies read per run only to learn the two 堆層 texture facts of a page. The rest wait for a later run.
export const STRATA_FETCH_LIMIT=60;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const articleId=/^[a-f0-9]{24}$/;
const privateLine=/元のChatGPT会話|chatgpt\.com\/c\//i;
const figure=/https:\/\/scrapbox\.io\/files\/[a-f0-9]+\.(?:png|jpe?g|webp|gif)\b/i;
// The identity of one public page version. Unchanged versions reuse prior output.
export const version=p=>[p.title,p.created,p.updated,p.commitId??null];
const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);

export function articleBody(title,lines){
  const text=lines.map(line=>line.text).filter(line=>!privateLine.test(line));
  return {title,lines:text,image:text.join(' ').match(figure)?.[0]??null};
}

// One row per island: its topics with article counts and the number of distinct articles.
export function landscapeSummary(landscape,asOf){
  return {asOf,pages:landscape.pages.length,mapped:landscape.mappedCount,
    islands:landscape.groups.map(group=>({
      articles:new Set(group.flatMap(i=>landscape.tags[i].ids)).size,
      topics:group.map(i=>({name:landscape.tags[i].name,articles:landscape.tags[i].ids.length}))}))};
}
const structure=entry=>JSON.stringify([entry.pages,entry.mapped,entry.islands]);
export function appendHistory(history,entry){
  if(history?.schemaVersion!==HISTORY_VERSION||!Array.isArray(history.entries))throw Error('Invalid landscape history');
  const last=history.entries.at(-1);
  if(last&&structure(last)===structure(entry))return history;
  if(last&&last.asOf>=entry.asOf)throw Error('Landscape history must advance in time');
  return {...history,entries:[...history.entries,entry]};
}

// previous: {state, shelf, connections, rail, strata, figures, named, namedState, catalog, articles:{id:body}, history, railHistory}
export async function synchronizeLibrary(previous,{get=fetchJSON,wait=delay,now=()=>Math.floor(Date.now()/1000),strataLimit=STRATA_FETCH_LIMIT,namedLimit=NAMED_FETCH_LIMIT}={}){
  const list=await listPages(get,wait),links=await listLinks(get,wait),pages=[...list.values()];
  const known=previous.state?.schemaVersion===STATE_VERSION?previous.state.pages:{};
  const unchanged=id=>same(known[id],version(list.get(id)));
  const draft=buildShelf(pages),index=[];
  // Never publish a shelf whose link index disagrees with the page list.
  for(const book of draft){
    const relation=links.get(book.id);
    if(!relation||relation.title!==book.title)throw Error('Title index/list mismatch '+book.id);
    index.push(relation);
  }
  const priorShelf=new Map((previous.shelf??[]).map(book=>[book.id,book]));
  const priorEdges=previous.connections?.edges??{};
  const wanted=buildConnections(draft,index,pages,()=>[]).edges;
  const reusableEdges=id=>unchanged(id)&&Object.hasOwn(priorEdges,id)&&Object.keys(wanted[id]).every(target=>
    Object.hasOwn(priorEdges[id],target)&&known[target]?.[0]===list.get(target).title);
  const needed=new Set(),articles={kept:0,refreshed:0,missing:0,renamed:0,titleLineMismatch:0},refresh=[];
  for(const book of draft){
    if(!book.excerpt&&!(unchanged(book.id)&&priorShelf.has(book.id)))needed.add(book.id);
    if(wanted[book.id]&&!reusableEdges(book.id))needed.add(book.id);
  }
  for(const entry of previous.catalog){
    const page=list.get(entry.id);
    if(!page){articles.missing++;continue}
    if(page.title!==entry.title){articles.renamed++;continue}
    if(unchanged(entry.id)&&previous.articles[entry.id]){articles.kept++;continue}
    needed.add(entry.id);refresh.push(entry.id);
  }
  // 堆層 facts are kept per page version; a changed or new page is decided from the list preview or its body.
  const priorFacts=validStrata(previous.strata)?previous.strata.facts:{},facts={},undecided=[];
  for(const book of draft){
    const page=list.get(book.id),old=priorFacts[book.id];
    if(old?.[0]===page.updated){facts[book.id]=old;continue}
    const fast=previewFacts(page);
    if(fast)facts[book.id]=[page.updated,Number(fast.image),Number(fast.short)];else undecided.push(book.id);
  }
  let budget=strataLimit;
  for(const id of undecided)if(!needed.has(id)&&budget>0){needed.add(id);budget--}
  // 名: the named words are read from the pages that changed since they were last read, a few each run.
  const plan=namedPlan(previous.namedState,previous.named,draft,list);
  let allowance=namedLimit;
  for(const id of plan.wanted)if(!needed.has(id)&&allowance>0){needed.add(id);allowance--}
  // Sequential and throttled: no burst of hundreds of API requests.
  const fetched=new Map();
  for(const id of needed){fetched.set(id,await libraryLines(list.get(id),get));await wait(300)}
  const final=await listPages(get,wait);
  if(final.size!==list.size||[...list].some(([id,p])=>!final.has(id)||!same(version(final.get(id)),version(p))))throw Error('Public snapshot changed during collection; keeping prior version');

  const openings=Object.fromEntries([...fetched].map(([id,lines])=>[id,lines.map(line=>line.text)]));
  const shelf=buildShelf(pages,openings).map(book=>!book.excerpt&&!fetched.has(book.id)?{...book,excerpt:priorShelf.get(book.id).excerpt}:book);
  const connections=buildConnections(shelf,index,pages,id=>fetched.get(id)??[]);
  for(const id of Object.keys(connections.edges))if(!fetched.has(id))connections.edges[id]=Object.fromEntries(
    Object.keys(connections.edges[id]).map(target=>[target,priorEdges[id][target]]));
  const landscape=buildLandscape(pages);
  let decided=0;
  for(const id of undecided){
    const lines=fetched.get(id);if(!lines)continue;
    const f=articleFacts({lines:lines.filter(line=>!privateLine.test(line.text)),image:list.get(id).image});
    facts[id]=[list.get(id).updated,Number(f.image),Number(f.short)];decided++;
  }
  const strata={schemaVersion:STRATA_VERSION,facts:Object.fromEntries(Object.entries(facts).sort(([a],[b])=>a.localeCompare(b)))};
  // Every shelf page with the titles it links to: the rail draws all of its networks from this.
  const rail=index.map(({id,title,links})=>({id,title,links:[...new Set(links)]}));
  // The list image of every shelf page, for the 図鑑 cards. List only: no body is read for it.
  const figures=buildFigures(shelf,list);
  // The length of every shelf page in characters, for the 壁. List only: no body is read for it.
  const volumes=buildVolumes(shelf,list);
  const at=now();
  const naming=namedAdvance(plan,shelf,list,new Map([...fetched].map(([id,lines])=>[id,lines.map(line=>line.text).filter(text=>!privateLine.test(text))])),at);
  const history=appendHistory(previous.history,landscapeSummary(landscape,at));
  // The rail's change is described against the index published before this run.
  const railHistory=appendRailHistory(previous.railHistory,railSummary(rail,at,previous.rail));
  // Cosense can report a title that differs from the first body line; keep the prior body then.
  const bodies={};
  for(const id of refresh){
    const body=articleBody(list.get(id).title,fetched.get(id));
    if(body.lines[0]?.trim()===body.title.trim()){bodies[id]=body;articles.refreshed++}else articles.titleLineMismatch++;
  }
  // The galaxies are rebuilt whole from the identifiers in the rail index and the cited lines.
  const galaxy=buildGalaxy(rail,connections,{created:new Map(pages.map(p=>[p.id,p.created])),updated:new Map(pages.map(p=>[p.id,p.updated]))});
  const state={schemaVersion:STATE_VERSION,pages:Object.fromEntries(pages.map(p=>[p.id,version(p)]).sort(([a],[b])=>a.localeCompare(b)))};
  const result={state,shelf,connections,landscape,rail,strata,figures,volumes,galaxy,named:naming.named,namedState:naming.state,history,railHistory,articles:bodies};
  validateLibrary(result,previous.catalog);
  const cited=Object.values(connections.edges).flatMap(Object.values);
  return {...result,stats:{pages:pages.length,shelf:shelf.length,fetched:fetched.size,
    edges:cited.length,cited:cited.filter(Boolean).length,linked:connections.linked.length,
    landscape:{pages:landscape.pages.length,mapped:landscape.mappedCount,topics:landscape.tags.length,islands:landscape.groups.length,
      recorded:history!==previous.history},
    rail:{pages:rail.length,links:rail.reduce((sum,page)=>sum+page.links.length,0),recorded:railHistory!==previous.railHistory},
    galaxy:{days:galaxy.days.length,stars:galaxy.stars.length,lines:galaxy.lines.length},
    strata:{known:Object.keys(facts).length,decided,waiting:undecided.length-decided},named:naming.stats,figures:Object.keys(figures.images).length,articles}};
}

export function validateLibrary({shelf,connections,landscape,rail,strata,figures,volumes,galaxy,named,namedState,articles},catalog){
  const ids=new Set(shelf.map(book=>book.id));
  if(!shelf.length||ids.size!==shelf.length||shelf.some(book=>!articleId.test(book.id)||!book.title||typeof book.excerpt!=='string'))throw Error('Invalid shelf');
  for(const [from,targets] of Object.entries(connections.edges))for(const [to,citation] of Object.entries(targets)){
    if(!ids.has(from)||!ids.has(to)||from===to)throw Error('Connection outside the shelf '+from);
    if(citation!==null&&!(Array.isArray(citation)&&citation.length===4&&citation.every(part=>typeof part==='string')))throw Error('Invalid citation '+from);
  }
  if(connections.linked.some(id=>!ids.has(id)))throw Error('Linked page outside the shelf');
  if(!Array.isArray(rail)||rail.length!==shelf.length||rail.some((page,i)=>page.id!==shelf[i].id||page.title!==shelf[i].title||
     !Array.isArray(page.links)||page.links.some(link=>typeof link!=='string')))throw Error('Invalid rail index');
  if(strata!==undefined&&(!validStrata(strata)||Object.keys(strata.facts).some(id=>!ids.has(id))))throw Error('Invalid strata facts');
  if(volumes!==undefined&&(!validVolumes(volumes)||Object.keys(volumes.chars).some(id=>!ids.has(id))))throw Error('Invalid volumes');
  if(figures!==undefined&&(!validFigures(figures)||Object.keys(figures.images).some(id=>!ids.has(id))))throw Error('Invalid figures');
  if(named!==undefined&&(!validNamedWords(named)||!validNamedState(namedState)||named.words.some(word=>!ids.has(word.page)||word.uses.some(id=>!ids.has(id)))||
     named.words.some(word=>privateLine.test(word.sentence))))throw Error('Invalid named words');
  if(galaxy!==undefined&&(!validGalaxy(galaxy)||galaxy.stars.some(star=>!ids.has(star[0]))))throw Error('Invalid galaxy');
  const count=landscape.pages.length,tags=landscape.tags.length,used=landscape.groups.flat().sort((a,b)=>a-b);
  if(!count||landscape.tags.some(tag=>!tag.ids.length||tag.ids.some(i=>!Number.isInteger(i)||i<0||i>=count))||
     used.length!==tags||used.some((value,i)=>value!==i)||landscape.branches.length!==landscape.groups.length)throw Error('Invalid landscape');
  const reviewed=new Set(catalog.map(entry=>entry.id));
  for(const [id,body] of Object.entries(articles)){
    if(!reviewed.has(id)||!body.lines.length||body.lines.some(line=>typeof line!=='string'))throw Error('Invalid article body '+id);
  }
}

const read=path=>JSON.parse(readFileSync(path,'utf8'));
export function readPrevious(root){
  const optional=path=>existsSync(join(root,path))?read(join(root,path)):null;
  const catalog=read(join(root,'data/catalog.json'));
  return {state:optional('editorial/library-state.json'),shelf:optional('data/shelf.json'),connections:optional('data/connections.json'),rail:optional('data/railway.json'),strata:optional('data/strata.json'),named:optional('data/named-words.json'),namedState:optional('editorial/named-words-state.json'),
    history:read(join(root,'editorial/landscape-history.json')),railHistory:read(join(root,'editorial/railway-history.json')),catalog,
    articles:Object.fromEntries(catalog.map(entry=>[entry.id,optional('data/'+entry.id+'.json')]).filter(([,body])=>body))};
}
// Write every file to a temporary directory first, then rename into place.
export function writeLibrary(root,{state,shelf,connections,landscape,rail,strata,figures,volumes,galaxy,named,namedState,history,railHistory,articles}){
  const files={'data/shelf.json':shelf,'data/connections.json':connections,'data/landscape.json':landscape,'data/railway.json':rail,...(strata?{'data/strata.json':strata}:{}),...(figures?{'data/figures.json':figures}:{}),...(volumes?{'data/volumes.json':volumes}:{}),...(galaxy?{'data/galaxy.json':galaxy}:{}),...(named?{'data/named-words.json':named,'editorial/named-words-state.json':namedState}:{}),
    'editorial/library-state.json':state,'editorial/landscape-history.json':history,'editorial/railway-history.json':railHistory,
    ...Object.fromEntries(Object.entries(articles).map(([id,body])=>['data/'+id+'.json',body]))};
  mkdirSync(root,{recursive:true});const temp=mkdtempSync(join(root,'.library-'));
  try{
    const staged=Object.entries(files).map(([path,value],i)=>{
      const bytes=JSON.stringify(value)+'\n',target=join(temp,String(i));
      writeFileSync(target,bytes);if(readFileSync(target,'utf8')!==bytes)throw Error('Library write mismatch '+path);
      return [target,join(root,path)];
    });
    for(const [from,to] of staged){mkdirSync(dirname(to),{recursive:true});renameSync(from,to)}
  }finally{rmSync(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  // Usage: node scripts/sync-library.mjs [repository-root] [output-root] [strata-fetch-limit] [named-fetch-limit]
  const limit=process.argv[4]===undefined?STRATA_FETCH_LIMIT:Number(process.argv[4]);
  if(!Number.isSafeInteger(limit)||limit<0)throw Error('Invalid strata fetch limit');
  const namedLimit=process.argv[5]===undefined?NAMED_FETCH_LIMIT:Number(process.argv[5]);
  if(!Number.isSafeInteger(namedLimit)||namedLimit<0)throw Error('Invalid named fetch limit');
  const root=resolve(process.argv[2]??'.'),result=await synchronizeLibrary(readPrevious(root),{strataLimit:limit,namedLimit});
  writeLibrary(resolve(process.argv[3]??root),result);
  console.log('Cosense library sync',JSON.stringify(result.stats));
}
