// Validate the independently changing public observation contract before every deploy.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const count=x=>Number.isSafeInteger(x)&&x>=0;
const title=x=>typeof x==='string'&&x.trim().length>0;
const articleId=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x);
const stamp=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(x)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(x)&&Number.isFinite(Date.parse(x));
function require(ok,message){if(!ok)throw Error('Invalid observation data: '+message)}
export function validateObservations(latest,history){
  if(latest===null){
    require(history===null||(Array.isArray(history)&&history.length===0),'history without latest');
    return {status:'not_initialized',articles:0,intervals:0};
  }
  require(object(latest)&&stamp(latest.at)&&object(latest.pages),'latest snapshot');
  const pages=Object.entries(latest.pages);
  require(pages.length>0,'empty snapshot');
  for(const [id,page] of pages){
    require(articleId(id)&&object(page)&&title(page.title)&&count(page.views)&&Number.isFinite(page.created)&&page.created>=0,'article record');
  }
  require(Array.isArray(history),'history array');
  let lastEnd=-Infinity;
  for(const row of history){
    require(object(row)&&stamp(row.start)&&stamp(row.end),'interval timestamps');
    const start=Date.parse(row.start),end=Date.parse(row.end);
    require(start<end&&start>=lastEnd&&end<=Date.parse(latest.at),'interval order');
    lastEnd=end;
    require(Array.isArray(row.changes)&&count(row.resets)&&count(row.new)&&count(row.removed),'interval counts');
    const seen=new Set();
    for(const change of row.changes){
      require(object(change)&&articleId(change.id)&&!seen.has(change.id)&&title(change.title)&&count(change.delta)&&change.delta>0&&count(change.ageDays),'interval change');
      seen.add(change.id);
    }
  }
  require(!history.length||lastEnd===Date.parse(latest.at),'latest/history mismatch');
  return {status:'validated',articles:pages.length,intervals:history.length};
}
export function validateStagedObservations(root){
  const read=name=>{const path=join(root,'analytics',name);return existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null};
  return validateObservations(read('latest.json'),read('history.json'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  console.log('OBSERVATION_VALIDATION '+JSON.stringify(validateStagedObservations(process.argv[2]??'_site')));
}
