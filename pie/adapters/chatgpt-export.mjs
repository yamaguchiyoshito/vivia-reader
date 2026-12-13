// Explicitly selected official ChatGPT export JSON files, processed offline.
// Import active conversation paths only. User-submitted text is not proof of original authorship.
import {join,basename} from 'node:path';
import {statSync} from 'node:fs';
import {readSecure,privateDirectory} from '../core/private-store.mjs';
import {normalize} from '../core/evidence.mjs';
const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
function iso(v){return typeof v==='number'&&Number.isFinite(v)&&v>0?new Date(v*1000).toISOString():null}
export class ChatGPTExportAdapter{
 constructor({root,files,read,maxFileBytes=128*1024*1024}){
  if(!Array.isArray(files)||!files.length||files.length>100||files.some(f=>typeof f!=='string'||basename(f)!==f||!/^[A-Za-z0-9_-]+\.json$/.test(f))||new Set(files).size!==files.length||!Number.isInteger(maxFileBytes)||maxFileBytes<1||maxFileBytes>512*1024*1024)throw Error('Invalid export selection');
  this.root=privateDirectory(root);this.files=files;this.maxFileBytes=maxFileBytes;
  this.read=read??(file=>{if(statSync(file).size>this.maxFileBytes)throw Error('Export file too large; split locally');return JSON.parse(readSecure(file))});
  this.coverage=null;this.inventory=null;
 }
 async capabilities(){return {delta:false,deletion:false}}
 async discover(){
  this.coverage=null;this.inventory=null;
  const inventory=[],items=[],conversations=new Set(),messages=new Set();let missingPath=0,nonText=0,assistantSkipped=0,hiddenSkipped=0,otherSkipped=0;
  for(const file of this.files){
   const data=await this.read(join(this.root,file));
   if(!Array.isArray(data))throw Error('Unsupported conversation export format');
   for(const c of data){
    const id=c.conversation_id??c.id;
    if(!safeId(id)||conversations.has(id)||!c.mapping||typeof c.mapping!=='object'||Array.isArray(c.mapping))throw Error('Invalid or duplicate conversation');
    conversations.add(id);
    const meta={conversation_ref:id,title:typeof c.title==='string'?c.title:null,created_at:iso(c.create_time),updated_at:iso(c.update_time),path_status:'active',user_messages:0};
    inventory.push(meta);
    if(!safeId(c.current_node)||!Object.hasOwn(c.mapping,c.current_node)){missingPath++;meta.path_status='missing_active_path';continue}
    const path=[],seen=new Set();let nodeId=c.current_node;
    while(nodeId!==null){
     if(!safeId(nodeId)||seen.has(nodeId)||!Object.hasOwn(c.mapping,nodeId)||seen.size>=100000)throw Error('Invalid conversation path');
     seen.add(nodeId);
     const n=c.mapping[nodeId];
     if(!n||typeof n!=='object'||n.id!==nodeId||!Object.hasOwn(n,'parent'))throw Error('Invalid conversation node');
     path.push(n);nodeId=n.parent;
    }
    for(const n of path.reverse()){
     const m=n.message;if(!m)continue;
     const role=m.author?.role;
     if(role==='assistant'){assistantSkipped++;continue}
     if(role!=='user'){otherSkipped++;continue}
     if(m.metadata?.is_visually_hidden_from_conversation===true){hiddenSkipped++;continue}
     if(m.content?.content_type!=='text'||!Array.isArray(m.content.parts)){nonText++;continue}
     if(m.content.parts.some(p=>typeof p!=='string')){nonText++;continue}
     const text=m.content.parts.join('\n');
     if(!text.trim()){nonText++;continue}
     if(!safeId(m.id)||messages.has(id+':'+m.id)||text.length>2000000)throw Error('Invalid or oversized user message');
     messages.add(id+':'+m.id);meta.user_messages++;
     items.push({external_id:'conversation:'+id+':message:'+m.id,title:'ChatGPT user message',item_type:'chatgpt_user_message',canonical_url:null,created_at:iso(m.create_time),text:JSON.stringify({text,conversation_ref:id,message_ref:m.id,parent_ref:n.parent}),origin:'human',authorship:{kind:'unknown',author_ref:null,ai_contribution:'unknown'}});
    }
   }
  }
  this.coverage={scope:'selected_export_files_active_paths_user_text_only',files:this.files.length,conversations:conversations.size,user_messages:items.length,missing_active_path:missingPath,non_text_or_empty_skipped:nonText,assistant_skipped:assistantSkipped,hidden_skipped:hiddenSkipped,other_roles_skipped:otherSkipped,all_history_verified:false,attachments_included:false};
  this.inventory=inventory;
  return {items,complete:missingPath===0&&conversations.size>0,next_cursor:null};
 }
 async fetchDelta(){return this.discover()}
 async fetch(item){return item}
 async normalize(raw,source,now){if(source.provider!=='chatgpt'||source.scope!=='restricted')throw Error('Restricted ChatGPT source required');return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'configured',export_verified:false}}
}
