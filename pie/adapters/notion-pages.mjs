// Restricted Notion pages. Read-only calls to explicitly configured page IDs.
import {normalize} from '../core/evidence.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function textOf(list){if(!Array.isArray(list))return '';return list.map(r=>typeof r.plain_text==='string'?r.plain_text:typeof r.text?.content==='string'?r.text.content:'').join('')}
const noFollow=new Set(['child_page','child_database','synced_block','link_to_page','meeting_notes','unsupported']);
export class NotionPagesAdapter{
 #token;#fetcher;
 constructor({pageIds,maxBlocks=10000,token=()=>process.env.PIE_NOTION_TOKEN,fetcher=fetch}){
  if(!Array.isArray(pageIds)||!pageIds.length||pageIds.length>1000||pageIds.some(x=>typeof x!=='string'||!uuid.test(x))||new Set(pageIds.map(x=>x.toLowerCase())).size!==pageIds.length||!Number.isInteger(maxBlocks)||maxBlocks<1||maxBlocks>100000)throw Error('Invalid Notion page scope');
  this.pageIds=pageIds.map(x=>x.toLowerCase());this.maxBlocks=maxBlocks;this.#token=token;this.#fetcher=fetcher;this.coverage=null;
 }
 async capabilities(){return {delta:false,deletion:false}}
 async get(path,token){
  const r=await this.#fetcher('https://api.notion.com/v1'+path,{method:'GET',credentials:'omit',redirect:'error',headers:{Authorization:'Bearer '+token,'Notion-Version':'2026-03-11',Accept:'application/json'},signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('Notion HTTP '+r.status);
  return r.json();
 }
 async discover(){
  this.coverage=null;
  const token=this.#token();
  if(typeof token!=='string'||!token.trim()||/[\r\n]/.test(token))throw Error('Notion read token required');
  const items=[];let totalBlocks=0,skipped=0;
  const seen=new Set();
  const walk=async(id,depth=0)=>{
   if(depth>32)throw Error('Notion depth limit');
   let cursor=null;const cursors=new Set(),out=[];
   for(;;){
    const r=await this.get('/blocks/'+id+'/children?page_size=100'+(cursor?'&start_cursor='+encodeURIComponent(cursor):''),token);
    if(r.object!=='list'||!Array.isArray(r.results)||typeof r.has_more!=='boolean'||r.results.length>100)throw Error('Invalid Notion block list');
    for(const b of r.results){
     if(!uuid.test(b?.id??'')||seen.has(b.id)||typeof b.type!=='string'||typeof b.has_children!=='boolean')throw Error('Invalid or duplicate Notion block');
     seen.add(b.id);if(++totalBlocks>this.maxBlocks)throw Error('Notion block limit');
     const v=b[b.type]??{};
     // Never follow links, database membership, synced content, or nested pages.
     if(noFollow.has(b.type)){skipped++;out.push({id:b.id,type:b.type,omitted:true});continue}
     const text=[textOf(v.rich_text),textOf(v.caption),...(Array.isArray(v.cells)?v.cells.map(textOf):[])].filter(Boolean).join('\n');
     const row={id:b.id,type:b.type,text};
     if(b.has_children)row.children=await walk(b.id,depth+1);
     if(!text&&!row.children)skipped++;
     out.push(row);
    }
    if(!r.has_more)break;
    if(typeof r.next_cursor!=='string'||!r.next_cursor||cursors.has(r.next_cursor))throw Error('Notion cursor loop');
    cursors.add(r.next_cursor);cursor=r.next_cursor;
   }
   return out;
  };
  for(const id of this.pageIds){
   const p=await this.get('/pages/'+id,token);
   if(p.object!=='page'||p.id?.toLowerCase()!==id||p.archived===true||p.in_trash===true||typeof p.last_edited_time!=='string')throw Error('Invalid Notion page');
   const title=textOf(Object.values(p.properties??{}).find(v=>v?.type==='title')?.title).trim()||'(Untitled)';
   const blocks=await walk(id);
   const after=await this.get('/pages/'+id,token);
   if(after.id!==p.id||after.last_edited_time!==p.last_edited_time||after.archived===true||after.in_trash===true)throw Error('Notion page changed during retrieval');
   const u=new URL(p.url);
   if(u.protocol!=='https:'||!['www.notion.so','notion.so','app.notion.com'].includes(u.hostname)||u.username||u.password)throw Error('Unexpected Notion page URL');
   items.push({external_id:'page:'+id,title,item_type:'notion_page_text_blocks',canonical_url:u.origin+u.pathname,created_at:p.created_time??null,modified_at:p.last_edited_time,text:JSON.stringify({title,blocks}),origin:'unknown'});
  }
  this.coverage={scope:'explicit_page_ids_text_blocks_only',requested_pages:this.pageIds.length,pages:items.length,blocks:totalBlocks,blocks_without_extracted_text_or_omitted:skipped,full_workspace:false,attachments_included:false,authorship_verified:false};
  return {items,complete:true,next_cursor:null};
 }
 async fetchDelta(){return this.discover()}
 async fetch(item){return item}
 async normalize(raw,source,now){if(source.provider!=='notion'||source.scope!=='restricted')throw Error('Restricted Notion source required');return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'configured',network_verified:false}}
}
