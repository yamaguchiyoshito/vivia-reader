// Public Cosense adapter. No credentials, writes to Cosense, or raw full-body cache in Git.
import {readFileSync,existsSync,writeFileSync,mkdirSync,renameSync,mkdtempSync,rmSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {eligiblePage,extractPage,compileLibrary,POLICY_VERSION} from './seed-compiler.mjs';
import {fetchJSON,listPages,listLinks,seedDetailPath} from './public-cosense.mjs';
export {fetchJSON,listPages,listLinks};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const stable=p=>[p.id,p.title,p.created,p.updated,p.commitId??null].join('\0');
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
  const {data:detail}=await get(seedDetailPath(p.title));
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
