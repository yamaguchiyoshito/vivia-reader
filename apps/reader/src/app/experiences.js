// Canonical experience registry. Safe to import from Node: browser work starts at mount.
// It gathers what each pack declares (../packs/) and answers questions about the whole.
import {ExperienceModuleError,loadModule,TOOL_PACK,LOOK_COLORS} from '../packs/plans.js';
import tools from '../packs/tools.js';
import nature from '../packs/nature.js';
import city from '../packs/city.js';
import otherworld from '../packs/otherworld.js';
import traces from '../packs/traces.js';
import matter from '../packs/matter.js';
export {ExperienceModuleError,TOOL_PACK,LOOK_COLORS};
export function retryFor(entry,error){
  // Failed ESM evaluation/import is cached by the document. Network data errors
  // can be retried in place, but module errors require a fresh navigation.
  return entry.retry==='remount'&&error instanceof ExperienceModuleError?'replace':entry.retry;
}
const freeze=Object.freeze;
// The tab row: the first tools, every pack in turn, the last tools.
export const EXPERIENCES=freeze([...tools.first,...nature.screens,...city.screens,...otherworld.screens,...traces.screens,...matter.screens,...tools.last]);
const byId=new Map(EXPERIENCES.map(entry=>[entry.id,entry]));
export const DEFAULT_EXPERIENCE='shidoku';

// The packs in the order of the switch. Each one declares itself in ../packs/<id>.js.
export const PACKS=freeze([nature,city,otherworld,traces,matter]);
const packById=new Map(PACKS.map(entry=>[entry.id,entry]));
export const DEFAULT_PACK=PACKS[0].id;
export function normalizePack(value){return packById.has(value)?value:DEFAULT_PACK}
export function ownedPacks(added){
  const extra=new Set(Array.isArray(added)?added:[]);
  return PACKS.filter(entry=>entry.included||extra.has(entry.id)).map(entry=>entry.id);
}
// A tool is shown inside whichever pack the reader is in.
export function packFor(entry,current){return entry.pack===TOOL_PACK?normalizePack(current):entry.pack}
export function packScreens(id){return EXPERIENCES.filter(entry=>entry.pack===id)}
export function packCounts(id){
  const screens=packScreens(id);
  return {day:screens.filter(e=>e.environment!=='night').length,night:screens.filter(e=>e.environment!=='day').length};
}
// The switch lists the packs side by side while they fit; past that it shows the current one
// alone and the shelf is where a pack is chosen.
export function packSwitchCollapsed(count,narrow){return count>(narrow?3:5)}

export function normalizeEnvironment(value){return value==='night'?'night':'day'}
export function normalizeAppearance(value){return value==='light'||value==='dark'?value:'auto'}
export function appearanceFor(environment,preference){return normalizeAppearance(preference)==='auto'?(environment==='night'?'dark':'light'):preference}
export function environmentFor(entry,preferred){
  return entry.environment==='shared'?normalizeEnvironment(preferred):entry.environment;
}
const opensIn=(entry,mode)=>entry.environment==='shared'||entry.environment===mode;
export function experiencesFor(environment,current){
  const mode=normalizeEnvironment(environment),place=normalizePack(current);
  return EXPERIENCES.filter(e=>opensIn(e,mode)&&(e.pack===TOOL_PACK||e.pack===place));
}
// Where a pack opens: the screen last seen there at this time of day, else its default.
export function packDestination(id,environment,last={}){
  const place=normalizePack(id),mode=normalizeEnvironment(environment);
  const remembered=byId.get(last[place]?.[mode]);
  return remembered&&remembered.pack===place&&opensIn(remembered,mode)?remembered.id:packById.get(place).defaults[mode];
}
// Day and night change inside the pack the reader is in.
export function switchDestination(entry,target,last={},current){
  const mode=normalizeEnvironment(target);
  if(opensIn(entry,mode))return entry.id;
  return packDestination(packFor(entry,current),mode,last);
}

export function resolveRoute(hash){
  const requested=hash.startsWith('#')?hash.slice(1):hash;
  const alias=requested==='bottle'?'shoreline':null;
  const resumeId=/^shidoku\/([a-f0-9]{24})$/.exec(requested)?.[1];
  return {entry:byId.get(alias??requested)??byId.get(DEFAULT_EXPERIENCE),resumeId,alias};
}

export function createModelMemo(){
  const models=new Map();
  return (id,load)=>{
    if(!models.has(id)){
      const pending=Promise.resolve().then(load).catch(error=>{models.delete(id);throw error});
      models.set(id,pending);
    }
    return models.get(id);
  };
}
export async function mountExperience(entry,panel,signal,resumeId,context){
  if(signal.aborted)return;
  const [module,data]=await Promise.all([loadModule(()=>entry.load(context)),entry.data.load(context,signal)]);
  if(signal.aborted)return;
  return entry.mount(module,panel,data,{...context,signal,resumeId});
}
