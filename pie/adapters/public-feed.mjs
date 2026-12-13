// Official public account RSS feeds, not full historical archives.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {normalize} from '../core/evidence.mjs';
const MAX=8*1024*1024;
function iso(s){if(!s)return null;const t=Date.parse(s);if(!Number.isFinite(t))throw Error('Invalid feed timestamp');return new Date(t).toISOString()}
export function parseFeed(xml){
 if(typeof xml!=='string'||Buffer.byteLength(xml)>MAX)throw Error('Invalid feed size');
 return JSON.parse(execFileSync('python3',['-I',fileURLToPath(new URL('./feed-parser.py',import.meta.url))],{input:xml,encoding:'utf8',maxBuffer:MAX*6,timeout:15000,stdio:['pipe','pipe','pipe']}));
}
export class PublicFeedAdapter{
 constructor({provider,handle,fetcher=fetch,parser=parseFeed}){
  if(!['sizu','speakerdeck'].includes(provider)||!/^[A-Za-z0-9_-]{1,80}$/.test(handle??''))throw Error('Invalid feed scope');
  this.provider=provider;this.handle=handle;this.fetcher=fetcher;this.parser=parser;this.coverage=null;
 }
 async capabilities(){return {delta:false,deletion:false}}
 async discover(){
  this.coverage=null;
  const origin=this.provider==='sizu'?'https://sizu.me':'https://speakerdeck.com';
  const feed=origin+'/'+encodeURIComponent(this.handle)+(this.provider==='sizu'?'/rss':'.rss');
  const r=await this.fetcher(feed,{credentials:'omit',redirect:'error',headers:{Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml'},signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw Error('Feed HTTP '+r.status);
  if(Number(r.headers.get('content-length'))>MAX)throw Error('Feed too large');
  // Bound streamed response, including decompressed bytes.
  const chunks=[];let n=0;
  for await(const chunk of r.body){n+=chunk.length;if(n>MAX)throw Error('Feed too large');chunks.push(chunk)}
  const rows=this.parser(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  if(!Array.isArray(rows))throw Error('Invalid feed parser result');
  const items=[],seen=new Set();let summaries=0;
  for(const e of rows){
   if(typeof e.title!=='string'||!e.title.trim()||typeof e.link!=='string'||typeof e.body!=='string'||!['encoded','content','description','summary','none'].includes(e.body_kind))throw Error('Invalid feed item');
   const u=new URL(e.link,origin);
   const parts=u.pathname.split('/').filter(Boolean);
   if(u.origin!==origin||u.username||u.password||u.search||u.hash||parts[0]?.toLowerCase()!==this.handle.toLowerCase()||(this.provider==='sizu'?(parts.length!==3||parts[1]!=='posts'):(parts.length!==2)))throw Error('Feed item outside account scope');
   const key=u.pathname.replace(/\/$/,'');
   if(seen.has(key))throw Error('Duplicate feed item');
   seen.add(key);
   const published=iso(e.published),updated=iso(e.updated);
   if(e.body.trim())summaries++;
   items.push({external_id:'entry:'+key,title:e.title,item_type:this.provider+'_feed_entry',canonical_url:origin+key,published_at:published,modified_at:updated,text:JSON.stringify({body:e.body,body_kind:e.body_kind,title:e.title}),origin:'unknown'});
  }
  this.coverage={scope:'public_account_feed',entries:items.length,entries_with_text:summaries,historical_complete:false,full_bodies_verified:false,feed_window_only:true};
  return {items,complete:items.length>0,next_cursor:null};
 }
 async fetchDelta(){return this.discover()}
 async fetch(item){return item}
 async normalize(raw,source,now){if(source.scope!=='public'||source.provider!==this.provider)throw Error('Feed source mismatch');return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'configured',network_verified:false}}
}
