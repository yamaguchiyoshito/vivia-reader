// Public Cosense adapter. No credentials, writes to Cosense, or raw full-body cache in Git.
import {readFileSync,existsSync,writeFileSync,mkdirSync,renameSync,mkdtempSync,rmSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {eligiblePage,extractPage,compileLibrary,POLICY_VERSION} from './seed-compiler.mjs';
const BASE='https://scrapbox.io',PROJECT='vivia',delay=ms=>new Promise(r=>setTimeout(r,ms));
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const stable=p=>[p.id,p.title,p.created,p.updated,p.commitId??null].join('\0');
const validMeta=p=>p&&/^[a-f0-9]{24}$/.test(p.id)&&typeof p.title==='string'&&p.title.trim()&&Number.isFinite(p.created)&&Number.isFinite(p.updated);
export async function fetchJSON(path,fetcher=fetch){
 for(let attempt=0;attempt<4;attempt++){
  let response;
  try{
   response=await fetcher(BASE+path,{headers:{Accept:'application/json','User-Agent':'vivia-reader-seed-sync/1.0'},redirect:'error',signal:AbortSignal.timeout(30000)});
   if(response.ok)return {data:await response.json(),following:response.headers.get('X-Following-Id')};
   if(response.status<500&&response.status!==429)throw Object.assign(Error('HTTP '+response.status+' '+path),{permanent:true});
   const wait=Number(response.headers.get('Retry-After'));
   if(attempt<3){await delay(wait>0?Math.min(wait*1000,60000):1000*2**attempt);continue}
   throw Error('HTTP '+response.status+' '+path);
  }catch(e){if(e.permanent||attempt===3)throw e;await delay(1000*2**attempt)}
 }
 throw Error('Unreachable');
}
export async function listPages(get=fetchJSON,wait=delay){
 const pages=new Map();let count=null,skip=0;
 for(let i=0;i<1000;i++){
  const {data}=await get('/api/pages/'+PROJECT+'?sort=created&limit=100&skip='+skip);
  if(!Number.isInteger(data?.count)||data.count<0||!Array.isArray(data.pages))throw Error('Invalid page-list response');
  if(count!==null&&count!==data.count)throw Error('Page count changed during list');
  count=data.count;
  for(const p of data.pages){if(!validMeta(p)||pages.has(p.id))throw Error('Invalid/duplicate list page');pages.set(p.id,p)}
  skip+=data.pages.length;if(skip===count)break;
  if(!data.pages.length||skip>count)throw Error('Incomplete list');
  await wait(350);
 }
 if(!count||pages.size!==count)throw Error('Incomplete/empty public list; refusing deletion');
 return pages;
}
export async function listLinks(get=fetchJSON,wait=delay){
 const result=new Map(),seen=new Set();let following=null;
 for(let i=0;i<1000;i++){
  const {data,following:next}=await get('/api/pages/'+PROJECT+'/search/titles'+(following?'?followingId='+encodeURIComponent(following):''));
  if(!Array.isArray(data))throw Error('Invalid title/link index');
  for(const p of data){
   if(!/^[a-f0-9]{24}$/.test(p.id)||typeof p.title!=='string'||!Array.isArray(p.links)||p.links.some(x=>typeof x!=='string')||result.has(p.id))throw Error('Invalid/duplicate title index page');
   result.set(p.id,p);
  }
  if(!next)return result;
  if(seen.has(next))throw Error('Title index cursor loop');seen.add(next);following=next;await wait(350);
 }
 throw Error('Incomplete title index');
}
export async function synchronize(previous,{get=fetchJSON,wait=delay,now=()=>Math.floor(Date.now()/1000)}={}){
 const list=await listPages(get,wait),links=await listLinks(get,wait),pages={},changed=[];
 // Never treat failed access or a mismatched list as a legitimate deletion.
 for(const p of list.values())if(eligiblePage(p)){
  const relation=links.get(p.id);
  if(!relation||relation.title!==p.title||(Number.isFinite(relation.updated)&&relation.updated!==p.updated))throw Error('Title index/list mismatch '+p.id);
  const old=previous?.policyVersion===POLICY_VERSION?previous.pages?.[p.id]:null;
  if(old&&stable(old)===stable(p)){
   pages[p.id]={...old,links:[...new Set(relation.links)].sort()};continue;
  }
  changed.push(p);
 }
 // Sequential and throttled: no burst of hundreds of API requests.
 for(const p of changed){
  const {data:detail}=await get('/api/pages/v2/'+PROJECT+'/'+encodeURIComponent(p.title));
  if(detail?.id!==p.id||detail.title!==p.title||!Array.isArray(detail.lines)||detail.updated!==p.updated||
     (p.commitId&&detail.commitId&&p.commitId!==detail.commitId))throw Error('Changed or inconsistent source '+p.id);
  pages[p.id]=extractPage(p,detail.lines,{links:links.get(p.id).links});
  await wait(300);
 }
 const final=await listPages(get,wait);
 if(final.size!==list.size||[...list].some(([id,p])=>!final.has(id)||stable(final.get(id))!==stable(p)))throw Error('Public snapshot changed during collection; keeping prior version');
 const removed=Object.keys(previous?.pages??{}).filter(id=>!pages[id]).length;
 const state={policyVersion:POLICY_VERSION,asOf:now(),pages:Object.fromEntries(Object.entries(pages).sort(([a],[b])=>a.localeCompare(b)))};
 const library=compileLibrary(state);
 return {state,library,stats:{...library.stats,changed:changed.length,removed,unchanged:Object.keys(pages).length-changed.length,titleLineExcluded:Object.values(pages).filter(p=>p.excludedReason==='title-line-mismatch').length}};
}
export function persistValidatedSync(path,{state,library}){
 // synchronize already compiles and validates the library once. Persist the exact
 // serialized source snapshot only after that successful computation.
 if(library?.mode!=='synced'||library.asOf!==state.asOf||state.policyVersion!==POLICY_VERSION)throw Error('Unvalidated seed state');
 mkdirSync(dirname(path),{recursive:true});const temp=mkdtempSync(join(dirname(path),'.seed-state-'));
 try{const target=join(temp,'state.json'),bytes=JSON.stringify(state)+'\n';writeFileSync(target,bytes);
  if(readFileSync(target,'utf8')!==bytes)throw Error('Seed state write mismatch');renameSync(target,path);
 }finally{rmSync(temp,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const path=process.argv[2]??'editorial/seed-state.json',previous=existsSync(path)?read(path):null;
 const result=await synchronize(previous);
 persistValidatedSync(path,result);
 console.log('Cosense seed sync',JSON.stringify(result.stats));
}
