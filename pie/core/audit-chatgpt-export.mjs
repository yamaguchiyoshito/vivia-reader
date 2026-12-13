// Local B07 audit of explicitly selected export JSON and prior reviewed pilot.
// Writes a permission-0600 private report only; no network or production import.
import {join,basename,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {statSync,writeFileSync} from 'node:fs';
import {ChatGPTExportAdapter} from '../adapters/chatgpt-export.mjs';
import {privateDirectory,readSecure} from './private-store.mjs';
import {hash,canonical} from './graph-evidence.mjs';
import {auditChatGPTExport} from './chatgpt-export-audit.mjs';
const safeFile=x=>typeof x==='string'&&basename(x)===x&&/^[A-Za-z0-9_-]+\.json$/.test(x);
export async function runChatGPTExportAudit(dir,{pilotFile,exportFiles,maxFileBytes=128*1024*1024}){
 const root=privateDirectory(dir);
 if(!safeFile(pilotFile)||!Array.isArray(exportFiles)||!exportFiles.length||exportFiles.includes(pilotFile))throw Error('Select separate private pilot and export JSON files');
 const read=p=>{if(statSync(p).size>maxFileBytes)throw Error('Selected JSON exceeds local size limit');return readSecure(p)};
 const pilotRaw=read(join(root,pilotFile)),manifest=[];
 const adapter=new ChatGPTExportAdapter({root,files:exportFiles,maxFileBytes,read:p=>{
  const raw=read(p);manifest.push({file:basename(p),sha256:hash(raw)});return JSON.parse(raw);
 }});
 const {items}=await adapter.discover();
 const report={...auditChatGPTExport({items,inventory:adapter.inventory,coverage:adapter.coverage,pilot:JSON.parse(pilotRaw)}),input_manifest:{pilot:{file:pilotFile,sha256:hash(pilotRaw)},exports:manifest}};
 const filename='chatgpt-audit-'+hash(canonical(report))+'.json',path=join(root,filename),body=JSON.stringify(report,null,2)+'\n';
 try{writeFileSync(path,body,{flag:'wx',mode:0o600})}catch(e){if(e.code!=='EEXIST'||readSecure(path)!==body)throw Error('Cannot write private audit report')}
 return {report_file:filename,coverage:report.coverage,counts:report.counts,sample:{calibration:report.sample.calibration.length,discovery:report.sample.discovery.length,holdout:report.sample.holdout.length}};
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length<6||args[0]!=='--store-dir'||args[2]!=='--pilot'||args[4]!=='--export')throw Error('Usage: node pie/core/audit-chatgpt-export.mjs --store-dir /private/path --pilot reviewed-pilot.json --export conversations.json [more.json]');
 console.log(JSON.stringify(await runChatGPTExportAudit(args[1],{pilotFile:args[3],exportFiles:args.slice(5)}),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(()=>{console.error('PIE export audit failed. Verify selected official JSON format, file permissions, and pilot package. No source data was logged.');process.exitCode=1});
