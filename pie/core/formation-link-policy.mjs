// Explicit local semantic bridges, not automatic mental-state or causal inference.
import {AXES} from './formation-signals.mjs';
import {canonical,hash} from './graph-evidence.mjs';
const roles=Object.freeze({
 purpose:[['object','objective'],['question','objective'],['value','objective'],['context','objective']],
 approach:[['object','method'],['question','method'],['context','method'],['objective','method']],
 execution:[['method','commitment'],['objective','commitment'],['context','commitment']],
 objective_evolution:[['objective','objective']],
 method_continuity:[['method','method']],
 context_transfer:[['context','context']]
});
export const LINK_VERSION='pie-semantic-temporal-linking-v1';
export const digest=x=>hash(canonical(x));
export const equal=(a,b)=>canonical(a)===canonical(b);
export const sorted=xs=>[...new Set(xs)].sort();
export const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
export const strict=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export const text=(x,max)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
export const localKey=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,79}$/.test(x);
export const signalRef=x=>typeof x==='string'&&/^fs_[a-f0-9]{64}$/.test(x);
export const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export const signalKey=s=>s.axis+':'+s.key;
export const DAY_MS=86400000;
export const utcDay=t=>Math.floor(t/DAY_MS);
function typedKey(x){return typeof x==='string'&&x.split(':').length===2&&AXES.includes(x.split(':')[0])&&localKey(x.split(':')[1])}
export function allowedRelation(kind,from,to){
 if(!Object.hasOwn(roles,kind)||!typedKey(from)||!typedKey(to)||from===to)return false;
 const a=from.split(':')[0],b=to.split(':')[0];
 return roles[kind].some(([x,y])=>x===a&&y===b||x===b&&y===a);
}
export function compileLinkRules(input){
 if(!strict(input,['schema_version','scopes'])||input.schema_version!==1||!Array.isArray(input.scopes)||input.scopes.length>200)throw Error('Invalid temporal link rules');
 const ids=new Set();let total=0;
 const scopes=input.scopes.map(s=>{
  if(!strict(s,['key','label','bridges'])||!localKey(s.key)||!text(s.label,240)||ids.has(s.key)||!Array.isArray(s.bridges)||s.bridges.length>100)throw Error('Invalid link scope');
  ids.add(s.key);const bridgeIds=new Set();
  const bridges=s.bridges.map(b=>{
   if(!strict(b,['key','kind','from_key','to_key','max_gap_days','rationale'])||!localKey(b.key)||bridgeIds.has(b.key)||!allowedRelation(b.kind,b.from_key,b.to_key)||!Number.isSafeInteger(b.max_gap_days)||b.max_gap_days<1||b.max_gap_days>36500||!text(b.rationale,2000))throw Error('Invalid semantic bridge');
   bridgeIds.add(b.key);if(++total>500)throw Error('Semantic bridge capacity exceeded');
   return structuredClone(b);
  }).sort((a,b)=>a.key.localeCompare(b.key,'en'));
  return {key:s.key,label:s.label,bridges};
 }).sort((a,b)=>a.key.localeCompare(b.key,'en'));
 return {schema_version:1,scopes};
}
export function compileLinkProposals(input,scopes,asOf){
 if(input===null)return null;
 if(!strict(input,['schema_version','producer','proposed_at','links'])||input.schema_version!==1||!strict(input.producer,['name','model_version','prompt_version'])||!Object.values(input.producer).every(x=>text(x,240))||!iso(input.proposed_at)||input.proposed_at>asOf||!Array.isArray(input.links)||input.links.length>10000)throw Error('Invalid local temporal link proposals');
 const scopeKeys=new Set(scopes.map(s=>s.key)),ids=new Set();
 const links=input.links.map(p=>{
  if(!strict(p,['scope_key','kind','from_signal_ref','to_signal_ref','explanation'])||!scopeKeys.has(p.scope_key)||!Object.hasOwn(roles,p.kind)||!signalRef(p.from_signal_ref)||!signalRef(p.to_signal_ref)||p.from_signal_ref===p.to_signal_ref||!text(p.explanation,4000))throw Error('Invalid temporal link proposal');
  const id=canonical([p.scope_key,p.kind,p.from_signal_ref,p.to_signal_ref]);if(ids.has(id))throw Error('Duplicate temporal link proposal');ids.add(id);
  return structuredClone(p);
 }).sort((a,b)=>canonical(a).localeCompare(canonical(b),'en'));
 return {...structuredClone(input),links};
}
