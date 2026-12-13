// Source-independent ingestion. No network, credentials or public persistence.
import {createHash} from 'node:crypto';
const digest=x=>createHash('sha256').update(x).digest('hex');
const stable=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(stable).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
export const providers=['chatgpt','notion','sizu','qiita','speakerdeck','github','cosense'];
export function registry(sources){
 const map=new Map();
 for(const s of sources){
  for(const k of ['source_id','provider','account_id','person_id','adapter_id'])if(typeof s[k]!=='string'||!s[k].trim())throw Error('Invalid source '+k);
  if(map.has(s.source_id)||!['public','restricted'].includes(s.scope)||typeof s.enabled!=='boolean'||typeof s.capabilities?.delta!=='boolean'||typeof s.capabilities?.deletion!=='boolean')throw Error('Invalid source registry');
  map.set(s.source_id,structuredClone(s));
 }
 return map;
}
export function normalize(raw,source,observedAt){
 if(!source.enabled)throw Error('Source disabled');
 const text=raw.text,external=raw.external_id;
 if(typeof text!=='string'||!text.trim()||typeof external!=='string'||!external.trim()||typeof raw.title!=='string'||!raw.title.trim()||typeof raw.item_type!=='string'||!raw.item_type.trim())throw Error('Incomplete evidence');
 const contentHash=digest(text);
 const authorship=raw.authorship??{kind:'unknown',author_ref:null,ai_contribution:'unknown'};
 const metadata={title:raw.title,item_type:raw.item_type,canonical_url:raw.canonical_url??null,authorship,created_at:raw.created_at??null,published_at:raw.published_at??null,modified_at:raw.modified_at??null,origin:raw.origin??'unknown',lineage_refs:raw.lineage_refs??[]};
 // Revision incorporates metadata as well as body: an attribution correction is not a duplicate.
 const revision=digest(stable({provider_revision:raw.revision??null,contentHash,metadata}));
 const id='ev_'+digest(stable([source.source_id,external,revision]));
 return {schema_version:1,evidence_id:id,source_id:source.source_id,external_id:external,revision_id:revision,canonical_url:metadata.canonical_url,title:metadata.title,item_type:metadata.item_type,authorship,time:{created_at:metadata.created_at,published_at:metadata.published_at,modified_at:metadata.modified_at,observed_at:observedAt},content:{hash:contentHash,text},privacy:'private',origin:metadata.origin,lineage_refs:metadata.lineage_refs};
}
export class MemoryEvidenceStore{
 #records=new Map();
 constructor(validate){if(typeof validate!=='function')throw Error('Validator required');this.validate=validate}
 put(record){
  if(!this.validate(record))throw Error('Invalid evidence schema');
  if(digest(record.content.text)!==record.content.hash||'ev_'+digest(stable([record.source_id,record.external_id,record.revision_id]))!==record.evidence_id)throw Error('Evidence integrity mismatch');
  const old=this.#records.get(record.evidence_id);
  if(old){const a=structuredClone(old),b=structuredClone(record);delete a.time.observed_at;delete b.time.observed_at;if(stable(a)!==stable(b))throw Error('ID collision');return false}
  this.#records.set(record.evidence_id,structuredClone(record));return true;
 }
 all(){return [...this.#records.values()].map(r=>structuredClone(r))}
 crossPostCandidates(){
  const groups=new Map();for(const r of this.#records.values()){const k=r.content.hash;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
  return [...groups.values()].filter(g=>new Set(g.map(r=>r.source_id+'\0'+r.external_id)).size>1).map(g=>g.map(r=>r.evidence_id).sort());
 }
}
export async function ingest({source,adapter,store,cursor=null,now=new Date().toISOString()}){
 if(!source.enabled)throw Error('Source disabled');
 for(const k of ['capabilities','discover','fetch','fetchDelta','normalize','healthCheck'])if(typeof adapter[k]!=='function')throw Error('Adapter missing '+k);
 let count=0,inserted=0;
 try{
  const capabilities=await adapter.capabilities();
  const batch=cursor!==null&&capabilities.delta?await adapter.fetchDelta({cursor}):await adapter.discover({cursor});
  if(!Array.isArray(batch.items)||typeof batch.complete!=='boolean'||!('next_cursor' in batch))throw Error('Invalid discovery result');
  for(const item of batch.items){
   const raw=await adapter.fetch(item);
   const records=await adapter.normalize(raw,source,now);
   if(!Array.isArray(records)||!records.length)throw Error('Empty normalization');
   for(const record of records){if(record.source_id!==source.source_id)throw Error('Source mismatch');count++;if(store.put(record))inserted++}
  }
  return {source_id:source.source_id,status:batch.complete?'complete':'partial',complete:batch.complete,cursor:batch.complete?batch.next_cursor:cursor,count,inserted,observed_at:now};
 }catch(e){return {source_id:source.source_id,status:'error',complete:false,cursor,count,inserted,observed_at:now,error_code:'INGEST_FAILED'}}
}
