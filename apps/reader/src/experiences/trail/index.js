import {action, el, frame, iconButton, normalize, routeArticlePreview, shufflePath} from '../../data/relations.js?v=r04d2b2';
import {sourceURL as url} from '../../data/articles.js?v=r04c1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

function buildProjectGraph(records) {
  const nodes=[], edges=[], exact=new Map(), folded=new Map(), seenIds=new Set();
  for(const page of records){
    if(seenIds.has(page.id))continue;
    seenIds.add(page.id);
    const node={id:page.id,title:page.title,links:page.links,near:new Set(),index:nodes.length};
    nodes.push(node); exact.set(node.title,node);
    const key=normalize(node.title); folded.set(key,folded.has(key)?null:node);
  }
  for(const from of nodes){
    for(const title of from.links){
      const to=exact.get(title)||folded.get(normalize(title));
      if(!to||to===from||from.near.has(to))continue;
      from.near.add(to); to.near.add(from); edges.push([from,to]);
    }
    delete from.links;
  }
  const ranked=nodes.slice().sort((a,b)=>b.near.size-a.near.size||a.title.localeCompare(b.title,'ja'));
  const unseen=new Set(ranked), groups=[], singles=[];
  for(const first of ranked){
    if(!unseen.delete(first))continue;
    if(!first.near.size){singles.push(first);continue;}
    const members=[first];
    for(let i=0;i<members.length;i++)for(const next of members[i].near)if(unseen.delete(next))members.push(next);
    groups.push({label:first.title,nodes:members});
  }
  groups.sort((a,b)=>b.nodes.length-a.nodes.length);
  if(singles.length)groups.push({label:'孤立ページ',nodes:singles,isolated:true});
  return {groups, edges};
}

function shortestRoute(start,end){
  const parent=new Map([[start,null]]), queue=[start];
  for(let i=0;i<queue.length&&!parent.has(end);i++){
    for(const next of queue[i].near){
      if(parent.has(next))continue;
      parent.set(next,queue[i]);queue.push(next);
      if(next===end)break;
    }
  }
  if(!parent.has(end))return [];
  const path=[];
  for(let node=end;node;node=parent.get(node))path.push(node);
  return path.reverse();
}
function routePages(graph){
  const sections=[];
  const locations=new Map();
  const brevity=(a,b)=>a.title.length-b.title.length||a.title.localeCompare(b.title,'ja');
  for(const group of graph.groups){
    if(group.isolated||group.nodes.length<2)continue;
    let nodes=group.nodes.slice().sort(brevity);
    // Open each component on a two-link route whenever one exists.
    const first=nodes.find(node=>node.near.size<nodes.length-1);
    if(first){
      const ends=new Set();
      for(const via of first.near)for(const end of via.near)if(end!==first&&!first.near.has(end))ends.add(end);
      const second=[...ends].sort(brevity)[0];
      if(second)nodes=[first,second,...nodes.filter(node=>node!==first&&node!==second)];
    }
    const section={nodes,count:nodes.length*(nodes.length-1)/2};
    nodes.forEach((node,i)=>locations.set(node.id,{section,i}));
    sections.push(section);
  }
  const total=sections.reduce((sum,section)=>sum+section.count,0);
  const maxRound=sections.reduce((max,section)=>Math.max(max,section.count),0);
  // Each round contributes one pair per component with pages left.
  const before=round=>sections.reduce((sum,section)=>sum+Math.min(round,section.count),0);
  function pairAt(index){
    let low=0,high=maxRound;
    while(low+1<high){
      const mid=Math.floor((low+high)/2);
      if(before(mid)<=index)low=mid;else high=mid;
    }
    let skip=index-before(low);
    for(const {nodes,count} of sections){
      if(count<=low)continue;
      if(skip>0){skip--;continue;}
      // Circle offsets enumerate each unordered pair once, including an even circle's diagonals.
      const i=low%nodes.length, offset=1+Math.floor(low/nodes.length);
      return [nodes[i],nodes[(i+offset)%nodes.length]];
    }
  }
  function position(ids){
    if(!Array.isArray(ids)||ids.length!==2||ids[0]===ids[1])return 0;
    const a=locations.get(ids[0]), b=locations.get(ids[1]);
    if(!a||a.section!==b?.section)return 0;
    const n=a.section.nodes.length;
    let i=a.i, distance=(b.i-i+n)%n;
    if(distance>n/2||(distance===n/2&&i>b.i)){i=b.i;distance=n-distance;}
    const round=(distance-1)*n+i;
    let index=before(round);
    for(const section of sections){
      if(section===a.section)break;
      if(section.count>round)index++;
    }
    return index;
  }
  return {total,pairAt,position};
}

const routeCss=`
/* View head: the tab names the view; the view shows one quiet row. */
.view-heading{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
/* Sheet: the same paper as the other day views. relations.js is pinned, so its lighter sheet is replaced here. */
:host{--vv-paper:var(--vivia-ui-sheet,#F5F5ED);--vv-field:var(--vv-bg,#E9EEE3);padding-top:var(--vv-head-inset,8px);background:var(--vv-paper);border-radius:var(--vds-interface-radius-panel,16px)}
.view-heading{margin-inline:var(--vv-padding)}
.view-heading h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.view-heading span{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
  .route{box-sizing:border-box;width:100%;max-width:100%;margin:0 auto;padding:16px var(--vv-padding) 24px;background:var(--vv-paper);overflow-wrap:anywhere}
  .route [hidden]{display:none!important}
  .route-map{isolation:isolate;background-color:var(--vv-field);background-image:radial-gradient(color-mix(in srgb,var(--vv-accent) 15%,transparent) .8px,transparent .8px);background-size:12px 12px;border:1px solid var(--vv-rule);border-radius:var(--vds-interface-radius-panel,16px)}
  .route-tools,.route-ehead{display:flex;align-items:center;justify-content:space-between;gap:8px 16px;flex-wrap:wrap}
  .route-tools{padding:14px 18px}.route small{color:var(--vv-subtle);font:12px/1.5 var(--vv-sans)}.route-tools small{background:var(--vv-field)}
  .route-stops{display:grid;grid-template-columns:repeat(var(--stops),minmax(0,1fr));list-style:none;margin:12px 0 24px;padding:0 20px}
  .route-stop{display:grid;grid-template-rows:18px 26px auto;justify-items:center;align-items:center;align-content:start;position:relative;gap:6px;text-align:center;min-width:0}
  .route-stop::before,.route-stop::after{position:absolute;content:"";width:50%;inset:36px auto auto 0;border-top:2px solid var(--vv-accent);z-index:-1}
  .route-stop::after{left:50%}.route-stop:first-child::before,.route-stop:last-child::after{display:none}
  .route-dot{box-sizing:border-box;width:17px;height:17px;display:block;border-radius:50%;background:var(--vv-field);border:2px solid var(--vv-accent)}
  .route-stop:first-child i,.route-stop:last-child i{background:var(--vv-accent);border:3px solid var(--vv-field);outline:1.5px solid var(--vv-accent)}
  .route-stop strong{font:600 clamp(17px,2.2vw,25px)/1.4 var(--vv-serif);margin-inline:6px;color:var(--vv-ink)}
  .route-stop .route-title{padding:2px 4px;margin:-2px 0;font:inherit;line-height:inherit;color:inherit;background:transparent;border:0;border-radius:var(--vds-interface-radius-input,8px);text-decoration:underline;text-decoration-color:var(--vv-rule);text-underline-offset:.18em;overflow-wrap:anywhere}
  .route-stop .route-title:hover,.route-stop .route-title[aria-expanded=true]{color:var(--vv-accent);text-decoration-color:currentColor}
  .route-pager{display:flex;gap:12px;align-items:center}.route-pager small{font-variant-numeric:tabular-nums}
  .route-pager button{min-width:64px;min-height:36px}
  .route-pager{flex-wrap:wrap;max-width:100%}
  .route-pager .route-shuffle{display:inline-grid;place-items:center;min-width:36px;padding:0;color:var(--vv-accent)}
  .route-shuffle svg{width:17px;height:17px;pointer-events:none}
  @media(max-width:700px){.route-pager{gap:6px}.route-pager .route-shuffle{min-width:40px;min-height:40px}}
  .route-evidence{margin-top:22px}.route-ehead{padding-bottom:10px;border-bottom:1px solid var(--vv-rule)}
  .route-ehead h3{margin:0;font:600 20px/1.45 var(--vv-serif)}
  .route-row{display:grid;grid-template-columns:minmax(150px,25%) minmax(0,1fr);gap:8px 28px;align-items:baseline;padding:14px 0;border-bottom:1px solid var(--vv-rule)}
  .route-row .direction{font-size:13px}.route-quote{font:500 16px/1.65 var(--vv-serif);text-decoration:none}
  .route-quote mark{background:transparent;text-decoration:underline;text-underline-offset:3px;color:var(--vv-accent)}.route-quote:hover{text-decoration:underline}
  .route-vertical .route-stops{display:flex;flex-direction:column;padding:0 20px;margin:3px 0 16px}
  .route-vertical .route-stop{grid-template-columns:20px 1fr;grid-template-rows:auto auto;min-height:64px;padding:6px 0;box-sizing:border-box;justify-items:start;align-content:center;gap:1px 13px;text-align:left}
  .route-vertical .route-stop small,.route-vertical .route-stop strong{grid-column:2;margin:0}
  .route-vertical .route-dot{grid-column:1;grid-row:1/3;justify-self:center;align-self:center}
  .route-vertical .route-stop::before,.route-vertical .route-stop::after{width:0;height:50%;inset:0 auto auto 9px;border-top:0;border-left:2px solid var(--vv-accent)}
  .route-vertical .route-stop::after{top:50%}
  @media(max-width:700px){.route-tools{padding:12px}.route-row{grid-template-columns:1fr;gap:3px}.route-quote{font-size:14px}.route-ehead h3{font-size:18px}}
`;
function projectRouteView(graph, model, setSummary,lifecycle){
  const wrapper=el('div');wrapper.className='route';
  const book=routePages(graph);
  if(!book.total){
    wrapper.append(el('p','リンクでつながったページができると、ここに道筋が表示されます。'));
    setSummary('0本');return {wrapper,dispose(){}};
  }
  const outgoing=new Map();
  for(const [source,target] of graph.edges){
    if(!outgoing.has(source))outgoing.set(source,new Set());
    outgoing.get(source).add(target);
  }
  const key='vivia-reader:trail:endpoints';
  let page=0;
  try{page=book.position(JSON.parse(localStorage.getItem(key)));}catch{}
  const map=el('div');map.className='route-map';
  const tools=el('div');tools.className='route-tools';
  const caption=el('small','最短の道筋'), pager=el('div');pager.className='route-pager';
  const counter=el('small');counter.setAttribute('role','status');counter.setAttribute('aria-atomic','true');
  function turnPage(step){
    page=(page+step+book.total)%book.total;
    try{localStorage.setItem(key,JSON.stringify(book.pairAt(page).map(node=>node.id)));}catch{}
    draw();
  }
  const previous=action('戻る',()=>turnPage(-1));
  const next=action('次へ',()=>turnPage(1));
  const shuffle=iconButton('道筋をシャッフル',shufflePath,()=>{
    if(book.total>1)turnPage(1+Math.floor(Math.random()*(book.total-1)));
  });
  shuffle.className='route-shuffle';
  for(const button of [previous,next,shuffle]){
    button.type='button';button.hidden=book.total<2;
  }
  pager.append(counter,previous,next,shuffle);
  const trail=el('ol');trail.className='route-stops';trail.setAttribute('aria-label','ページをたどる順番');
  tools.append(caption,pager);map.append(tools,trail);
  const evidence=el('section');evidence.className='route-evidence';
  const header=el('div');header.className='route-ehead';header.append(el('h3','リンクのある一文'),el('small','リンク元 → リンク先'));
  const rows=el('div');evidence.append(header,rows);wrapper.append(map,evidence);
  const compact=matchMedia('(max-width:700px)');
  let length=0;
  function orient(){wrapper.classList.toggle('route-vertical',compact.matches||length>4);}
  const lifetime=new AbortController();
  const onActivate=lifecycle?.onActivate??(start=>start(lifetime.signal));
  onActivate(activeSignal=>{
    const signal=AbortSignal.any([activeSignal,lifetime.signal]);
    orient();compact.addEventListener('change',orient,{signal});
  });
  const preview=routeArticlePreview(wrapper, model.readArticle, 'trail-preview',lifecycle);
  function citation(source, target, slot) {
    const match = model.outgoing.get(source.id)?.get(target.id);
    const link = el('a');
    link.href = url(source.title);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (match) {
      const [id,before,label,after] = match;
      link.className = 'route-quote';
      link.href += '#' + encodeURIComponent(id);
      link.append(document.createTextNode(before),el('mark',label),document.createTextNode(after));
    } else {
      link.textContent = 'リンク元の本文を開く';
    }
    slot.append(link);
  }
  function draw(){
    const pair=book.pairAt(page);
    const path=shortestRoute(...pair);length=path.length;orient();
    preview.close();trail.replaceChildren();rows.replaceChildren();
    counter.textContent=(page+1).toLocaleString('ja-JP')+' / '+book.total.toLocaleString('ja-JP')+' 本';
    setSummary('経由 '+(length-2)+'ページ · '+(length-1)+'リンク');
    trail.style.setProperty('--stops',length);

    path.forEach((node,i)=>{
      const stop=el('li');stop.className='route-stop';
      const dot=el('i');dot.className='route-dot';dot.setAttribute('aria-hidden','true');
      const heading=el('strong'), trigger=el('a',node.title);
      trigger.href=url(node.title);trigger.className='route-title';heading.append(trigger);
      stop.append(el('small',i===0?'出発':i===length-1?'到着':'経由'),dot,heading);trail.append(stop);
      preview.bind(trigger,node,stop);
      if(!i)return;
      const prev=path[i-1];
      const [source,target]=outgoing.get(prev)?.has(node)?[prev,node]:[node,prev];
      const row=el('div');row.className='route-row';
      const direction=el('small',source.title+' → '+target.title);direction.className='direction';
      const slot=el('div');citation(source,target,slot);row.append(direction,slot);rows.append(row);

    });

  }
  draw();
  return {wrapper,dispose(){lifetime.abort();preview.dispose();}};
}

export function mount(panel, model, signal,lifecycle) {
  const {body, setSummary} = frame(panel, '道筋', routeCss);
  {const host=panel.firstElementChild,root=host.shadowRoot;attachFullscreen({scene:host,head:root.querySelector('.view-heading'),root,signal,lifecycle,label:'道筋',pad:false,sheet:true});}
  const view = projectRouteView(buildProjectGraph(model.pages), model, setSummary,lifecycle);
  body.append(view.wrapper);
  signal.addEventListener('abort', () => view.dispose(), {once: true});
}
