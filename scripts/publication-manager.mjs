// Publication manager: validate approved entries and verify read-only public Cosense state.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const project='vivia',origin='https://scrapbox.io';
const hash=s=>createHash('sha256').update(s).digest('hex');
const normalize=s=>s.replace(/\r\n/g,'\n').trimEnd();
export function compile(entry){
 if(entry?.decision!=='accepted'||!/^\d{4}-\d{2}-\d{2}-(?:G|S)\d{2}$/.test(entry.id)||typeof entry.title!=='string'||!entry.title.trim()||/[\r\n]/.test(entry.title)||!['create','append'].includes(entry.mode)||typeof entry.body!=='string'||!entry.body.trim())throw Error('Invalid or unapproved entry');
 const figure=new URL(entry.figure);
 if(figure.protocol!=='https:'||figure.hostname!=='raw.githubusercontent.com'||!/^\/yamaguchiyoshito\/vivia-reader\/[a-f0-9]{40}\/assets\/observatory\/\d{4}-\d{2}-\d{2}\/[GS]\d{2}\.svg$/.test(figure.pathname)||figure.search||figure.hash)throw Error('Unapproved figure origin');
 const marker='Observatory-ID: '+entry.id;
 const body=normalize(entry.body)+'\n ['+figure.href+']\n '+marker;
 return {...entry,marker,body,bodyHash:hash(body),url:origin+'/'+project+'/'+encodeURIComponent(entry.title)+'?body='+encodeURIComponent(body)};
}
export function classify(entry,page){
 if(page===null)return entry.mode==='create'?'READY':'MISSING_TARGET';
 if(!page||page.title!==entry.title||!Array.isArray(page.lines)||page.lines.some(l=>typeof l?.text!=='string'))return 'UNKNOWN';
 const lines=page.lines.map(l=>l.text),body=lines.slice(1).join('\n');
 if(body.includes(entry.marker)){
  const expected=entry.body.split('\n').map(s=>s.trim());
  const actual=lines.slice(1).map(s=>s.trim());
  const occurrences=actual.filter(s=>s===entry.marker).length;
  const complete=actual.some((_,i)=>expected.every((s,j)=>actual[i+j]===s));
  return occurrences===1&&complete?'VERIFIED':'CONFLICT';
 }
 // A prior manual transfer might not have a marker. Never append it automatically.
 if(body.includes(entry.figure)||body.includes(entry.body.split('\n')[0].trim()))return 'POSSIBLE_PRIOR';
 return entry.mode==='create'?'TITLE_EXISTS':'READY';
}
export async function inspect(entry,fetcher=fetch){
 const url=origin+'/api/pages/v2/'+project+'/'+encodeURIComponent(entry.title);
 const r=await fetcher(url,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
 if(r.status===404)return classify(entry,null);
 if(!r.ok)throw Error('Cosense HTTP '+r.status);
 return classify(entry,await r.json());
}
export async function checkAsset(entry,fetcher=fetch){
 const r=await fetcher(entry.figure,{redirect:'error',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Figure HTTP '+r.status);
 const text=await r.text();
 if(!/^\s*<svg[\s>]/.test(text))throw Error('Figure is not SVG');
 return true;
}
export async function reconcile(entries,previous={},options={}){
 const seen=new Set(),records={...previous};
 for(const raw of entries){
  const e=compile(raw);
  if(seen.has(e.id))throw Error('Duplicate feedback ID');seen.add(e.id);
  const old=records[e.id];
  if(old&&old.bodyHash!==e.bodyHash)throw Error('Approved payload changed: '+e.id);
  let status='UNKNOWN',error=null;
  try{await checkAsset(e,options.fetcher);status=await inspect(e,options.fetcher)}catch(ex){error=String(ex.message)}
  // No automatic retry after an uncertain write. Keep the previous confirmed state explicit.
  records[e.id]={id:e.id,title:e.title,bodyHash:e.bodyHash,status,previouslyVerified:old?.status==='VERIFIED'||old?.previouslyVerified===true,checkedAt:new Date().toISOString(),error};
 }
 return records;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [manifest='publication/approved.json',ledger='publication/ledger.json']=process.argv.slice(2);
 const entries=JSON.parse(readFileSync(manifest,'utf8')).entries;
 let previous={};try{previous=JSON.parse(readFileSync(ledger,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
 const result=await reconcile(entries,previous);
 writeFileSync(ledger+'.tmp',JSON.stringify(result,null,2)+'\n');renameSync(ledger+'.tmp',ledger);
 console.log(JSON.stringify(result,null,2));
}
