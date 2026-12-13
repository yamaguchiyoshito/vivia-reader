// Deliberately limited validator for the keywords used by contracts.schema.json.
// Reject unsupported keywords so schema changes cannot silently weaken checks.
import {readFileSync} from 'node:fs';
const defs=JSON.parse(readFileSync(new URL('../schemas/contracts.schema.json',import.meta.url),'utf8')).$defs;
const supported=new Set(['type','properties','required','additionalProperties','enum','const','pattern','minLength','minItems','uniqueItems','items','minimum','maximum','format']);
function check(v,s){
 for(const k of Object.keys(s))if(!supported.has(k))throw Error('Unsupported schema keyword: '+k);
 if('const'in s&&v!==s.const)return false;
 if(s.enum&&!s.enum.includes(v))return false;
 const type=v===null?'null':Array.isArray(v)?'array':typeof v;
 if(s.type&&!(Array.isArray(s.type)?s.type:[s.type]).includes(type))return false;
 if(type==='string'){
  if(s.minLength!==undefined&&v.length<s.minLength)return false;
  if(s.pattern&&!new RegExp(s.pattern).test(v))return false;
  if(s.format&&s.format!=='date-time')throw Error('Unsupported format');
  if(s.format==='date-time'&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v))))return false;
 }
 if(type==='number'&&(!Number.isFinite(v)||(s.minimum!==undefined&&v<s.minimum)||(s.maximum!==undefined&&v>s.maximum)))return false;
 if(type==='array'){
  if(s.minItems!==undefined&&v.length<s.minItems)return false;
  if(s.uniqueItems&&new Set(v.map(x=>JSON.stringify(x))).size!==v.length)return false;
  if(s.items&&!v.every(x=>check(x,s.items)))return false;
 }
 if(type==='object'){
  if((s.required??[]).some(k=>!Object.hasOwn(v,k)))return false;
  for(const k of Object.keys(v)){
   if(!Object.hasOwn(s.properties??{},k)){if(s.additionalProperties===false)return false;continue}
   if(!check(v[k],s.properties[k]))return false;
  }
 }
 return true;
}
export function validateContract(name,value){if(!Object.hasOwn(defs,name))throw Error('Unknown contract');return check(value,defs[name])}
