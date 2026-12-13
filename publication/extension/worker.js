// Extension owns navigation; the existing UserScript must not be used concurrently.
import {compile,classify,knownAliases,isVivia,manifestURL} from './policy.mjs';
const alarm='observatory-queue',key='publisherState',enabledKey='publisherEnabled';
let busy=false;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const initial=()=>({enabled:false,pending:null,completed:{},error:null,lastCheck:null});
async function state(){const v=await chrome.storage.local.get([key,enabledKey]);return {...(v[key]??initial()),enabled:v[enabledKey]===true}}
async function save(s){const {enabled,...record}=s;await chrome.storage.local.set({[key]:record})}
async function enable(v){await chrome.storage.local.set({[enabledKey]:v})}
async function get(url,credentials='omit'){
 return fetch(url,{credentials,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
}
async function page(title){
 const r=await get('https://scrapbox.io/api/pages/v2/vivia/'+encodeURIComponent(title),'include');
 if(r.status===404)return null;
 if(!r.ok)throw Error('Cosense HTTP '+r.status);
 return r.json();
}
async function verify(e){
 for(let i=0;i<8;i++){
  const s=classify(e,await page(e.title));
  if(s==='VERIFIED'||s==='CONFLICT')return s;
  await sleep(1000);
 }
 return 'UNKNOWN';
}
async function run(){
 if(busy)return;busy=true;
 try{
  let s=await state();
  if(!s.enabled)return;
  const r=await get(manifestURL);
  if(!r.ok)throw Error('Manifest HTTP '+r.status);
  const entries=compile(await r.json());
  if(s.pending){
   const e=entries.find(x=>x.id===s.pending.id);
   if(!e||e.body!==s.pending.body||e.title!==s.pending.title)throw Error('Pending payload changed');
   if(await verify(e)!=='VERIFIED')throw Error('Uncertain prior publication: '+e.id);
   s.completed[e.id]={title:e.title,body:e.body,at:new Date().toISOString()};
   s.pending=null;await save(s);
  }
  const tabs=await chrome.tabs.query({url:'https://scrapbox.io/vivia/*'});
  if(!tabs.some(t=>isVivia(t.url)))return;
  for(const e of entries){
   if(!(await state()).enabled)return;
   if(knownAliases[e.id])continue; // manual legacy publication; never automatically create under another title
   if(s.completed[e.id]){
    if(s.completed[e.id].body!==e.body||s.completed[e.id].title!==e.title)throw Error('Completed payload changed: '+e.id);
    continue;
   }
   const status=classify(e,await page(e.title));
   if(status==='VERIFIED'){s.completed[e.id]={title:e.title,body:e.body,at:new Date().toISOString()};await save(s);continue}
   if(status!=='READY')throw Error(e.id+': '+status);
   const img=await get(e.figure);
   if(!img.ok||!/^\s*<svg[\s>]/.test(await img.text()))throw Error('Figure unavailable: '+e.id);
   if(classify(e,await page(e.title))!=='READY')throw Error('Page changed: '+e.id);
   if(!(await state()).enabled)return;
   s.pending={id:e.id,title:e.title,body:e.body,at:new Date().toISOString()};
   await save(s); // durable intent before navigation; never blindly retry
   if(!(await state()).enabled){s.pending=null;await save(s);return}
   const tab=await chrome.tabs.create({url:e.url,active:false});
   s.pending.tabId=tab.id;await save(s);
   // Yield across service-worker suspension. Subsequent alarm reconciles before any further writes.
   return;
  }
  s.lastCheck=new Date().toISOString();await save(s);
 }catch(err){
  const s=await state();await enable(false);s.error=String(err.message);await save(s);
  await chrome.action.setBadgeText({text:'!'});
 }finally{busy=false}
}
chrome.alarms.onAlarm.addListener(a=>{if(a.name===alarm)void run()});
chrome.runtime.onInstalled.addListener(()=>{void chrome.alarms.create(alarm,{periodInMinutes:5})});
chrome.runtime.onStartup.addListener(()=>{void chrome.alarms.create(alarm,{periodInMinutes:5})});
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('popup.html'))return;
 (async()=>{
  if(m.type==='status')return state();
  if(m.type==='stop'){const s=await state();await enable(false);return state()}
  if(m.type==='start'){
   if(busy)throw Error('Publisher busy');
   const s=await state();s.error=null;await save(s);await enable(true);s.enabled=true;
   await chrome.action.setBadgeText({text:''});void run();return s;
  }
  throw Error('Unknown request');
 })().then(x=>reply({ok:true,state:x}),e=>reply({ok:false,error:e.message}));
 return true;
});
