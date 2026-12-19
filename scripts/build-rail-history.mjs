// Summaries of the rail (data/railway.json) for its recorded history.
// The link rules repeat those of the Reader's rail view, which draws the same
// index: system titles are no stations, a link reaches the page with exactly
// that title, else the only page whose normalized title matches.
export const RAIL_HISTORY_VERSION=1;
const system=/^(ymgc|settings|new|custom-scripts)$|\.icon$/i;
const norm=title=>title.replace(/_/g,' ').normalize('NFKC').trim().toLowerCase();
const byTitle=(a,b)=>a.localeCompare(b,'ja');

// {stations: Map(id -> {title, near:Set(id)}), networks: [{hub, ids:Set, sections}]}
export function railGraph(rail){
  const stations=new Map(),exact=new Map(),fold=new Map();
  for(const page of rail){
    if(!page.title||stations.has(page.id)||system.test(page.title))continue;
    stations.set(page.id,{title:page.title,links:page.links,near:new Set()});
    const key=norm(page.title);exact.set(page.title,page.id);fold.set(key,fold.has(key)?null:page.id);
  }
  for(const [id,station] of stations)for(const link of station.links){
    const other=exact.get(link)??fold.get(norm(link));
    if(other==null||other===id)continue;
    station.near.add(other);stations.get(other).near.add(id);
  }
  const networks=[],seen=new Set();
  for(const [id,station] of stations){
    if(seen.has(id)||!station.near.size)continue;
    const ids=[id];seen.add(id);
    for(const member of ids)for(const next of stations.get(member).near)if(!seen.has(next)){seen.add(next);ids.push(next)}
    // A network is called by its busiest station, as an unnamed network is on the rail.
    const hub=ids.map(member=>stations.get(member)).sort((a,b)=>b.near.size-a.near.size||byTitle(a.title,b.title))[0].title;
    networks.push({hub,ids:new Set(ids),sections:ids.reduce((sum,member)=>sum+stations.get(member).near.size,0)/2});
  }
  networks.sort((a,b)=>b.ids.size-a.ids.size||byTitle(a.hub,b.hub));
  return {stations,networks};
}

const sections=graph=>{
  const all=new Map();
  for(const [id,station] of graph.stations)for(const other of station.near)if(id<other)all.set(id+' '+other,[station.title,graph.stations.get(other).title].sort(byTitle));
  return all;
};
const pairs=list=>list.sort((a,b)=>byTitle(a[0],b[0])||byTitle(a[1],b[1]));

// What happened between two versions of the index, in station and network names.
export function railChange(before,after){
  const was=railGraph(before),now=railGraph(after),old=sections(was),current=sections(now);
  const home=graph=>new Map(graph.networks.flatMap(network=>[...network.ids].map(id=>[id,network])));
  const from=home(was),to=home(now);
  const reached=(network,other)=>[...new Set([...network.ids].map(id=>other.get(id)).filter(Boolean))];
  const names=list=>list.map(network=>network.hub).sort(byTitle);
  const change={opened:pairs([...current].filter(([key])=>!old.has(key)).map(([,pair])=>pair)),
    closed:pairs([...old].filter(([key])=>!current.has(key)).map(([,pair])=>pair)),founded:[],merged:[],split:[],dissolved:[]};
  for(const network of now.networks){
    const sources=reached(network,from);
    if(!sources.length)change.founded.push(network.hub);
    else if(sources.length>1)change.merged.push({into:network.hub,from:names(sources)});
  }
  for(const network of was.networks){
    const targets=reached(network,to);
    if(!targets.length)change.dissolved.push(network.hub);
    else if(targets.length>1)change.split.push({from:network.hub,into:names(targets)});
  }
  return change;
}

// One row per record: totals and every network as [busiest station, stations, sections].
export function railSummary(rail,asOf,previous=null){
  const graph=railGraph(rail);
  return {asOf,stations:graph.stations.size,connected:graph.networks.reduce((sum,network)=>sum+network.ids.size,0),
    sections:graph.networks.reduce((sum,network)=>sum+network.sections,0),
    networks:graph.networks.map(network=>[network.hub,network.ids.size,network.sections]),
    change:previous?railChange(previous,rail):null};
}

const structure=entry=>JSON.stringify([entry.stations,entry.sections,entry.networks]);
export function appendRailHistory(history,entry){
  if(history?.schemaVersion!==RAIL_HISTORY_VERSION||!Array.isArray(history.entries))throw Error('Invalid rail history');
  const last=history.entries.at(-1);
  if(last&&structure(last)===structure(entry)&&!entry.change?.opened.length&&!entry.change?.closed.length)return history;
  if(last&&last.asOf>=entry.asOf)throw Error('Rail history must advance in time');
  return {...history,entries:[...history.entries,entry]};
}
