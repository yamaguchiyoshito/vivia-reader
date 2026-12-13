// Article identity and selection are independent of physical scenery.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
export const between=(range,rng)=>mix(range[0],range[1],rng());
export function seededRandom(seed){
 let s=seed>>>0;
 return ()=>{s=(s+0x6D2B79F5)>>>0;let x=Math.imul(s^(s>>>15),1|s);x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296};
}
export const choose=(items,rng=Math.random)=>items.length?items[Math.min(items.length-1,Math.floor(rng()*items.length))]:null;
export function makeWorld(books,landscape,connections,catalog){
 const byId=new Map(),local=new Set(catalog.map(p=>p.id));
 const ensure=p=>{if(!p?.id||!p.title)return null;let a=byId.get(p.id);if(!a){a={id:p.id,title:p.title,excerpt:'',created:null,tags:[],outgoing:[],incoming:[],hasLocalBody:local.has(p.id)};byId.set(p.id,a)}if(!a.excerpt&&typeof p.excerpt==='string')a.excerpt=p.excerpt.trim();if(Number.isFinite(p.created)&&p.created>0)a.created=p.created;return a};
 books.forEach(ensure);landscape.pages.forEach(ensure);
 for(const tag of landscape.tags??[])for(const i of tag.ids??[]){const a=byId.get(landscape.pages[i]?.id);if(a&&!a.tags.includes(tag.key??tag.name))a.tags.push(tag.key??tag.name)}
 for(const [from,targets] of Object.entries(connections.edges??{})){const a=byId.get(from);if(!a)continue;for(const to of Object.keys(targets)){const b=byId.get(to);if(b&&a!==b){a.outgoing.push(to);b.incoming.push(from)}}}
 const pages=[...byId.values()],visited=new Set();let last=null;
 const old=pages.filter(p=>p.created!==null).sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
 const oldIds=new Set(old.slice(0,Math.ceil(old.length/2)).map(p=>p.id));
 return {pages,byId,oldIds,visited,get last(){return last},mark(id){if(byId.has(id)){visited.add(id);last=id}}};
}
export function related(world,id){const p=world.byId.get(id);return p?new Set([...p.incoming,...p.outgoing]):new Set()}
export function eligible(world,excluded=[]){const skip=new Set(excluded);const pool=world.pages.filter(p=>!skip.has(p.id));return pool.length?pool:world.pages}
export function sampleWalk(world,previous,excluded,rng=Math.random){
 const pool=eligible(world,excluded),r=rng(),links=related(world,previous),tags=new Set(world.byId.get(previous)?.tags??[]);
 const candidates=r<.5?pool.filter(p=>links.has(p.id)):r<.7?pool.filter(p=>p.tags.some(t=>tags.has(t))):pool;
 return choose(candidates.length?candidates:pool,rng);
}
export function sampleBottle(world,excluded,rng=Math.random){
 const pool=eligible(world,excluded),r=rng(),links=related(world,world.last);
 const candidates=r<.4?pool:r<.7?pool.filter(p=>world.oldIds.has(p.id)):r<.9?pool.filter(p=>!world.visited.has(p.id)):pool.filter(p=>links.has(p.id));
 return choose(candidates.length?candidates:pool,rng);
}
