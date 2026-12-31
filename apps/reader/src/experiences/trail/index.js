// 道筋: the shortest way between two pages, one pair at a time, with the sentence that holds each
// link. There is no picture, so everything inside the frame is React; the pair shown is its state.
import { createElement as h, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {frame, normalize, routeArticlePreview, shufflePath} from '../../data/relations.js';
import {sourceURL as url} from '../../data/articles.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';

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
const STROKE={fill:'none',stroke:'currentColor',strokeWidth:'1.8',strokeLinecap:'round',strokeLinejoin:'round'};
// The sentence in the page the link starts from, or a plain way into that page.
function Citation({source,target,model}){
  const match=model.outgoing.get(source.id)?.get(target.id),open={target:'_blank',rel:'noopener noreferrer'};
  if(!match)return h('a',{href:url(source.title),...open},'リンク元の本文を開く');
  const [id,before,label,after]=match;
  return h('a',{href:url(source.title)+'#'+encodeURIComponent(id),...open,className:'route-quote'},before,h('mark',null,label),after);
}
function Trail({core,model,total}){
  const [seen,setSeen]=useState(null),[vertical,setVertical]=useState(false);
  core.show=setSeen;core.stand=setVertical;
  if(!total)return h('div',{className:'route'},h('p',null,'リンクでつながったページができると、ここに道筋が表示されます。'));
  const path=seen?.path??[],length=path.length,few=total<2;
  // The stops and the sentences are made anew for each pair, as before; the tools stay.
  return h('div',{className:vertical?'route route-vertical':'route',ref:core.wrapper},
    h('div',{className:'route-map'},
      h('div',{className:'route-tools'},h('small',null,'最短の道筋'),
        h('div',{className:'route-pager'},
          h('small',{role:'status','aria-atomic':'true'},seen?.counter),
          h('button',{type:'button',hidden:few,onClick:()=>core.turn(-1)},'戻る'),
          h('button',{type:'button',hidden:few,onClick:()=>core.turn(1)},'次へ'),
          h('button',{type:'button',title:'道筋をシャッフル','aria-label':'道筋をシャッフル',className:'route-shuffle',hidden:few,onClick:core.shuffle},
            h('svg',{'aria-hidden':'true',viewBox:'0 0 24 24'},h('path',{d:shufflePath,...STROKE}))))),
      h('ol',{className:'route-stops','aria-label':'ページをたどる順番',style:seen?{'--stops':length}:undefined},
        path.map((node,i)=>h('li',{key:seen.n+':'+i,className:'route-stop'},
          h('small',null,i===0?'出発':i===length-1?'到着':'経由'),h('i',{className:'route-dot','aria-hidden':'true'}),
          h('strong',null,h('a',{href:url(node.title),className:'route-title',ref:link=>{if(link)core.preview.bind(link,node,link.closest('.route-stop'))}},node.title)))))),
    h('section',{className:'route-evidence'},
      h('div',{className:'route-ehead'},h('h3',null,'リンクのある一文'),h('small',null,'リンク元 → リンク先')),
      h('div',null,(seen?.rows??[]).map(([source,target],i)=>h('div',{key:seen.n+':'+i,className:'route-row'},
        h('small',{className:'direction'},source.title+' → '+target.title),h('div',null,h(Citation,{source,target,model})))))));
}

export function mount(panel, model, signal,lifecycle) {
  const {body, setSummary} = frame(panel, '道筋', routeCss);
  {const host=panel.firstElementChild,root=host.shadowRoot;withInfo('trail',attachFullscreen({scene:host,head:root.querySelector('.view-heading'),root,signal,lifecycle,label:'道筋',pad:false,sheet:true}),signal);}
  const graph=buildProjectGraph(model.pages),book=routePages(graph);
  const core={wrapper:{current:null},show:null,stand:null,preview:null};
  const root=createRoot(body);
  flushSync(()=>root.render(h(Trail,{core,model,total:book.total})));
  signal.addEventListener('abort', () => root.unmount(), {once: true});
  if(!book.total){setSummary('0本');return;}
  const outgoing=new Map();
  for(const [source,target] of graph.edges){
    if(!outgoing.has(source))outgoing.set(source,new Set());
    outgoing.get(source).add(target);
  }
  const key='vivia-reader:trail:endpoints';
  let page=0,drawn=0,length=0;
  try{page=book.position(JSON.parse(localStorage.getItem(key)));}catch{}
  function turn(step){
    page=(page+step+book.total)%book.total;
    try{localStorage.setItem(key,JSON.stringify(book.pairAt(page).map(node=>node.id)));}catch{}
    draw();
  }
  core.turn=turn;
  core.shuffle=()=>{if(book.total>1)turn(1+Math.floor(Math.random()*(book.total-1)));};
  const compact=matchMedia('(max-width:700px)');
  function orient(){flushSync(()=>core.stand(compact.matches||length>4));}
  const lifetime=new AbortController();
  const onActivate=lifecycle?.onActivate??(start=>start(lifetime.signal));
  onActivate(activeSignal=>{
    const active=AbortSignal.any([activeSignal,lifetime.signal]);
    orient();compact.addEventListener('change',orient,{signal:active});
  });
  const preview=core.preview=routeArticlePreview(core.wrapper.current, model.readArticle, 'trail-preview',lifecycle);
  function draw(){
    const path=shortestRoute(...book.pairAt(page));length=path.length;orient();
    preview.close();
    setSummary('経由 '+(length-2)+'ページ · '+(length-1)+'リンク');
    const rows=path.slice(1).map((node,i)=>outgoing.get(path[i])?.has(node)?[path[i],node]:[node,path[i]]);
    flushSync(()=>core.show({n:++drawn,path,rows,counter:(page+1).toLocaleString('ja-JP')+' / '+book.total.toLocaleString('ja-JP')+' 本'}));
  }
  draw();
  signal.addEventListener('abort', () => {lifetime.abort();preview.dispose();}, {once: true});
}
