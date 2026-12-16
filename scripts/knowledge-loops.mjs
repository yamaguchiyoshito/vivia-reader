// Deterministic loop observation over the public seed snapshot.
// Structural proxy only: a loop here is a directed cycle of "depends on"
// relations, not a verified semantic strange loop.
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const REFERENCE='reference';
export const SPECIALIZATION='specialization';
const LAYERS=[REFERENCE,SPECIALIZATION];
const titleKey=s=>s.normalize('NFKC').replace(/_/g,' ').trim().toLowerCase();

function validatedPages(state){
 if(!Number.isFinite(state?.asOf)||!state.pages||!Object.keys(state.pages).length)throw Error('Invalid/empty seed snapshot');
 const pages=Object.values(state.pages).sort((a,b)=>a.id.localeCompare(b.id));
 const seen=new Set();
 for(const p of pages){
  if(!p.id||typeof p.title!=='string'||!Array.isArray(p.links)||!Number.isFinite(p.created)||seen.has(p.id)||state.pages[p.id]!==p)throw Error('Invalid page record');
  seen.add(p.id);
 }
 return pages;
}

/**
 * Typed "depends on" edges between pages.
 * reference: the source page links to the target page.
 * specialization: the source title properly contains the target title.
 * Titles shared by more than one page never resolve to an arbitrary page.
 * @returns {Map<string,Map<string,Set<string>>>} source id → target id → layers
 */
export function buildLayers(pages,{minTitleLength=2}={}){
 const keys=new Map(pages.map(p=>[p.id,titleKey(p.title)]));
 const byTitle=new Map();
 for(const p of pages){const k=keys.get(p.id);byTitle.set(k,byTitle.has(k)?null:p.id)}
 const unique=[...byTitle].filter(([k,id])=>id!==null&&k.length>=minTitleLength);
 const edges=new Map(pages.map(p=>[p.id,new Map()]));
 const add=(from,to,layer)=>{
  const targets=edges.get(from);
  if(!targets.has(to))targets.set(to,new Set());
  targets.get(to).add(layer);
 };
 for(const p of pages){
  for(const link of p.links){
   const target=byTitle.get(titleKey(link));
   if(target&&target!==p.id)add(p.id,target,REFERENCE);
  }
  const own=keys.get(p.id);
  for(const [k,target] of unique)if(k.length<own.length&&own.includes(k))add(p.id,target,SPECIALIZATION);
 }
 return edges;
}

// Iterative Tarjan; returns components with at least two pages, each sorted.
function knotsOf(ids,edges){
 const index=new Map(),low=new Map(),onStack=new Set(),stack=[],found=[];
 let counter=0;
 for(const root of ids){
  if(index.has(root))continue;
  const work=[[root,[...edges.get(root).keys()].sort(),0]];
  index.set(root,counter);low.set(root,counter++);stack.push(root);onStack.add(root);
  while(work.length){
   const frame=work[work.length-1],[node,targets]=frame;
   if(frame[2]<targets.length){
    const next=targets[frame[2]++];
    if(!index.has(next)){
     index.set(next,counter);low.set(next,counter++);stack.push(next);onStack.add(next);
     work.push([next,[...edges.get(next).keys()].sort(),0]);
    }else if(onStack.has(next))low.set(node,Math.min(low.get(node),index.get(next)));
    continue;
   }
   work.pop();
   if(work.length){const parent=work[work.length-1][0];low.set(parent,Math.min(low.get(parent),low.get(node)))}
   if(low.get(node)!==index.get(node))continue;
   const members=[];
   for(;;){const m=stack.pop();onStack.delete(m);members.push(m);if(m===node)break}
   if(members.length>1)found.push(members.sort());
  }
 }
 return found.sort((a,b)=>b.length-a.length||a[0].localeCompare(b[0]));
}

// Simple cycles inside one knot. Each cycle is reported once, starting at its
// smallest id. Stops when the shared budget is exhausted.
function cyclesIn(members,edges,maxLength,budget){
 const inside=new Set(members),cycles=[];
 for(const start of members){
  const path=[start],onPath=new Set(path);
  const walk=node=>{
   for(const next of [...edges.get(node).keys()].sort()){
    if(budget.left<=0){budget.truncated=true;return}
    if(next===start){cycles.push([...path]);budget.left--;continue}
    if(!inside.has(next)||next<start||onPath.has(next))continue;
    if(path.length>=maxLength){budget.lengthLimited=true;continue}
    path.push(next);onPath.add(next);
    walk(next);
    path.pop();onPath.delete(next);
   }
  };
  walk(start);
 }
 return cycles;
}

/**
 * @param {{asOf:number,pages:Record<string,object>}} state editorial/seed-state.json
 * @param {{maxLength?:number,maxLoops?:number,limit?:number,minTitleLength?:number}} [options]
 *   maxLength: longest cycle in pages; maxLoops: enumeration budget;
 *   limit: loops kept in the output after ranking.
 */
export function findLoops(state,{maxLength=8,maxLoops=5000,limit=40,minTitleLength=2}={}){
 const pages=validatedPages(state),ids=pages.map(p=>p.id),byId=new Map(pages.map(p=>[p.id,p]));
 const edges=buildLayers(pages,{minTitleLength});
 const knots=knotsOf(ids,edges),budget={left:maxLoops,truncated:false,lengthLimited:false};
 const article=id=>({id,title:byId.get(id).title,created:byId.get(id).created});
 const loops=[],knotReports=[];
 knots.forEach((members,knot)=>{
  const cycles=cyclesIn(members,edges,maxLength,budget);
  knotReports.push({id:JSON.stringify(members),articles:members.map(article),loops:cycles.length});
  for(const cycle of cycles){
   const steps=cycle.map((from,i)=>{
    const to=cycle[(i+1)%cycle.length];
    return {from,to,layers:LAYERS.filter(l=>edges.get(from).get(to).has(l)),retroactive:byId.get(to).created>byId.get(from).created};
   });
   // tangled: at least one step exists only outside the link layer, so the
   // loop cannot be closed by following links alone.
   const tangled=steps.some(s=>!s.layers.includes(REFERENCE));
   loops.push({id:JSON.stringify(cycle),kind:tangled?'tangled':'reference',length:cycle.length,knot,articles:cycle.map(article),steps,retroactiveSteps:steps.filter(s=>s.retroactive).length});
  }
 });
 const rank=l=>l.kind==='tangled'?0:1;
 loops.sort((a,b)=>rank(a)-rank(b)||a.length-b.length||a.id.localeCompare(b.id));
 const layerEdges=Object.fromEntries(LAYERS.map(l=>[l,0]));
 for(const targets of edges.values())for(const layers of targets.values())for(const l of layers)layerEdges[l]++;
 return {
  schemaVersion:1,sourceAsOf:state.asOf,source:'editorial/seed-state.json',
  scope:'eligible public source pages; structural proxy, not semantic proof',
  parameters:{maxLength,maxLoops,limit,minTitleLength},
  metrics:{
   articles:pages.length,layerEdges,knots:knots.length,
   knottedArticles:knots.reduce((n,k)=>n+k.length,0),largestKnot:knots[0]?.length??0,
   loops:loops.length,referenceLoops:loops.filter(l=>l.kind==='reference').length,
   tangledLoops:loops.filter(l=>l.kind==='tangled').length,
   enumerationTruncated:budget.truncated,lengthLimited:budget.lengthLimited
  },
  knots:knotReports,loops:loops.slice(0,limit)
 };
}

const readOptional=path=>{try{return readFileSync(path)}catch(e){if(e.code==='ENOENT')return null;throw e}};

/**
 * Atomically writes a derived JSON output only when its bytes would change.
 * For outputs that are a pure function of the source and the implementation,
 * byte equality is the reuse decision; no receipt is kept.
 * @returns {'analyze'|'reuse'}
 */
export function writeDerived(path,value){
 const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');
 if(readOptional(path)?.equals(bytes))return 'reuse';
 mkdirSync(dirname(path),{recursive:true});
 writeFileSync(path+'.tmp',bytes);
 renameSync(path+'.tmp',path);
 return 'analyze';
}

/** @returns {{decision:'analyze'|'reuse',sourceAsOf:number,metrics:object}} */
export function runLoops(input,output){
 const result=findLoops(JSON.parse(readFileSync(input)));
 return {decision:writeDerived(output+'/loops.json',result),sourceAsOf:result.sourceAsOf,metrics:result.metrics};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [input='editorial/seed-state.json',output='gardener']=process.argv.slice(2);
 const result=runLoops(input,output);
 if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'decision='+result.decision+'\n',{flag:'a'});
 console.log('LOOPS_TASK '+JSON.stringify(result));
}
