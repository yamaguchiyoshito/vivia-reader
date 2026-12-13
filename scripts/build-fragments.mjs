// Build a single offline index at publication; never fetch from Cosense at runtime.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {extractBodyFragments,extractExcerptFragments} from '../packages/knowledge/fragments/index.js';
export function buildFragmentIndex(dir){
 const pages=JSON.parse(readFileSync(join(dir,'landscape.json'),'utf8')).pages;
 const entries={};let bodyArticles=0,excerptArticles=0,total=0;
 for(const page of pages){
  if(!/^[a-f0-9]{24}$/.test(page.id))continue;
  const path=join(dir,page.id+'.json');
  const full=existsSync(path);
  let fragments;
  if(full){
   const source=JSON.parse(readFileSync(path,'utf8'));
   if(source.title!==page.title||!Array.isArray(source.lines))continue;
   fragments=extractBodyFragments(page,source.lines);
  }else fragments=extractExcerptFragments(page);
  if(!fragments.length)continue;
  entries[page.id]=fragments;total+=fragments.length;
  if(full)bodyArticles++;else excerptArticles++;
 }
 return {version:1,entries,stats:{snapshotArticles:pages.length,eligibleArticles:Object.keys(entries).length,bodyArticles,excerptArticles,total}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const dir=process.argv[2]??'data',output=process.argv[3]??join(dir,'fragments.json');
 const index=buildFragmentIndex(dir);
 if(!index.stats.total)throw Error('No eligible fragments');
 writeFileSync(output,JSON.stringify(index)+'\n');
 console.log('Epistemic Fragment index:',JSON.stringify(index.stats));
}
