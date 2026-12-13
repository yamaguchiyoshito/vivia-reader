// B07: exact excerpt recovery and deterministic conversation-level sampling.
// This is an audit, not an import, attribution decision or profile mutation.
import {canonical,hash} from './graph-evidence.mjs';
const VERSION='pie-chatgpt-export-audit-v1';
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
const epoch=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
const sec=x=>Math.floor(x/1000);
const jstDay=x=>new Date(x+9*3600000).toISOString().slice(0,10);
const sorted=xs=>[...new Set(xs)].sort();
function group(map,k,x){if(!map.has(k))map.set(k,[]);map.get(k).push(x)}
function inventoryIndex(inventory,items,coverage){
 if(!Array.isArray(inventory)||!Array.isArray(items)||coverage?.conversations!==inventory.length||coverage?.user_messages!==items.length)throw Error('Incomplete export audit inventory');
 const ids=new Map(),bySecond=new Map(),byDay=new Map(),messages=new Set();
 for(const c of inventory){
  if(!safeId(c.conversation_ref)||ids.has(c.conversation_ref)||!['active','missing_active_path'].includes(c.path_status)||!Number.isSafeInteger(c.user_messages)||c.user_messages<0||c.path_status!=='active'&&c.user_messages!==0)throw Error('Invalid export conversation metadata');
  ids.set(c.conversation_ref,{...c,actual:0,first:null,last:null});
 }
 for(const item of items){
  if(item.item_type!=='chatgpt_user_message'||item.origin!=='human')throw Error('Unexpected export audit item');
  const p=JSON.parse(item.text),c=ids.get(p.conversation_ref),k=p.conversation_ref+':'+p.message_ref;
  if(!c||c.path_status!=='active'||!safeId(p.message_ref)||messages.has(k)||item.external_id!=='conversation:'+p.conversation_ref+':message:'+p.message_ref||typeof p.text!=='string')throw Error('Invalid native message reference');
  messages.add(k);c.actual++;
  const t=epoch(item.created_at);
  if(t===null)continue;
  c.first=c.first===null?t:Math.min(c.first,t);c.last=c.last===null?t:Math.max(c.last,t);
  const row={conversation_ref:p.conversation_ref,message_ref:p.message_ref,created_at:item.created_at,body:p.text};
  group(bySecond,sec(t),row);group(byDay,jstDay(t),row);
 }
 const rows=[...ids.values()].map(c=>{
  if(c.actual!==c.user_messages)throw Error('Conversation message count mismatch');
  const {actual,first,last,...meta}=c;
  return {...meta,first_user_at:first===null?null:new Date(first).toISOString(),last_user_at:last===null?null:new Date(last).toISOString()};
 }).sort((a,b)=>a.conversation_ref.localeCompare(b.conversation_ref));
 return {rows,bySecond,byDay};
}
export function legacyExcerpts(pilot){
 if(pilot?.schema_version!==1||pilot?.privacy!=='private'||pilot?.package_type!=='pie-reviewed-pilot'||!Array.isArray(pilot.source_report?.evidence))throw Error('Expected an explicitly selected reviewed pilot');
 const ids=new Set();
 return pilot.source_report.evidence.filter(e=>e.provider==='chatgpt').map(e=>{
  const at=epoch(e.source_date);
  if(typeof e.id!=='string'||!e.id||ids.has(e.id)||typeof e.excerpt!=='string'||!e.excerpt.trim()||e.excerpt.length>100000||at===null||!['timestamp','day'].includes(e.precision))throw Error('Invalid pilot excerpt');
  ids.add(e.id);
  return {ref:e.id,title_hint:typeof e.title==='string'?e.title:null,source_date:e.source_date,precision:e.precision,excerpt:e.excerpt};
 });
}
function matchExcerpt(e,index){
 const at=epoch(e.source_date);
 // Timestamp excerpts retain second precision; day-only legacy values are JST days.
 const candidates=e.precision==='timestamp'?index.bySecond.get(sec(at))??[]:index.byDay.get(jstDay(at))??[];
 const matches=[];let count=0;
 for(const c of candidates){
  for(let start=c.body.indexOf(e.excerpt);start!==-1;start=c.body.indexOf(e.excerpt,start+1)){
   count++;
   if(matches.length<100)matches.push({conversation_ref:c.conversation_ref,message_ref:c.message_ref,created_at:c.created_at,utf16_start:start,utf16_end:start+e.excerpt.length,message_sha256:hash(c.body)});
  }
 }
 matches.sort((a,b)=>canonical(a).localeCompare(canonical(b),'en'));
 return {ref:e.ref,title_hint:e.title_hint,source_date:e.source_date,precision:e.precision,excerpt_sha256:hash(e.excerpt),status:count===1?'matched_unique':count?'ambiguous':'not_found',match_count:count,matches_truncated:count>matches.length,matches};
}
function stratum(c){
 const at=epoch(c.created_at)??epoch(c.first_user_at);
 return at===null?'undated':jstDay(at).slice(0,7);
}
// Round-robin months, hash-ranked within each month. No topic labels, present
// profile or title matching. Holdout is selected first and excluded from discovery.
function sample(rows,limit,seed){
 const groups=new Map();
 for(const c of rows)group(groups,stratum(c),c);
 const ordered=[...groups].sort(([a],[b])=>a.localeCompare(b,'en')).map(([,xs])=>xs.sort((a,b)=>hash(canonical([seed,a.conversation_ref])).localeCompare(hash(canonical([seed,b.conversation_ref])))));
 const out=[];let depth=0;
 while(out.length<limit){
  let advanced=false;
  for(const xs of ordered){if(xs[depth]){out.push(xs[depth].conversation_ref);advanced=true;if(out.length===limit)break}}
  if(!advanced)break;depth++;
 }
 return out;
}
export function auditChatGPTExport({items,inventory,coverage,pilot,seed='pie-b07-v1',analysisLimit=300,holdoutLimit=50}){
 if(typeof seed!=='string'||!seed||![analysisLimit,holdoutLimit].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000))throw Error('Invalid sample configuration');
 const index=inventoryIndex(inventory,items,coverage),matches=legacyExcerpts(pilot).map(e=>matchExcerpt(e,index));
 // Any truncated ambiguity prevents claiming a leakage-free holdout.
 const ambiguousTruncated=matches.some(e=>e.matches_truncated);
 const prior=new Set(matches.flatMap(e=>e.matches.map(m=>m.conversation_ref)));
 const eligible=index.rows.filter(c=>c.path_status==='active'&&c.user_messages>0);
 const matched=eligible.filter(c=>prior.has(c.conversation_ref)),unseen=eligible.filter(c=>!prior.has(c.conversation_ref));
 const holdout=ambiguousTruncated?[]:sample(unseen,holdoutLimit,seed+':holdout'),held=new Set(holdout);
 const calibration=sample(matched,analysisLimit,seed+':calibration');
 const discovery=sample(unseen.filter(c=>!held.has(c.conversation_ref)),analysisLimit-calibration.length,seed+':discovery');
 const months={};for(const c of index.rows){const k=stratum(c);months[k]=(months[k]??0)+1}
 const unique=matches.filter(m=>m.status==='matched_unique');
 return {schema_version:1,engine_version:VERSION,privacy:'private',scope:'selected_export_files_active_user_text_paths_only',coverage:structuredClone(coverage),inventory:index.rows,created_month_jst:Object.fromEntries(Object.entries(months).sort(([a],[b])=>a.localeCompare(b,'en'))),matches,counts:{legacy_excerpts:matches.length,matched_unique:unique.length,ambiguous:matches.filter(m=>m.status==='ambiguous').length,not_found:matches.filter(m=>m.status==='not_found').length,matched_distinct_native_conversations:sorted(unique.map(m=>m.matches[0].conversation_ref)).length,eligible_conversations:eligible.length},sample:{seed,analysis_limit:analysisLimit,holdout_limit:holdoutLimit,calibration,discovery,holdout,holdout_blocked_by_truncated_ambiguity:ambiguousTruncated,limitation:'conversation-level partition only; cross-conversation copies and other-source overlap require deduplication before scoring'},limitations:['No source mutation or profile promotion. Unique native conversation count is not verified independent support count.','Exact original substring and timestamp/day match only. Titles are hints; no fuzzy or fabricated identity.','Selected active paths only; deleted or omitted conversations, branches, attachments and non-text data may be missing.','User-submitted text is not proof of original authorship. Conversation sampling is a candidate split, not semantic analysis.']};
}
