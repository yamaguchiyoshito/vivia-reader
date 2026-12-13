import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ChatGPTExportAdapter} from '../pie/adapters/chatgpt-export.mjs';
import {auditChatGPTExport} from '../pie/core/chatgpt-export-audit.mjs';
import {runChatGPTExportAudit} from '../pie/core/audit-chatgpt-export.mjs';
const at='2020-01-01T15:12:34.000Z',timestamp=Date.parse(at)/1000;
function conversation(id,body,{time=timestamp,role='user',missing=false}={}){
 const node={id:'node-'+id,parent:null,message:{id:'message-'+id,author:{role},create_time:time,content:{content_type:'text',parts:[body]}}};
 return {id,title:'Synthetic conversation '+id,create_time:time,update_time:time,current_node:missing?null:node.id,mapping:{[node.id]:node}};
}
const excerpt=(id,body,precision='timestamp',date=at)=>({id,provider:'chatgpt',title:'Untrusted title hint',source_date:date,precision,excerpt:body});
const pilot=(evidence)=>({schema_version:1,privacy:'private',package_type:'pie-reviewed-pilot',source_report:{evidence}});
const data=[conversation('one','synthetic exact phrase and suffix'),conversation('two','synthetic same day other phrase',{time:timestamp+10}),conversation('three','synthetic exact phrase',{time:timestamp+86400}),conversation('repeat','repeat cue repeat cue'),conversation('assistant','synthetic exact phrase',{role:'assistant'}),conversation('missing','not accessible',{missing:true})];
function root(t){const p=mkdtempSync(join(tmpdir(),'pie-chat-audit-'));t.after(()=>rmSync(p,{recursive:true,force:true}));return p}
async function audited(t,records=data){
 const dir=root(t),a=new ChatGPTExportAdapter({root:dir,files:['conversations.json'],read:async()=>records});
 const {items}=await a.discover();return {items,inventory:a.inventory,coverage:a.coverage};
}
test('exact native IDs and UTF-16 spans; day and second precision; ambiguity never promoted',async t=>{
 const input=await audited(t),report=auditChatGPTExport({...input,pilot:pilot([
  excerpt('unique','exact phrase'),excerpt('day','other phrase','day','2020-01-01T15:00:00.000Z'),
  excerpt('repeat','repeat cue'),excerpt('missing','nonexistent'),excerpt('wrong-date','exact phrase','timestamp','2019-01-01T00:00:00.000Z')
 ])});
 assert.equal(report.coverage.conversations,6);assert.equal(report.inventory.find(c=>c.conversation_ref==='missing').path_status,'missing_active_path');
 assert.equal(report.counts.matched_unique,2);assert.equal(report.counts.ambiguous,1);assert.equal(report.counts.not_found,2);
 assert.equal(report.matches[0].matches[0].conversation_ref,'one');assert.equal(report.matches[0].matches[0].message_ref,'message-one');assert.equal(report.matches[0].matches[0].utf16_start,10);
 assert.equal(report.matches[2].match_count,2);assert.equal(report.counts.matched_distinct_native_conversations,2);
 assert.ok(!JSON.stringify(report).includes('synthetic exact phrase and suffix'));
});
test('conversation-level samples are deterministic, disjoint and avoid prior matches in holdout',async t=>{
 const records=Array.from({length:400},(_,i)=>conversation('id-'+i,'synthetic message '+i,{time:timestamp+i*86400}));
 const args={...await audited(t,records),pilot:pilot([excerpt('known','synthetic message 0')])};
 const a=auditChatGPTExport(args),b=auditChatGPTExport({...args,inventory:[...args.inventory].reverse(),items:[...args.items].reverse()});
 assert.deepEqual(a,b);assert.equal(a.sample.holdout.length,50);assert.equal(a.sample.calibration.length,1);assert.equal(a.sample.discovery.length,299);
 assert.equal(new Set([...a.sample.holdout,...a.sample.calibration,...a.sample.discovery]).size,350);
 assert.ok(!a.sample.holdout.includes('id-0'));assert.ok(!a.sample.discovery.includes('id-0'));
});
test('explicit local report is private and replay stable; no source mutation or production import',async t=>{
 const dir=root(t),exportPath=join(dir,'conversations.json'),pilotPath=join(dir,'pilot.json');
 writeFileSync(exportPath,JSON.stringify(data),{mode:0o600});
 writeFileSync(pilotPath,JSON.stringify(pilot([excerpt('unique','exact phrase')])),{mode:0o600});
 const options={pilotFile:'pilot.json',exportFiles:['conversations.json']};
 const a=await runChatGPTExportAudit(dir,options),b=await runChatGPTExportAudit(dir,options);assert.deepEqual(a,b);
 const path=join(dir,a.report_file);assert.equal(statSync(path).mode&0o777,0o600);
 assert.equal(JSON.parse(readFileSync(path,'utf8')).counts.matched_unique,1);
 assert.equal(readFileSync(exportPath,'utf8'),JSON.stringify(data));
 await assert.rejects(()=>runChatGPTExportAudit(dir,{...options,pilotFile:'../pilot.json'}));
});
