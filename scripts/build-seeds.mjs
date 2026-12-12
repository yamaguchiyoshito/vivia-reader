import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {extractPage,extractExcerpt,compileLibrary,eligiblePage,POLICY_VERSION} from './seed-compiler.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
export function buildBootstrap(dataDir){
 const pages=read(join(dataDir,'landscape.json')).pages,books=read(join(dataDir,'shelf.json')),graph=read(join(dataDir,'connections.json'));
 const byId=new Map(pages.map(p=>[p.id,p])),dates=new Map(books.map(p=>[p.id,p.created]));
 const state={policyVersion:POLICY_VERSION,asOf:Math.max(1,...books.map(b=>b.created??0)),pages:{}};
 for(const p of pages.filter(eligiblePage)){
  const meta={...p,created:dates.get(p.id)??null,updated:null};
  const links=Object.keys(graph.edges?.[p.id]??{}).map(id=>byId.get(id)?.title).filter(Boolean),file=join(dataDir,p.id+'.json');
  if(existsSync(file)){
   const body=read(file);if(body.title!==p.title||!Array.isArray(body.lines))continue;
   state.pages[p.id]=extractPage(meta,body.lines,{source:'stored-body',links});
  }else state.pages[p.id]=extractExcerpt(meta,p.excerpt??'',links);
 }
 return compileLibrary(state,'bootstrap');
}
export function buildLibrary(dataDir,statePath){
 if(!existsSync(statePath))return buildBootstrap(dataDir);
 const state=read(statePath);
 if(state.policyVersion!==POLICY_VERSION||!state.pages||!Object.keys(state.pages).length)throw Error('Invalid saved seed sync state');
 return compileLibrary(state,'synced');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [dataDir='data',statePath='editorial/seed-state.json',out='data/seeds.json']=process.argv.slice(2);
 const library=buildLibrary(dataDir,statePath);
 mkdirSync(dirname(out),{recursive:true});const bytes=JSON.stringify(library)+'\n';
 writeFileSync(out,bytes);writeFileSync(join(dirname(out),'seeds-fallback.json'),bytes);
 console.log('Epistemic Seeds',library.mode,JSON.stringify(library.stats));
}
