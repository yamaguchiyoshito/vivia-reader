// VDS 0.4.0 — source 08f6f28d14fdb92550656ed60b111bbdbb8f033d
export const RIPPLE_SPEC = {
  "scope": "interface.contemplative-exploratory",
  "maxHops": 2,
  "maxOrigins": 2,
  "shared": "direct-neighbor-intersection",
  "timingSeconds": {
    "impact": 0.8,
    "directStart": 1.6,
    "directEnd": 3.4,
    "sharedStart": 3.8,
    "sharedEnd": 5,
    "secondaryStart": 4.4,
    "secondaryEnd": 6,
    "residue": 7
  },
  "wave": {
    "frontSpeed": 0.135,
    "packetWidth": 0.18,
    "attenuation": 1.8,
    "phase": 180,
    "fadeStart": 5.7,
    "originDelay": 0.35
  },
  "display": {
    "desktopMax": 10,
    "mobileMax": 6,
    "mobileBreakpoint": 540,
    "historyMax": 12
  },
  "reducedMotion": "immediate-results",
  "history": "view-session"
};
export function buildGraph(pages,connections){
 const byId=new Map(pages.map(p=>[p.id,p]));
 const adjacent=new Map([...byId.keys()].map(id=>[id,new Set()]));
 const outgoing=new Map([...byId.keys()].map(id=>[id,new Set()]));
 let edgeCount=0;
 for(const [from,targets] of Object.entries(connections.edges||{})){
  if(!byId.has(from))continue;
  for(const to of Object.keys(targets)){
   if(!byId.has(to)||from===to||outgoing.get(from).has(to))continue;
   outgoing.get(from).add(to);adjacent.get(from).add(to);adjacent.get(to).add(from);edgeCount++;
  }
 }
 return {byId,adjacent,outgoing,edgeCount,linkedCount:[...adjacent.values()].filter(s=>s.size).length};
}
export function pathsFrom(graph,start,maxHops=RIPPLE_SPEC.maxHops){
 if(!graph.byId.has(start))return new Map();
 const paths=new Map([[start,[start]]]),queue=[start];
 for(let i=0;i<queue.length;i++){
  const id=queue[i],p=paths.get(id);
  if(p.length-1>=maxHops)continue;
  for(const next of graph.adjacent.get(id))if(!paths.has(next)){
   paths.set(next,[...p,next]);queue.push(next);
  }
 }
 return paths;
}
export function planRipple(graph,a,b=null){
 if(!graph.byId.has(a))throw Error("Unknown origin A");
 if(!graph.byId.has(b)||a===b)b=null;
 const pa=pathsFrom(graph,a),pb=b?pathsFrom(graph,b):new Map();
 const ids=new Set([...pa.keys(),...pb.keys()]);ids.delete(a);ids.delete(b);
 const candidates=[...ids].map(id=>{
  const pathA=pa.get(id),pathB=pb.get(id);
  return {id,pathA,pathB,shared:pathA?.length===2&&pathB?.length===2,
   distance:Math.min(pathA?.length??Infinity,pathB?.length??Infinity)-1};
 }).sort((x,y)=>Number(y.shared)-Number(x.shared)||x.distance-y.distance||
  graph.byId.get(x.id).title.localeCompare(graph.byId.get(y.id).title,'ja'));
 return {a,b,candidates,common:candidates.filter(n=>n.shared)};
}
export function formatPath(graph,path){
 if(!path?.length)return '';
 let out=graph.byId.get(path[0]).title;
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],ab=graph.outgoing.get(a).has(b),ba=graph.outgoing.get(b).has(a);
  out+=' '+(ab&&ba?'↔':ab?'→':ba?'←':'?')+' '+graph.byId.get(b).title;
 }
 return out;
}
export function pickPair(graph,previous=[],random=Math.random){
 // Generate pairs through real common neighbors, not semantic similarity.
 const pairs=new Map();
 for(const ns of graph.adjacent.values()){
  const list=[...ns];
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
   const pair=[list[i],list[j]].sort(),key=pair.join(':');
   if(pair.includes(previous[0])&&pair.includes(previous[1]))continue;
   pairs.set(key,pair);
  }
 }
 const pool=[...pairs.values()];
 if(pool.length)return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
 const linked=[...graph.adjacent].filter(([id,s])=>s.size&&id!==previous[0]).map(([id])=>id);
 return [linked[Math.floor(random()*linked.length)]??previous[0]??graph.byId.keys().next().value,null];
}
