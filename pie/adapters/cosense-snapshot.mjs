// Read the existing public Cosense seed snapshot; do not scrape Cosense again.
import {readFileSync} from 'node:fs';
import {normalize} from '../core/evidence.mjs';
const iso=v=>Number.isFinite(v)&&v>0?new Date(v*1000).toISOString():null;
const strings=(a)=>Array.isArray(a)&&a.every(x=>typeof x==='string');
export class CosenseSnapshotAdapter{
 constructor({project,snapshotPath,read=path=>JSON.parse(readFileSync(path,'utf8'))}){
  if(!/^[a-zA-Z0-9_-]+$/.test(project??'')||typeof snapshotPath!=='string'||!snapshotPath)throw Error('Invalid snapshot configuration');
  this.project=project;this.snapshotPath=snapshotPath;this.read=read;this.coverage=null;
 }
 async capabilities(){return {delta:false,deletion:false}}
 async discover(){
  const state=await this.read(this.snapshotPath);
  if(!state||!Number.isFinite(state.asOf)||state.asOf<=0||!state.pages||typeof state.pages!=='object'||Array.isArray(state.pages))throw Error('Invalid seed snapshot');
  const items=[];let withSeeds=0;
  for(const [id,p] of Object.entries(state.pages).sort(([a],[b])=>a.localeCompare(b))){
   if(!/^[a-f0-9]{24}$/.test(id)||p.id!==id||typeof p.title!=='string'||!p.title.trim()||typeof p.sourceHash!=='string'||!p.sourceHash||!Number.isFinite(p.updated)||!strings(p.tags)||!strings(p.terms)||!strings(p.links)||!Array.isArray(p.seeds))throw Error('Invalid seed page');
   const excerpts=p.seeds.map(s=>{
    if(typeof s.text!=='string')throw Error('Invalid seed');
    return {text:s.text,lineId:s.lineId??null,line:s.line??null,start:s.start??null,end:s.end??null,kind:s.kind??null};
   });
   if(excerpts.length)withSeeds++;
   const markers=[...new Set(excerpts.flatMap(s=>[...s.text.matchAll(/Observatory-ID:\s*(\d{4}-\d{2}-\d{2}-[GS]\d{2})/g)].map(m=>m[1])))];
   // A marker identifies a generated segment, not authorship of the entire page.
   const body={title:p.title,tags:p.tags,terms:p.terms,links:p.links,excerpts,excludedReason:p.excludedReason??null};
   items.push({external_id:'page:'+id,title:p.title,item_type:'cosense_seed_snapshot',canonical_url:'https://scrapbox.io/'+encodeURIComponent(this.project)+'/'+encodeURIComponent(p.title),revision:p.sourceHash,created_at:iso(p.created),modified_at:iso(p.updated),text:JSON.stringify(body),origin:'unknown',lineage_refs:markers.map(m=>'feedback:'+m)});
  }
  // Completeness here means this local snapshot, not the live project or full body.
  this.coverage={scope:'eligible_pages_in_existing_seed_snapshot',source_as_of:iso(state.asOf),pages:items.length,pages_with_excerpts:withSeeds,full_bodies_included:false,live_project_verified:false,authorship_verified:false};
  return {items,complete:items.length>0,next_cursor:null};
 }
 async fetchDelta(){return this.discover()}
 async fetch(item){return item}
 async normalize(raw,source,now){if(source.scope!=='public'||source.provider!=='cosense')throw Error('Public Cosense source required');return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'configured',snapshot_verified:false}}
}
