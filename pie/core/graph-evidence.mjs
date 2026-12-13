// Project source-specific Evidence into addressable, original-text segments.
// No network. Offsets are UTF-16 code units into the returned segment.
import {createHash} from 'node:crypto';
export const hash=s=>createHash('sha256').update(s).digest('hex');
export const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
function data(e){try{const x=JSON.parse(e.content.text);if(x&&typeof x==='object'&&!Array.isArray(x))return x}catch{}return null}
export function segments(e){
 const out=[],add=(id,text,kind='body')=>{
  if(typeof text==='string'&&text.trim())out.push({id,text,kind});
 };
 const x=data(e);
 switch(e.item_type){
  case 'repository_metadata':
   add('name',x?.name,'metadata');add('description',x?.description,'metadata');
   for(const [i,t] of (x?.topics??[]).entries())add('topic:'+i,t,'metadata');
   break;
  case 'repository_document':add('body',e.content.text);break;
  case 'chatgpt_user_message':add('message',x?.text);break;
  case 'qiita_article':
   add('title',e.title,'metadata');add('body',x?.body);
   for(const [i,t] of (x?.tags??[]).entries())add('tag:'+i,t,'metadata');
   break;
  case 'sizu_feed_entry':
  case 'speakerdeck_feed_entry':
   add('title',e.title,'metadata');add('feed-body',x?.body,'excerpt');break;
  case 'cosense_seed_snapshot':
   add('title',e.title,'metadata');
   for(const [i,t] of (x?.tags??[]).entries())add('tag:'+i,t,'metadata');
   for(const [i,t] of (x?.terms??[]).entries())add('term:'+i,t,'metadata');
   for(const [i,v] of (x?.excerpts??[]).entries())add('excerpt:'+i,v?.text,'excerpt');
   break;
  case 'notion_page_text_blocks':{
   add('title',e.title,'metadata');
   const walk=(blocks,path)=>{
    if(!Array.isArray(blocks))return;
    for(const [i,b] of blocks.entries()){
     if(!b||b.omitted)continue;
     const k=path+'/'+i;add(k,b.text);walk(b.children,k);
    }
   };walk(x?.blocks,'blocks');break;
  }
  case 'document':add('body',e.content.text);break; // generic plain-text adapter contract
  default:break; // never mine serialized unknown formats or identifiers
 }
 return out;
}
export function supportClass(e){
 if(['assistant','observatory'].includes(e.origin)||['ai_generated','other_authored','quoted'].includes(e.authorship.kind)||e.authorship.ai_contribution==='generated'||e.lineage_refs.some(r=>r.startsWith('feedback:')))return 'excluded';
 if(['curated','mixed'].includes(e.authorship.kind)||e.origin==='external')return 'curated';
 if(['self_authored','coauthored','human_ai_collaboration'].includes(e.authorship.kind)||e.item_type==='chatgpt_user_message'&&e.origin==='human')return 'direct';
 return 'unverified';
}
// One support unit per source item, per ChatGPT conversation, or per GitHub repository.
// Join exact-content crossposts conservatively. Preserve all individual provenance refs.
export function supportUnits(records,bySegments){
 const parent=new Map(records.map(e=>[e.evidence_id,e.evidence_id]));
 const find=x=>{while(parent.get(x)!==x){parent.set(x,parent.get(parent.get(x)));x=parent.get(x)}return x};
 const union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(a<b?b:a,a<b?a:b)};
 const groups=new Map(),link=(key,id)=>{if(groups.has(key))union(groups.get(key),id);else groups.set(key,id)};
 for(const e of records){
  const s=bySegments.get(e.evidence_id)??[];
  let item=e.external_id;
  if(e.item_type==='chatgpt_user_message')item=item.match(/^conversation:([^:]+):message:/)?.[1]??item;
  if(['repository_metadata','repository_document'].includes(e.item_type))item=item.match(/^repo:([^:]+)/)?.[1]??item;
  link(canonical(['item',e.source_id,item]),e.evidence_id);
  if(e.canonical_url)link(canonical(['url',e.canonical_url]),e.evidence_id);
  // Exclude metadata from crosspost fingerprints; avoid merging on a short common excerpt.
  const body=norm(s.filter(x=>x.kind==='body').map(x=>x.text).join('\n'));
  if(body.length>=40)link(canonical(['body',hash(body)]),e.evidence_id);
  link(canonical(['payload',e.content.hash]),e.evidence_id);
 }
 return new Map(records.map(e=>[e.evidence_id,'unit_'+find(e.evidence_id).slice(3)]));
}
export const observedDate=e=>e.time.published_at??e.time.created_at??null;
export function anchor(e,segment,start,end){
 return {evidence_id:e.evidence_id,segment_id:segment.id,start,end,quote:segment.text.slice(start,end)};
}
export function verifyAnchor(a,records,bySegments){
 if(!a||typeof a.evidence_id!=='string'||typeof a.segment_id!=='string'||!Number.isSafeInteger(a.start)||!Number.isSafeInteger(a.end)||a.start<0||a.end<=a.start||a.end-a.start>1000||typeof a.quote!=='string'||!a.quote.trim())throw Error('Invalid evidence anchor');
 const e=records.get(a.evidence_id),s=bySegments.get(a.evidence_id)?.find(x=>x.id===a.segment_id);
 if(!e||!s||a.end>s.text.length||s.text.slice(a.start,a.end)!==a.quote)throw Error('Unverified evidence anchor');
 return {evidence:e,segment:s};
}
