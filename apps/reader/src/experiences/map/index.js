import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {readerData} from '../../data/resources.js?v=r04c3';
import {mountHistory} from './history.js?v=history1';
import {attachFullscreen,FULLSCREEN_CSS} from '../../runtime/fullscreen/view.js?v=full1';

// Island geometry and camera motion are shared with the original vivia. map.
export function mountMap(panel,record,signal,lifecycle){
const elem=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const host=elem('div');host.id='vivia-project-topic-map';panel.replaceChildren(host);
const root=host.attachShadow({mode:'open'}), css=elem('style'),header=elem('header');
const info=elem('small',record.pages.length+'記事のうち '+record.mappedCount+'記事');
header.append(elem('h2','地図'),info);root.append(css,header);
attachFullscreen({scene:host,head:header,root,signal,lifecycle,label:'地図',pad:false,sheet:true,styles:'outer'});
// The record of how the islands changed is independent of the current view and survives its rebuilds.
const history=elem('section');mountHistory(history,next=>readerData.snapshot('landscape-history',next),signal);
const tags=record.tags.map(t=>({...t,ids:new Set(t.ids)}));
const resolve=group=>group.map(i=>tags[i]);
const base=record.groups.map(resolve),branches=record.branches.map(f=>f.map(resolve));
const titles=record.pages.map(p=>p.title),ids=record.pages.map(p=>p.id);
const snapshot={pages:record.pages};
const index=new Map();
branches.forEach((family,i)=>family.forEach(g=>index.set(g[0].key,i)));
const empty=()=>({focus:null});
let path=[empty()],controller,activeSignal,activateView;
signal.addEventListener('abort',()=>controller?.abort(),{once:true});
const panelStyle=`
:host{display:block;margin:auto;width:100%;box-sizing:border-box;color:var(--vv-ink);background:var(--vv-paper);font:15px/1.6 var(--vv-sans);padding:var(--vv-head-inset,8px) var(--vv-padding) 30px}
*{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
:host>header{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
:host>header>h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
:host>header>small{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
small{color:var(--vv-subtle);font-size:13px}
button,select,summary{font:inherit;cursor:pointer;color:inherit}
button:focus-visible,a:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--vv-accent);outline-offset:2px}
select{border-radius:var(--vds-interface-radius-input,8px);padding:2px 8px;border:1px solid var(--vv-rule);background:var(--vv-paper);min-height:44px}
a{display:block;color:var(--vv-ink);text-decoration:none;overflow-wrap:anywhere}
[hidden]{display:none!important}
/* Fullscreen: the islands take the height of the screen; the record of changes follows below. */
:host(.big) #coastzoom div.view{height:max(330px,calc(100dvh - 150px));max-width:none}
`;
css.textContent=panelStyle+FULLSCREEN_CSS;
function display(before,restore){
  controller?.abort();
  controller=new AbortController();
  const entry=path.at(-1),family=index.get(entry.focus)??-1;
  const expanded=family>=0?branches[family]:[];
  const viewGroups=base.map((g,j)=>j===family?expanded[0]:g).concat(expanded.slice(1));
  const groups=viewGroups.map(g=>g.map(t=>({name:t.name,key:t.key,ids:[...t.ids],set:t.ids})));
  const origin=groups.findIndex(g=>g[0].key===entry.focus);
  function jump(j){
    if(signal.aborted)return;
    if(j===-2)path=[empty()];
    else if(j===-1){if(path.length<=1)return;path.pop()}
    else{
      path.push({focus:groups[j][0].key});
      if(path.length>81)path.splice(1,1);
    }
    display(family,entry.focus);
  }
  const remember=update=>Object.assign(entry,update);
  const map=elem('div');map.hidden=true;
  root.replaceChildren(css,header,map,history);
  activateView=coast(root,map,{groups,titles,ids,snapshot,base,family,origin,jump,remember,entry,
    depth:path.length-1,fresh:before!==undefined&&before!==family},controller.signal);
  if(activeSignal&&!activeSignal.aborted)activateView(activeSignal);
  if(before!==undefined){
    const idx=origin>=0?origin:index.get(restore);
    const el=root.querySelectorAll('button.big')[idx];
    (el&&!el.hidden?el:root.querySelector('.back:not([hidden])')||root.querySelector('select:not([hidden])'))?.focus({preventScroll:true});
  }
}
display();
const onActivate=lifecycle?.onActivate??(start=>start(signal));
onActivate(next=>{activeSignal=next;activateView(next)});
return snapshot;
}
function coast(shadow,map,data,signal){
const saved=()=>data.entry, remember=data.remember;
const make=(tag,t='',cls='')=>Object.assign(document.createElement(tag),{textContent:t,className:cls});
function button(t,fn,cls){return Object.assign(make('button',t,cls),{type:'button',onclick:fn})}
const range=n=>Array.from({length:n},(_,i)=>i);
const score=(n,a,b)=>Math.min(1,n/Math.sqrt(a*b));
const distance=s=>(1-s)**1.75;
// Minimize squared relative distance errors. Multiple deterministic starts avoid reflections between renders.
function positions(n,edges){
if(n===1)return [[0,0]];
let seed=97,best=Infinity,points;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
for(let trial=0;trial<10;trial++){
let xy=range(n).map(()=>[random(),random()]);
for(let pass=0;pass<280;pass++){
const forces=range(n).map(()=>[0,0,0]);let loss=0;
for(const {i,j,s} of edges){
const dx=xy[i][0]-xy[j][0],dy=xy[i][1]-xy[j][1],d=Math.max(1e-9,Math.hypot(dx,dy));
const target=Math.max(.19,distance(s)),wt=1/(target*target),gain=(target-d)*wt/d;
loss+=wt*(d-target)**2;
forces[i][0]+=dx*gain;forces[i][1]+=dy*gain;forces[i][2]+=wt;
forces[j][0]-=dx*gain;forces[j][1]-=dy*gain;forces[j][2]+=wt;
}
if(loss<best){points=xy;best=loss}
xy=xy.map(([x,y],k)=>[x+.64*forces[k][0]/forces[k][2],y+.64*forces[k][1]/forces[k][2]]);
}
}
const span=e=>Math.hypot(points[e.i][0]-points[e.j][0],points[e.i][1]-points[e.j][1]);
const {i,j}=[...edges].sort((a,b)=>span(b)-span(a))[0];
const [ox,oy]=points[i],a=Math.atan2(points[j][1]-oy,points[j][0]-ox);
const pos=points.map(([x,y])=>[(x-ox)*Math.cos(a)+(y-oy)*Math.sin(a),(y-oy)*Math.cos(a)-(x-ox)*Math.sin(a)]);
if(pos.find(p=>Math.abs(p[1])>.01)?.[1]>0)pos.forEach(p=>p[1]*=-1);
return pos;
}
const styles=`#coastzoom{
--paper:light-dark(#fcfbf7,#1c2421);--water:light-dark(#f3f6f0,#222e2c);
--ink:light-dark(#1b352b,#eef5ee);--quiet:light-dark(#52675c,#c1cfc4);--line:light-dark(#d9dfd9,#4a5953);
--p0:light-dark(#27785d,#6bc8a0);--p1:light-dark(#ad760d,#e7bd69);--p2:light-dark(#b95d4b,#e89b8a);--p3:light-dark(#386ca3,#84b6e7);
--sel:light-dark(#21533e,#b9e2c9);--reverse:light-dark(#fff,#193528);
font:15px/1.45 system-ui,sans-serif;padding:clamp(4px,1.6vw,12px);color:var(--ink)
}
#coastzoom *{box-sizing:border-box}
#coastzoom [hidden]{display:none!important}
#coastzoom section{background:var(--paper);border:1px solid var(--line);border-radius:var(--vds-interface-radius-panel,16px);padding:0 11px}
#coastzoom .subhead,#coastzoom footer{display:flex;align-items:center;gap:9px;justify-content:space-between;min-height:55px}
#coastzoom .subhead h3{font:600 19px/1.35 "Yu Mincho",serif;color:inherit;margin:0;overflow-wrap:anywhere}
#coastzoom .subhead span,#coastzoom footer,#coastzoom small{font:400 13px/1.4 system-ui;color:var(--quiet)}
#coastzoom .subhead span{white-space:nowrap}
#coastzoom button{appearance:none;border:none;background:transparent;font:inherit;color:inherit;min-height:44px;padding:0}
#coastzoom .back{color:var(--sel);font-size:14px;white-space:nowrap}
#coastzoom .back:hover{text-decoration:underline}
#coastzoom .view{position:relative;overflow:hidden;isolation:isolate;background:var(--water);border-radius:6px;height:410px}
#coastzoom canvas{display:block;width:100%;height:100%}
#coastzoom .labels>*{position:absolute;top:0;left:0;text-align:center}
#coastzoom .big,#coastzoom .bay{font:600 20px/1.25 "Yu Mincho",serif;white-space:nowrap;color:var(--ink);text-shadow:0 0 6px var(--paper)}
#coastzoom .big{cursor:pointer}
#coastzoom .bay{font-size:18px;min-width:54px}
#coastzoom .bay.long{font-size:14px}
#coastzoom .bay:hover,#coastzoom .caption:hover{text-decoration:underline;text-underline-offset:3px}
#coastzoom .big small,#coastzoom .bay small{display:block;color:inherit;font-size:12px;margin-top:1px;font-variant-numeric:tabular-nums}
#coastzoom .cover{border-radius:50%;width:44px;background:var(--sel);color:var(--reverse);font:500 17px/1 system-ui;box-shadow:0 0 0 3px var(--paper)}
#coastzoom .cover:hover{box-shadow:0 0 0 4px var(--paper),0 0 0 5px var(--sel)}
#coastzoom .caption{font:500 14px/1.4 system-ui;min-height:48px;padding:4px;color:var(--ink);overflow-wrap:anywhere}
#coastzoom .caption span{width:fit-content;max-width:100%;text-wrap:balance;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;background:color-mix(in srgb,var(--water) 85%,transparent);padding:1px 3px;border-radius:4px}
#coastzoom .caption[aria-pressed=true] span{color:var(--reverse);background:var(--sel)}
#coastzoom footer{min-height:40px;gap:4px 8px;flex-wrap:wrap}
#coastzoom article{border-top:1px solid var(--line);padding:10px 1px 15px;overflow-wrap:anywhere}
#coastzoom a{color:var(--sel);text-decoration:underline;text-underline-offset:3px}
#coastzoom article div{display:flex;gap:3px 13px;flex-wrap:wrap;margin-top:5px;color:var(--quiet);font-size:13px}
#coastzoom article div span{border-inline-start:3px solid var(--flag);padding-inline-start:5px}
@media(max-width:520px){
#coastzoom section{padding:0 6px}
#coastzoom .view{height:428px}
#coastzoom .big,#coastzoom .bay{font-size:16px}
#coastzoom .bay.long{white-space:normal;max-width:72px;font-size:13px}
#coastzoom .subhead h3{font-size:15px}
#coastzoom .caption{font-size:12px;padding:0}
#coastzoom footer,#coastzoom small,#coastzoom .back{font-size:12px}
}

#coastzoom{
--paper:var(--vv-paper);--ink:var(--vv-ink);--line:var(--vv-rule);--quiet:var(--vv-subtle);
--sel:var(--vv-accent);--reverse:var(--vv-paper);--water:color-mix(in srgb,var(--vv-paper) 96%,#409578);
--p4:light-dark(#966294,#e6a8cc);--p5:light-dark(#31797c,#addfe0);padding:0;
}
#coastzoom .view{height:clamp(410px,38vw,465px)}
#coastzoom .view{max-width:960px;margin:auto}
#coastzoom .subhead{min-height:49px}
#coastzoom .subhead h3{font-family:var(--vv-sans);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#coastzoom .subhead small{white-space:nowrap}
#coastzoom .big,#coastzoom .bay{font-family:var(--vv-sans);min-width:44px}
#coastzoom .big>span,#coastzoom .bay>span{display:block;overflow:hidden;text-overflow:ellipsis}
#coastzoom .long>span{white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#coastzoom .big:hover{text-decoration:underline}
#coastzoom .cover{width:auto;min-width:44px;padding:0 5px}
#coastzoom footer{padding:6px 0}
#coastzoom footer select{font-size:14px}
#coastzoom footer button{padding-inline:8px;text-decoration:underline}
#coastzoom .bay,#coastzoom .big,#coastzoom .cover{will-change:transform}
#coastzoom .caption{min-height:46px;line-height:1.34}
@media(max-width:600px){#coastzoom footer select{font-size:16px}header small[role=status]{order:2;flex-basis:100%}}
`;
function enhance(shadow,map,data,signal){
const frames=frameScheduler.client('map',signal,()=>!suspended);
const root=make('section');root.id='coastzoom';
const labels=make('div','','labels'),canvas=make('canvas'),ctx=canvas.getContext('2d');
if(!ctx)throw Error('地図を描画できません。');
canvas.setAttribute('aria-hidden','true');
const view=make('div','','view'),head=make('div','','subhead'),foot=make('footer'),article=make('article');
const back=button('',()=>level?travel(level-1):clearOrigin(),'back'),title=make('h3'),count=make('small'),key=make('span'),extra=make('small');
const route=make('select'),pager=make('span');
route.setAttribute('aria-label','島の組み合わせ');route.append(new Option('島の組み合わせ',''));
head.setAttribute('aria-live','polite');head.append(back,title,count);view.append(canvas,labels);foot.append(route,key,extra,pager);
const excerpt=make('p','','article-excerpt');
article.setAttribute('aria-live','polite');article.append(make('a'),excerpt,make('div'));article.hidden=true;
root.append(head,view,foot,article);
const $=q=>root.querySelector(q);
function marker(t,cls,fn,n){
const b=button('',fn,cls);b.append(make('span',t));if(n)b.append(make('small',n+'記事'));
b.hidden=true;labels.append(b);return b;
}
const groups=data.groups,sets=groups.map(g=>new Set(g.flatMap(t=>t.ids)));
const matches=(j,id)=>groups[j].filter(t=>t.set.has(id));
const rare=(j,id)=>matches(j,id).sort((a,b)=>a.ids.length-b.ids.length)[0];
const name=j=>groups[j][0].name;
const theme=j=>'p'+((j<data.base.length?j:data.family)%6);
const majors=groups.map((g,j)=>({b:marker(name(j),'big',()=>pickOrigin(origin===j?-1:j),sets[j].size),j}));
let W,H,dpr,base,pair,bay,level=0,progress=0,frame=0,colors={},active,lay,suspended=false;
const edges=[];
for(let i=0;i<groups.length;i++)for(let j=i+1;j<groups.length;j++){
const ids=[...sets[i]].filter(z=>sets[j].has(z)),s=score(ids.length,sets[i].size,sets[j].size);
edges.push({i,j,ids,s,strong:s>=.30&&ids.length>=3});
}
if(!data.snapshot.baseEdges){
  const sets=data.base.map(g=>new Set(g.flatMap(t=>[...t.ids]))),links=[];
  for(let i=0;i<sets.length;i++)for(let j=i+1;j<sets.length;j++){
    const n=[...sets[i]].filter(z=>sets[j].has(z)).length,s=score(n,sets[i].size,sets[j].size);
    links.push({i,j,s,strong:s>=.30&&n>=3});
  }
  data.snapshot.baseEdges=links;
}
data.pos=data.snapshot.pos??=positions(data.base.length,data.snapshot.baseEdges);
root.dataset.revision='14';
for(const q of majors)if(q.j>=data.base.length){
  q.b.classList.add('branch');q.b.title=name(data.family)+'から現れた島';
}

const pairs=edges.filter(e=>e.ids.length).sort((a,b)=>b.s-a.s);
pairs.forEach((o,index)=>{
const {i,j,ids}=o;
o.label=name(i)+'島 × '+name(j)+'島';
o.ident=JSON.stringify([name(i),name(j)].sort());
route.append(new Option(o.label+'（'+ids.length+'記事）',String(index)));
o.b=marker(ids.length,'cover',e=>visit(o,e));
o.b.setAttribute('aria-label',ids.length===1?name(i)+'と'+name(j)+'のあいだ 共通1記事を開く':o.label+' 共通'+ids.length+'記事に近づく');
const small=sets[i].size>sets[j].size?j:i,other=small===i?j:i;
o.bays=groups[small].map(t=>({title:t.name,ids:ids.filter(id=>rare(small,id)===t)})).filter(g=>g.ids.length);
o.bays.sort((a,b)=>b.ids.length-a.ids.length||a.title.localeCompare(b.title,'ja'));
for(const q of o.bays){
q.ids.sort((a,b)=>groups[other].indexOf(rare(other,a))-groups[other].indexOf(rare(other,b))||a-b);
q.o=o;q.page=0;q.pins=[];
q.b=marker(q.title,'bay'+(q.title.length>5?' long':''),()=>expand(q),q.ids.length);
}
});
const interiors=new Map();
if(data.family>=0){
  for(const j of [data.family,...range(groups.length).filter(i=>i>=data.base.length)]){
    const ids=[...sets[j]], o={i:j,j,label:name(j)+'の小島',ident:'island:'+j,ids,interior:true,visible:false};
    o.bays=groups[j].map(t=>({title:t.name,ids:ids.filter(id=>rare(j,id)===t)})).filter(q=>q.ids.length);
    for(const q of o.bays){
      Object.assign(q,{o,page:0,pins:[]});
      q.b=marker(q.title,'bay'+(q.title.length>5?' long':''),()=>expand(q),q.ids.length);
    }
    interiors.set(j,o);
  }
}
const layers=[...pairs,...interiors.values()];
// Overview uses only the precomputed article sets. Keep terrain and zoom anchors stable.
const overviewStyle=make('style',`
@media(min-width:601px) and (max-height:820px){#coastzoom div.view{height:clamp(330px,calc(100svh - 370px),465px)}}
#coastzoom .big[aria-pressed=true]>span{text-decoration:underline;text-underline-offset:4px}
#coastzoom .big[aria-pressed=true] small{margin-top:4px}
#coastzoom .cover.away{color:var(--sel);background:var(--paper);border:1.5px solid var(--sel)}
#coastzoom .cover[data-preview]{background:var(--sel);color:var(--reverse);box-shadow:0 0 0 3px var(--paper),0 0 0 4px var(--sel)}
#coastzoom .peek{margin:6px auto 0;max-width:960px;padding:9px 13px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 16px;color:var(--ink);background:color-mix(in srgb,var(--sel) 5%,var(--paper));border-radius:6px;overflow-wrap:anywhere}
#coastzoom .peek strong{font-size:14px;font-weight:600}
#coastzoom .peek a{display:block;padding:5px 0;font:600 16px/1.5 var(--vv-serif)}
#coastzoom .why{display:flex;gap:4px 16px;flex-wrap:wrap;margin-top:4px;color:var(--quiet);font-size:13px}
#coastzoom .why span{padding-left:7px;border-inline-start:3px solid var(--flag)}
#coastzoom .spill{display:flex;gap:6px;flex-wrap:wrap}
#coastzoom .spill button[data-preview]{font-weight:600}
#coastzoom footer select{max-width:100%}
#coastzoom .subhead.picked{grid-template-columns:auto minmax(0,1fr) auto!important}
#coastzoom .subhead.picked>.back+h3{max-width:100%!important}
#coastzoom .subhead.picked>.back{min-width:56px}
@media(max-width:600px){
#coastzoom .peek{display:block;padding:8px 10px}
#coastzoom .peek button{padding:0}
#coastzoom .peek a{min-height:44px;padding:10px 0}
}
`);
overviewStyle.textContent+=`
#coastzoom .article-excerpt{margin:8px 0 10px;max-width:70ch;line-height:1.8}
#coastzoom .listed-article{display:block;width:100%;text-align:left;border-top:1px solid var(--line);padding:8px 4px}
#coastzoom .inside,#coastzoom .island-return{color:var(--sel);font-weight:600;text-decoration:underline;text-underline-offset:.25em}
#coastzoom footer{flex-wrap:wrap}
#coastzoom .map-preview{position:absolute;pointer-events:none;z-index:3;width:min(285px,88%);max-height:45%;overflow:hidden;background:var(--paper);border:1px solid var(--line);border-top:2px solid var(--sel);padding:9px 12px;box-shadow:0 4px 14px #21392e24}
#coastzoom .map-preview p{margin:4px 0 0;font-size:13px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}

#coastzoom .trail{display:flex;align-items:center;justify-content:end;gap:8px;white-space:nowrap}
#coastzoom .reset{color:var(--sel);font-size:13px;min-width:42px}
#coastzoom .picked h3{min-width:0;white-space:nowrap!important;text-overflow:ellipsis;overflow:hidden}
#coastzoom .big.branch>span{color:var(--sel);font-weight:700}
#coastzoom .island-list{border-top:1px solid var(--line);font-size:14px}
#coastzoom .island-list summary{min-height:44px;cursor:pointer;color:var(--sel);padding:11px 4px}
#coastzoom .island-list a{padding:10px 4px;border-top:1px solid var(--line);overflow-wrap:anywhere}
`;
root.append(overviewStyle);
const peek=make('div','','peek'),copy=make('div'),summaryName=make('strong'),sample=make('a'),why=make('div','','why');
const closer=button('小島へ近づく →',()=>enter(shown));
sample.target='_blank';sample.rel='noopener noreferrer';copy.append(summaryName,sample,why);peek.append(copy,closer);
peek.hidden=true;copy.setAttribute('aria-live','polite');view.after(peek);
const spill=make('div','','spill');foot.before(spill);
const home=button('全景',()=>{if(!frame)data.jump(-2)},'reset');
const insideButton=button('島の記事に近づく',()=>enter(interiors.get(origin)),'inside');
const returnButton=button('',()=>travel(0),'island-return');
const trail=make('div','','trail');trail.append(count,home);head.append(trail);
foot.prepend(insideButton);article.append(returnButton);
const library=make('details','','island-list'),listHead=make('summary');
library.append(listHead);root.append(library);
library.ontoggle=()=>{
  if(!library.open||library.childElementCount>1||origin<0)return;
  for(const id of [...sets[origin]].sort((a,b)=>a-b)){
    const a=button(data.titles[id],()=>openIslandArticle(id),'listed-article');library.append(a);
  }
};
const chooser=make('select');
chooser.setAttribute('aria-label','島を選ぶ');chooser.append(new Option('島を選ぶ',''));
for(const q of majors)chooser.append(new Option(name(q.j),String(q.j)));
chooser.onchange=()=>pickOrigin(chooser.value===''?-1:Number(chooser.value));
foot.prepend(chooser);
let origin=data.origin,shown=null,tapped=null,downType='';
const involves=(o,j)=>o.i===j||o.j===j;
const available=o=>origin<0||involves(o,origin);
const peer=o=>o.i===origin?o.j:o.i;

const articleURL=id=>sourceURL(data.titles[id]);
function showPair(o,refresh=true){
  if(shown===o)return;data.entry.preview=o?.ident;
  for(const el of [shown?.b,shown?.overflow])el?.removeAttribute('data-preview');
  shown=o;tapped=null;peek.hidden=!o||level!==0;
  if(o){
    const id=o.evidence??o.ids[0],from=origin<0?o.i:origin,to=from===o.i?o.j:o.i;
    for(const el of [o.b,o.overflow])el?.setAttribute('data-preview','');
    summaryName.textContent=name(from)+'と'+name(to)+'のあいだ　共通'+o.ids.length+'記事'+(o.ids.length>1?'のうち1件':'');
    sample.textContent=data.titles[id];sample.href=articleURL(id);
    why.replaceChildren(...[from,to].map(j=>{
      const label=make('span',name(j)+'島　'+matches(j,id).map(t=>t.name).join('・'));
      label.style.setProperty('--flag','var(--'+theme(j)+')');return label;
    }));
    closer.hidden=false;
  }
  if(refresh)paint();
}
function visit(o,e){
  if(frame||level||!available(o))return;
  const touch=e&&e.detail>0&&((e.pointerType||downType)==='touch');
  if(touch&&tapped!==o){
    showPair(o);tapped=o;peek.scrollIntoView({block:'nearest'});return;
  }
  tapped=null;
  enter(o);
}
let hoverTimer;
function bindPair(b,o){
  b.onpointerenter=e=>{
    if(e.pointerType!=='mouse'||frame||level||shown===o)return;
    clearTimeout(hoverTimer);
    if(!shown){showPair(o);return}
    // Keep the current article while crossing another counter on the way to its link.
    hoverTimer=setTimeout(()=>{
      if(!signal.aborted&&!suspended&&!frame&&!level&&!root.hidden&&available(o)&&b.isConnected)showPair(o);
    },110);
  };
  b.onpointerleave=()=>clearTimeout(hoverTimer);
  b.onfocus=()=>{if(!frame&&!level)showPair(o)};
}
root.addEventListener('pointerdown',e=>{downType=e.pointerType},{signal});
for(const o of pairs)bindPair(o.b,o);
function pickOrigin(j){
  if(frame||level)return;
  if(j>=data.base.length && interiors.has(j)){enter(interiors.get(j));return}
  data.jump(j);
}
function setOrigin(){
  majors.forEach(q=>q.b.setAttribute('aria-pressed',String(q.j===origin)));
  chooser.value=origin<0?'':String(origin);
  for(const [i,o] of pairs.entries()){
    route.options[i+1].hidden=route.options[i+1].disabled=!available(o);
  }
  if(origin>=0){
    const connected=pairs.filter(available);
    const same=j=>j===data.family||j>=data.base.length;
    const distinct=id=>!groups.some((g,j)=>same(j)&&j!==origin&&sets[j].has(id));
    for(const p of connected){
      p.evidence=same(peer(p))?undefined:p.ids.find(id=>groups[origin][0].set.has(id)&&distinct(id));
    }
    connected.sort((a,b)=>Number(b.evidence!==undefined)-Number(a.evidence!==undefined)||a.ids.length-b.ids.length);
    showPair(connected.find(o=>o.ident===data.entry.preview)||connected[0]||null,false);
  }
}
// Place a counter on the connecting path, keeping all labels and hit targets clear.
// If space runs out, a named button below the map preserves access.
function placeLinks(fits,boxes){
  spill.replaceChildren();
  for(const o of pairs){
    o.overflow=null;
    if(origin<0||!available(o))continue;
    o.b.classList.toggle('away',!o.visible);
    if(!o.callout){
      const A=majors[o.i],B=majors[o.j],dx=(B.x-A.x)/o.d,dy=(B.y-A.y)/o.d;
      const r=Math.max(26,7+String(o.ids.length).length*6);
      place:for(const offset of [0,28,-28,56,-56,84,-84,112,-112]){
        for(const k of [.5,.4,.6,.32,.68]){
          const x=blend(A.x,B.x,k)-offset*dy/base.z,y=blend(A.y,B.y,k)+offset*dx/base.z;
          if(!fits(x,y,r,26))continue;
          o.callout=true;o.bx=x;o.by=y;boxes.push({x,y,r,h:26});break place;
        }
      }
    }
    if(!o.callout){
      const b=o.overflow=button(name(peer(o))+'　共通'+o.ids.length+'記事',e=>visit(o,e));
      b.setAttribute('aria-label',o.b.getAttribute('aria-label'));
      if(o===shown)b.setAttribute('data-preview','');
      bindPair(b,o);spill.append(b);
    }
    if(!o.visible){
      const p=o.bridge=new Path2D();
      // Stop at the shoreline instead of drawing through island names.
      for(const j of [o.i,o.j]){
        const m=majors[j];let l=0,h=1;
        for(let step=0;step<12;step++){
          const t=(l+h)/2;
          if(ctx.isPointInPath(m.land[1],blend(m.x,o.bx,t),blend(m.y,o.by,t)))l=t;else h=t;
        }
        p.moveTo(blend(m.x,o.bx,h),blend(m.y,o.by,h));p.lineTo(o.bx,o.by);
      }
    }
  }
  chooser.hidden=level!==0||majors.every(q=>q.tagged);
}

function clearOrigin(){
  pickOrigin(-1);
}
function build(q){
for(const a of q.pins)a.b.remove();
const {i,j}=q.o,ids=q.ids.slice(q.page*12,q.page*12+12);
q.pins=ids.map((id,m)=>{
const third=sets.findIndex((s,k)=>k!==i&&k!==j&&s.has(id)),side=m<Math.ceil(ids.length/2)?-1:1;
const a={id,third,side};
a.b=marker(data.titles[id],'caption',()=>select(a));
a.b.setAttribute('aria-label',data.titles[id]);a.b.dataset.id=String(id);
a.b.style.textAlign=side===-1?'right':'left';if(side===-1)a.b.firstChild.style.marginLeft='auto';
return a;
});
}
const ramp=(a,b,x)=>{const z=Math.max(0,Math.min(1,(x-a)/(b-a)));return z*z*(3-2*z)};
const blend=(a,b,t)=>a+(b-a)*t;
function shore(x,y,rx,ry,seed,amp){
const shapes=[];
for(const r of [1.07,1,.78,.53,.29]){
const p=new Path2D(),z=seed*2.16;
for(let i=0;i<192;i++){
const t=i*Math.PI/96, m=r*(1+amp*(.52*Math.sin(3*t+z+r)+.34*Math.sin(5*t-z)+.19*Math.cos(8*t+z)+.084*Math.cos(13*t+r)));
const u=x+rx*(m*Math.cos(t)+.12*(1-r)*Math.sin(z)),v=y+ry*(m*Math.sin(t)-.12*(1-r));
if(!i)p.moveTo(u,v);else p.lineTo(u,v);
}p.closePath();shapes.push(p);
}return shapes;
}
function arrangement(n,narrow){
if(n===6)return narrow?
[[.68,.77,.25,.17],[.69,.17,.21,.136],[.24,.53,.20,.147],[.255,.20,.19,.133],[.24,.84,.14,.106],[.775,.44,.15,.106]]:
[[.598,.67,.16,.23],[.495,.24,.137,.183],[.29,.75,.14,.18],[.206,.325,.148,.205],[.86,.65,.095,.15],[.79,.294,.095,.146]];
if(n===5)return arrangement(6,narrow).slice(0,5);
if(n===4)return [[.288,.34,.22,.265],[.745,.262,.17,.172],[.697,.676,.21,.21],[.29,.786,.145,.14]];
if(n===3)return [[.28,.41,.217,.256],[.73,.30,.195,.195],[.64,.738,.185,.18]];
if(n===2)return [[.29,.395,.219,.257],[.71,.624,.195,.217]];
return [[.5,.5,.24,.32]];
}
function updateColors(){
  if(colors.ink)return;
  const probes=[];
  function probe(value,set){
    const node=make('i');node.hidden=true;node.style.color=value;
    probes.push({node,set});
  }
  for(const t of ['sel','paper','ink',...range(6).map(j=>'p'+j)])
    probe('var(--'+t+')',v=>colors[t]=v);
  for(const o of layers){
    o.bays.forEach((q,k)=>{
      q.tone=[.25,.39,.58,.69,.83,.46][k];
      probe('color-mix(in srgb,var(--'+theme(o.i)+') '+(100*q.tone)+'%,var(--'+theme(o.j)+'))',v=>q.color=v);
    });
  }
  view.append(...probes.map(p=>p.node));
  for(const {node,set} of probes)set(getComputedStyle(node).color);
  probes.forEach(p=>p.node.remove());
}
function layout(){
  W=view.clientWidth;H=view.clientHeight;if(!W||!H||signal.aborted)return;
  dpr=Math.min(2.5,devicePixelRatio||1);
  if(canvas.width!==Math.round(W*dpr))canvas.width=Math.round(W*dpr);
  if(canvas.height!==Math.round(H*dpr))canvas.height=Math.round(H*dpr);
  updateColors();
const narrow=W<492,angle=narrow?-.90:.085,c=Math.cos(angle),s=Math.sin(angle);
// Derive the camera and all permanent anchor coordinates only from the overview.
const permanent=majors.slice(0,data.base.length), added=majors.slice(data.base.length);
const stretch=narrow?1:Math.min(1.65,Math.max(1,W/H*.82));
permanent.forEach((q,j)=>{
  const [x,y]=data.pos[j];q.x=(c*x-s*y)*stretch;q.y=s*x+c*y;
  q.r=.184;q.amplitude=.095;
});
for(const e of data.snapshot.baseEdges){
  const a=majors[e.i],b=majors[e.j];
  e.d=Math.max(.001,Math.hypot(a.x-b.x,a.y-b.y));
  if(e.strong){a.r=Math.max(a.r,.63*e.d);b.r=Math.max(b.r,.63*e.d);}
}
for(const e of data.snapshot.baseEdges){
  const a=majors[e.i],b=majors[e.j];
  if(e.strong){a.r=Math.min(a.r,e.d*.78);b.r=Math.min(b.r,e.d*.78)}
  else if(a.r+b.r>.87*e.d){
    const f=.87*e.d/(a.r+b.r);a.r*=f;b.r*=f;
  }
}
const xmin=Math.min(...permanent.map(q=>q.x-1.17*q.r)),xmax=Math.max(...permanent.map(q=>q.x+1.17*q.r));
const ymin=Math.min(...permanent.map(q=>q.y-1.17*q.r)),ymax=Math.max(...permanent.map(q=>q.y+1.17*q.r));
base={x:(xmin+xmax)/2,y:(ymin+ymax)/2,z:Math.min((W-22)/(xmax-xmin),(H-20)/(ymax-ymin))};
const boxes=[];
function fits(x,y,r,h){
  return Math.abs(x-base.x)*base.z+r<W/2-1 && Math.abs(y-base.y)*base.z+h<H/2-1 &&
    boxes.every(b=>Math.abs(x-b.x)*base.z>r+b.r||Math.abs(y-b.y)*base.z>h+b.h);
}
// Find the nearest free name position. Permanent labels are placed before
// satellites, in a stable order, independent of the current selected island.
const anchor=majors[data.family];
for(const q of majors){
  const child=q.j>=permanent.length;
  const textSize=name(q.j).length>5?13:narrow?16:18;
  q.b.style.fontSize=textSize+'px';
  const r=Math.max(25,Math.min(narrow?61:80,name(q.j).length*textSize*.5+5));
  const cx=child?anchor.x:q.x,cy=child?anchor.y:q.y;
  const radius=child?Math.min(55,Math.max(30,anchor.r*base.z*.77)):q.r*base.z;
  const desired=child?Math.max(69,Math.min(135,anchor.r*base.z+radius*.77)):0;
  let best=Infinity, bx=cx,by=cy;
  for(let d=child?52:0;d<Math.max(H,W);d+=8){
    if(d>desired+best)break;
    const steps=d?Math.max(18,Math.ceil(d*.36)):1;
    for(let k=0;k<steps;k++){
      const a=k*2*Math.PI/steps;
      const x=cx+d/base.z*Math.cos(a),y=cy+d/base.z*Math.sin(a);
      if(!fits(x,y,r+2,24))continue;
      let cost=Math.abs(d-desired);
      if(child){
        const margin=Math.min(W/2-Math.abs(x-base.x)*base.z,H/2-Math.abs(y-base.y)*base.z);
        cost+=2*Math.max(0,radius-margin);
        for(const b of boxes){
          const gap=base.z*Math.hypot(x-b.x,y-b.y);
          cost+=2*Math.max(0,b.radius+radius*.86-gap);
        }
      }
      if(cost<best){best=cost;bx=x;by=y}
    }
  }
  q.tagged=isFinite(best);q.x=bx;q.y=by;
  q.b.style.width=2*r+'px';
  if(child){q.r=radius/base.z;q.amplitude=.105}
  if(q.tagged)boxes.push({x:bx,y:by,r:r+2,h:24,radius});
}
for(const e of edges)e.d=Math.max(.001,Math.hypot(majors[e.i].x-majors[e.j].x,majors[e.i].y-majors[e.j].y));
for(const q of majors)q.land=shore(q.x,q.y,q.r,q.r,q.j+1,q.amplitude);
ctx.resetTransform();
for(const o of pairs){
const A=majors[o.i],B=majors[o.j],dx=(B.x-A.x)/o.d,dy=(B.y-A.y)/o.d;
const inBoth=(x,y)=>ctx.isPointInPath(A.land[1],x,y)&&ctx.isPointInPath(B.land[1],x,y);
// Use actual coastlines, not the enclosing circles, to find the center of the lens.
const hits=[];
if(o.strong)for(let u=0;u<=100;u++){
const d=o.d*u/100;if(inBoth(A.x+d*dx,A.y+d*dy))hits.push(d);
}
o.visible=hits.length>2;
const d=o.visible?(hits[0]+hits.at(-1))/2:o.d/2;
o.x=A.x+d*dx;o.y=A.y+d*dy;
const gap=o.visible?hits.at(-1)-hits[0]:.16;
o.z=Math.max(base.z*4,((Math.abs(dx)*W+Math.abs(dy)*H)*1.08)/gap);
if(o.visible)for(let step=0;step<18;step++){
if([-1,1].every(k=>[-1,1].every(t=>inBoth(o.x+k*W*.43/o.z,o.y+t*H*.43/o.z))))break;
o.z*=1.07;
}
o.bx=o.x;o.by=o.y;o.callout=false;
const perp=Math.atan2(-dx,dy)+(dy<0?Math.PI:0);
if(o.visible&&available(o))place:for(const delta of [0,.35,-.35,Math.PI,1,-1,2,-2])for(const length of [1,1.35,1.68]){
const r=Math.max(narrow?57:62,base.z*.193)*length/base.z;
const x=o.x+r*Math.cos(perp+delta),y=o.y+r*Math.sin(perp+delta);
if(fits(x,y,25,25)){
o.bx=x;o.by=y;o.callout=true;boxes.push({x,y,r:25,h:25});break place;
}
}
// The overview draws only visible lenses. Defer all other coastlines.
if(o.visible||o===pair)prepareBays(o);
}
for(const o of interiors.values()){
  const anchor=majors[o.i];o.x=anchor.x;o.y=anchor.y;o.z=Math.max(base.z*4,Math.min(W,H)/(1.6*anchor.r));
  if(o===pair)prepareBays(o);
}
placeLinks(fits,boxes);paint();
}
function prepareBays(o){
// A pair belongs to a single immutable map. Only a new viewport changes its geometry.
const resized=o.width!==W||o.height!==H;
const pos=resized?arrangement(o.bays.length,W<492):null;
o.width=W;o.height=H;
o.bays.forEach((q,k)=>{
if(resized){
const [x,y,u,v]=pos[k],rx=.925*u*W/o.z,ry=.925*v*H/o.z;
q.x=o.x+(x-.5)*W/o.z;q.y=o.y+(y-.5)*H/o.z;q.rx=rx;q.ry=ry;
q.land=shore(q.x,q.y,rx,ry,k+o.j+4,.14);
q.z=Math.min(W*.307/rx,H*.462/ry);
q.b.style.maxWidth=Math.max(47,rx*o.z*(q.title.length>4?1.03:.99))+'px';
q.placed=null;
}
if(o!==pair||q.placed===q.pins)return;
const {rx,ry}=q;
if(!q.pins.length)build(q);
q.placed=q.pins;
for(const side of [-1,1]){
const line=q.pins.filter(a=>a.side===side);
const number=line.length;
line.forEach((a,n)=>{
let t=number>1?-1+2*n/(number-1):side*.9;
if(side===1)t=-t;
let yf=t*.73,xf=side*(.738*Math.sqrt(1-t*t*.84)+.027*Math.cos(a.id));
a.x=q.x+xf*rx;a.y=q.y+yf*ry;
a.yTxt=H/2+(number===1?t*.15:t*Math.min(.405,.11*number))*H;
a.edge=Math.max(.142,Math.abs(a.x-q.x)*q.z/W+(W>520?17:12)/W);
a.b.style.width=Math.floor(W*(.49-a.edge))+'px';
});
}
});
}
function camera(a,b,s){
const z=a.z*Math.pow(b.z/a.z,s);
const t=1-(1-s)*a.z/z;
return {x:blend(a.x,b.x,t),y:blend(a.y,b.y,t),z};
}
// Keep only the last drawn poses across island selections in this tab.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const poses=data.snapshot.poses??=new WeakMap();
const fleet=new Map(), nBase=data.base.length;
let drift=0, reveal=1, started=false;
function initDrift(now){
  started=true;
  const old=poses.get(shadow)||new Map();
  poses.set(shadow,fleet);
  const returning=[...old.values()].some(m=>m.family!==data.family&&m.p>0);
  for(const q of majors.slice(nBase)){
    const key=groups[q.j][0].key,prev=old.get(key);
    const p=prev?.p??(data.fresh?0:1);
    const wait=p>0?0:(returning?180:0)+(q.j-nBase)*95;
    fleet.set(key,prev?.to===1?{...prev,q}:{
      q,p,from:p,to:1,family:data.family,t:now+wait,ms:Math.max(200,1120*(1-p))
    });
  }
  for(const [key,m] of old){
    if(fleet.has(key)||!m.p)continue;
    const b=m.q.b.cloneNode(true);
    b.inert=true;b.tabIndex=-1;b.setAttribute('aria-hidden','true');
    b.style.pointerEvents='none';b.dataset.returning='';labels.append(b);
    const q={...m.q,b};
    fleet.set(key,m.to===0?{...m,q}:{
      q,p:m.p,from:m.p,to:0,family:m.family,t:now,ms:Math.max(140,420*m.p)
    });
  }
}
function stepDrift(){
  const now=performance.now();
  if(!started)initDrift(now);
  reveal=1;
  let moving=false;
  for(const [key,m] of fleet){
    const u=level||reduced.matches?1:ramp(m.t,m.t+m.ms,now);
    m.p=blend(m.from,m.to,u);
    if(!m.to&&!m.p){m.q.b.remove();fleet.delete(key);continue}
    if(m.p!==m.to)moving=true;
    reveal=Math.min(reveal,ramp(.84,1,m.to?m.p:1-m.p));
  }
  if(moving&&!drift)drift=frames.request(()=>{drift=0;paint()});
}
signal.addEventListener('abort',()=>frames.cancel(drift),{once:true});
function paint(){
if(!base||!W||signal.aborted||suspended)return;
stepDrift();
const v=progress,v1=Math.min(1,v),v2=Math.max(0,v-1);
const cam=lay=(v===0?base:v<=1?camera(base,pair,v):camera(pair,bay,v2)),z=cam.z;
ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
ctx.setTransform(dpr*z,0,0,dpr*z,(W/2-cam.x*z)*dpr,(H/2-cam.y*z)*dpr);
const sx=x=>W/2+(x-cam.x)*z,sy=y=>H/2+(y-cam.y)*z;
function label(b,x,y,alpha,usable,scale=1){
const hidden=alpha<.01;
if(hidden!==b.hidden)b.hidden=hidden;
if(hidden)return;
b.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%) scale('+scale+')';
b.style.opacity=alpha;b.inert=!usable;
}
function fill(p,c,a){ctx.globalAlpha=a;ctx.fillStyle=c;ctx.fill(p)}
function edge(p,c,a,r){ctx.globalAlpha=a;ctx.lineWidth=r/z;ctx.strokeStyle=c;ctx.stroke(p)}
function dot(x,y,r,c,a){ctx.beginPath();ctx.arc(x,y,r/z,0,Math.PI*2);ctx.globalAlpha=a;ctx.fillStyle=c;ctx.fill()}
function line(x,y,X,Y,opacity,c){const path=new Path2D();path.moveTo(x,y);path.lineTo(X,Y);edge(path,c,opacity,.92)}
function terrain(q,c,a,main){
const visible=main?1-ramp(.22,.93,v1):ramp(.12,.73,v1);
q.land.forEach((p,k)=>{
const colorAlpha=main?[.018,.115,.047,.039,.028]:[.052,.205,.063,.055,.038];
const lineAlpha=main?[.26,.68,.30,.29,.24]:[.24,.76,.37,.34,.26];
const detail=(k===1?1:visible);
if(detail*a<.001)return;if(k===1&&!main)fill(p,colors.paper,.85*a);
fill(p,c,a*detail*colorAlpha[k]);edge(p,c,a*detail*lineAlpha[k],k===1?(main?1.35:1.5):.87);
});
}
const show=1-ramp(.04,.56,v1), start=reveal*(1-ramp(0,.29,v1));
// One pose drives the five coastlines, article count, name and hit area.
for(const m of fleet.values()){
  const q=m.q,parent=majors[m.family],p=m.p;
  const x=blend(parent.x,q.x,p),y=blend(parent.y,q.y,p),scale=.52+.48*p;
  q.pose={x,y,scale,p};
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);ctx.translate(-q.x,-q.y);
  terrain(q,colors[theme(m.family)],ramp(0,.38,p)*(1-.58*ramp(.35,1,v1)),true);
  ctx.restore();
  label(q.b,sx(x),sy(y),q.tagged?show*ramp(.38,.78,p):0,!!m.to&&!level&&p>=.60,scale*(1+.16*v1));
}
for(const q of majors.slice(0,nBase)){
terrain(q,colors[theme(q.j)],1-.58*ramp(.35,1,v1),true);
label(q.b,sx(q.x),sy(q.y),q.tagged?show:0,level===0,1+.16*v1);
}
if(origin>=0&&origin<nBase&&reveal<1)edge(majors[origin].land[1],colors[theme(origin)],1-reveal,2.4);
if(start&&(origin>=0||shown)){
  for(const q of majors){
    if(q.j===origin||(shown&&involves(shown,q.j)))edge(q.land[1],colors[theme(q.j)],start,2.4);
  }
  for(const o of pairs){
    if(!available(o)||(origin<0&&shown!==o))continue;
    ctx.save();
    if(o.visible){
      ctx.clip(majors[o.i].land[1]);fill(majors[o.j].land[1],colors.sel,start*(shown===o?.27:.12));
    }else if(o.bridge){
      ctx.setLineDash([4/z,5/z]);
      edge(o.bridge,colors.sel,start*(shown===o?.96:.68),shown===o?2:1.45);
    }
    ctx.restore();
  }
}
for(const o of layers){
const chosen=o===pair, focus=chosen?v1:0, opacity=chosen?1:1-ramp(.15,.6,v1);
if(o.b)label(o.b,sx(o.bx),sy(o.by),o.callout?start:0,level===0&&reveal>=.96);
if(o.callout&&o.visible&&start>0)line(o.x,o.y,o.bx,o.by,.70*start,colors.sel);
if(!chosen&&(!o.visible||!available(o)))continue;
for(const q of o.bays){
const is=q===bay,detail=chosen&&is?v2:0,amount=reveal*(o.visible?1:ramp(.18,.75,focus))*opacity*(is?1:1-.91*ramp(.08,.98,v2));
if(amount>.003)terrain(q,q.color,amount,false);
const names=ramp(.72,.97,focus)*(1-(is?0:1)*ramp(.03,.48,v2));
label(q.b,sx(q.x),sy(q.y),names,level===1&&(!frame||progress<=1),.80+.2*names+.10*detail);
const pins=amount*ramp(.56,.97,focus)*(is?1:1-ramp(.12,.91,v2)),text=ramp(.42,.98,detail);
const rad=blend(W<480?2.65:3.35,5.6,detail);
for(const a of q.pins){
if(pins>0){
const selected=is&&a===active;
const c=a.third>=0?colors[theme(a.third)]:colors.sel;
if(text>.001){
const edgeX=W*(.5+a.edge*a.side);
line(a.x,a.y,cam.x+(edgeX-W/2)/z,cam.y+(a.yTxt-H/2)/z,.71*text,c);
}
if(selected&&detail)dot(a.x,a.y,rad+5,colors.sel,.27*pins*detail);
dot(a.x,a.y,rad+1.35,colors.paper,.95*pins);
dot(a.x,a.y,rad,c,.98*pins);
if(a.third>=0)dot(a.x,a.y,rad*.52,colors.paper,pins);
}
if(text>0||!a.b.hidden)label(a.b,W*(.5+(.49+a.edge)*.5*a.side),blend(sy(a.y),a.yTxt,text),text,level===2);
}
}
}
ctx.globalAlpha=1;
}
function heading(){
const picked=!level&&origin>=0;
insideButton.hidden=!picked;
returnButton.textContent=origin<0?'島の全景へ戻る':name(data.family)+'の島へ戻る';
root.dataset.level=String(level);
head.classList.toggle('picked',picked);home.hidden=!picked||data.depth<2;
library.hidden=!picked;
if(picked)listHead.textContent=name(origin)+'の '+sets[origin].size+'記事';
chooser.hidden=level!==0||majors.every(q=>q.tagged);
peek.hidden=!!level||!shown;spill.hidden=!!level||origin<0;
title.textContent=level?pair.label:picked?name(origin)+'の周辺':'島の全景';
count.textContent=level===0?groups.length+'島':(level===1?pair.ids.length:bay.ids.length)+'記事';
back.hidden=!level&&!picked;back.textContent=level===2?(pair.interior?'← 小島':'← 重なり'):level===1&&origin>=0?'← 周辺':!level&&data.depth>1?'← 戻る':'← 全景';
key.textContent=level===0?(picked?(pairs.some(available)?(groups.length>data.base.length?name(data.family)+'から '+groups.slice(data.base.length).map(g=>g[0].name).join('・')+' が独立':'数字は共通記事数'):'共通記事のある島はありません'):'島名で周囲を探索 · 数字は共通記事数'):
level===1?'小島は話題・点は記事'+(pair.bays.some(b=>b.ids.length>12)?'（最大12点）':''):'記事名を選択';
extra.textContent=level===0?'': '○ 他の島にも所属';
route.hidden=level!==0||!pairs.some(available);route.value='';
pager.replaceChildren();pager.hidden=level!==2||bay.ids.length<=12;
if(!pager.hidden){
const pages=Math.ceil(bay.ids.length/12);
function turn(delta){
if(frame)return;
bay.page=(bay.page+pages+delta)%pages;build(bay);layout();heading();select(bay.pins[0]);
pager.querySelector(delta===1?'button:last-child':'button').focus({preventScroll:true});
}
pager.append(button('前へ',()=>turn(-1)),document.createTextNode(' '+(bay.page+1)+' / '+pages+' '),button('次へ',()=>turn(1)));
}
remember({level,pair:level?pair.ident:'',bay:level===2?bay.title:''});
}
function travel(to,started=performance.now()){
if(to<0||signal.aborted||suspended)return;
frames.cancel(frame);
const start=progress,t0=started,ms=Math.abs(to-start)*(Math.max(start,to)>1?670:940);
level=to;heading();
if(to<2)article.hidden=true;
function stop(){
progress=to;frame=0;paint();
if(level===2)select(active);
const focus=level===0?(origin>=0?majors[origin].b:(pair.callout?pair.b:pair.overflow||route)):level===1&&start>1?bay.b:back;
if(focus && !shadow.host.closest('[hidden]'))focus.focus({preventScroll:true});
}
if(ms<30||matchMedia('(prefers-reduced-motion:reduce)').matches){stop();return}
function tick(t){
const t1=Math.min(1,Math.max(0,(t-t0)/ms));
if(t1>=1){stop();return}
// Ease in a little earlier for the first descent; keep its duration and smooth endpoints.
const u=start===0&&to===1?t1+.6*t1*Math.pow(1-t1,10):t1;
progress=blend(start,to,u*u*u*(10+u*(-15+6*u)));
paint();frame=frames.request(tick);
}
frame=frames.request(tick);
}
function enter(o){
if(frame||level!==0||!o||signal.aborted)return;
// Start on the animation timeline of this interaction, before preparing the pins.
const now=performance.now(),tick=document.timeline?.currentTime;
const start=Number.isFinite(tick)&&tick<=now&&now-tick<20?tick:now;
pair=o;bay=null;tapped=null;
if(!base||view.clientWidth!==W||view.clientHeight!==H)layout();
else prepareBays(o);
travel(1,start);
}
function openIslandArticle(id){
  if(level||frame)return;
  pair=interiors.get(origin);bay=pair?.bays.find(q=>q.ids.includes(id));if(!bay)return;
  bay.page=Math.floor(bay.ids.indexOf(id)/12);
  build(bay);prepareBays(pair);
  active=bay.pins.find(pin=>pin.id===id);
  travel(2);
}
function expand(q,a){
if(level!==1||(frame&&progress>1))return;
bay=q;active=a||q.selected||q.pins.find(v=>v.third>=0&&data.titles[v.id].includes(q.title))||q.pins[0];
travel(2);
}
function select(a){
if(!a||level!==2)return;
active=bay.selected=a;
for(const pin of bay.pins)pin.b.setAttribute('aria-pressed',String(pin===active));
const t=data.titles[a.id],link=$('article a'),details=$('article div');
article.hidden=false;link.textContent=t;link.href=articleURL(a.id);link.target='_blank';link.rel='noopener noreferrer';
excerpt.textContent=data.snapshot.pages[a.id].excerpt;excerpt.hidden=!excerpt.textContent;
details.replaceChildren();
for(const j of new Set([pair.i,pair.j,...range(groups.length)])){
const hits=matches(j,a.id);if(!hits.length)continue;
const b=make('span',name(j)+'島　'+hits.map(t=>t.name).join('・'));
b.style.setProperty('--flag','var(--'+theme(j)+')');details.append(b);
}
remember({id:data.ids[a.id]});paint();
}
function target(e){
if(frame||!lay)return;
const box=canvas.getBoundingClientRect(),x=(e.clientX-box.left)*W/box.width,y=(e.clientY-box.top)*H/box.height;
const inside=q=>ctx.isPointInPath(q.land[1],x*dpr,y*dpr);
const dist=a=>Math.hypot(W/2+(a.x-lay.x)*lay.z-x,H/2+(a.y-lay.y)*lay.z-y);
if(level===0){
if(reveal<1){
  for(const q of majors){
    const m=q.pose;
    if(m&&m.p<.60)continue;
    ctx.save();
    if(m){ctx.translate(m.x,m.y);ctx.scale(m.scale,m.scale);ctx.translate(-q.x,-q.y)}
    const valid=inside(q);ctx.restore();
    if(valid)return ()=>q.b.click();
  }
  return;
}
const o=pairs.filter(p=>p.visible&&available(p)&&inside(majors[p.i])&&inside(majors[p.j])).sort((a,b)=>dist(a)-dist(b))[0];
if(o)return Object.assign(()=>visit(o,e),{preview:o});
const island=majors.find(inside);if(island)return ()=>island.b.click();
}
if(level===1){
const f=pair.bays.find(inside);
if(f){const near=f.pins.find(a=>dist(a)<9);return ()=>expand(f,near)}
}
if(level===2){const near=bay.pins.find(a=>dist(a)<15);if(near)return ()=>select(near)}
}
canvas.onclick=e=>target(e)?.();
const hoverCard=make('aside','','map-preview');
hoverCard.hidden=true;view.append(hoverCard);
const closePreview=()=>{hoverCard.hidden=true;};
function previewAt(id,trigger){
  if(id==null||frame||!trigger){closePreview();return}
  const p=data.snapshot.pages[id];
  hoverCard.replaceChildren(make('strong',p.title),make('p',p.excerpt));
  const target=trigger.getBoundingClientRect(), bounds=view.getBoundingClientRect();
  hoverCard.hidden=false;
  hoverCard.style.left=Math.max(4,Math.min(bounds.width-hoverCard.offsetWidth-4,target.left-bounds.left))+'px';
  hoverCard.style.top=(target.top-bounds.top>hoverCard.offsetHeight+8
    ? target.top-bounds.top-hoverCard.offsetHeight-5
    : Math.min(bounds.height-hoverCard.offsetHeight-4,target.bottom-bounds.top+5))+'px';
}
function previewPin(e){
  if(e.pointerType==='touch')return;
  const pin=e.target.closest?.('.caption');
  if(pin)previewAt(Number(pin.dataset.id),pin);else closePreview();
}
labels.addEventListener('pointerover',previewPin,{signal});
labels.addEventListener('pointerout',closePreview,{signal});
labels.addEventListener('focusin',previewPin,{signal});
labels.addEventListener('focusout',closePreview,{signal});
root.addEventListener('click',closePreview,{signal});
canvas.onpointermove=e=>{
  const action=target(e);
  if(!shown&&action?.preview&&e.pointerType==='mouse')showPair(action.preview);
  canvas.style.cursor=action?'pointer':'';
};
root.onkeydown=e=>{if(e.key==='Escape'&&(level||origin>=0||shown)){
e.preventDefault();e.stopPropagation();
if(level)travel(level-1);else if(origin>=0)clearOrigin();else showPair(null);
}};
route.onchange=()=>{if(route.value){
  const o=pairs[Number(route.value)];
  enter(o);
}};
shadow.append(make('style',styles));map.before(root);
const initial=saved();
if(initial.level){
pair=layers.find(o=>o.ident===initial.pair);
if(pair){
level=1;
if(initial.level===2){
bay=pair.bays.find(f=>f.title===initial.bay);
if(bay){
const place=bay.ids.findIndex(i=>data.ids[i]===initial.id);
bay.page=Math.floor(Math.max(0,place)/12);build(bay);
active=bay.pins[Math.max(0,place)%12];level=2;
}
}
}
}
if(pair&&!available(pair)){level=0;pair=null}
setOrigin();progress=level;heading();layout();
if(level===2)select(active);
function checkSize(){
  if(view.clientWidth&&(view.clientWidth!==W||view.clientHeight!==H||
    dpr!==Math.min(2.5,devicePixelRatio||1)))layout();
}
const palette={get matches(){return document.documentElement.dataset.appearance==='dark'}};
let dark=palette.matches;
function activateView(activationSignal){
  const activeSignal=AbortSignal.any([signal,activationSignal]);
  if(activeSignal.aborted)return;
  const wasSuspended=suspended;suspended=false;
  // Settle the selected destination only when it becomes visible again.
  if(wasSuspended){
    progress=level;
    const now=performance.now();
    for(const m of fleet.values())m.t=now-m.ms-1;
    if(dark!==palette.matches){colors={};dark=palette.matches;layout()}
    else{checkSize();paint()}
    if(level===2)select(active);
  }
  const resize=new ResizeObserver(()=>{if(!activeSignal.aborted)checkSize()});resize.observe(view);
  window.addEventListener('resize',checkSize,{signal:activeSignal});
  window.addEventListener('vivia-appearance-change',()=>{dark=palette.matches;colors={};layout()},{signal:activeSignal});
  activeSignal.addEventListener('abort',()=>{
    suspended=true;resize.disconnect();frames.cancel(frame);frame=0;
    frames.cancel(drift);drift=0;clearTimeout(hoverTimer);
  },{once:true});
}
return activateView;
}
const done=new WeakSet();
function labelMap(root){
if(done.has(root))return;
const head=root.querySelector('.subhead');
const title=head?.querySelector('h3'),count=head?.querySelector('small'),back=head?.querySelector('.back');
if(!title||!count||!back)return;
done.add(root);
const names=[...root.querySelectorAll('button.big > span')].map(n=>n.textContent);
const labels=new Map();
names.forEach((a,i)=>names.slice(i+1).forEach(b=>
labels.set(a+'島 × '+b+'島',a+'と'+b+'のあいだ')));
for(const option of root.querySelectorAll('footer select option')){
const match=option.textContent.match(/^(.*)（(\d+記事)）$/u);
if(match&&labels.has(match[1]))option.textContent=labels.get(match[1])+'（共通'+match[2]+'）';
}
for(const b of root.querySelectorAll('.cover')){
const match=b.getAttribute('aria-label')?.match(/^(.*) (共通\d+記事に近づく)$/u);
if(match&&labels.has(match[1]))b.setAttribute('aria-label',labels.get(match[1])+' '+match[2]);
}
const style=document.createElement('style');
style.textContent=`
#coastzoom .subhead:has(> .back:not([hidden])){
display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto) minmax(0,1fr);gap:4px;
}
#coastzoom .subhead>.back{justify-self:start}
#coastzoom .subhead>small{justify-self:end}
#coastzoom .subhead>.back:not([hidden])+h3{
text-align:center;white-space:normal;text-wrap:balance;overflow-wrap:anywhere;
word-break:auto-phrase;max-width:min(72vw,calc(100vw - 300px));
}
@media(max-width:530px){
#coastzoom .subhead:has(> .back:not([hidden])){
grid-template-columns:minmax(max-content,1fr) minmax(0,auto) minmax(max-content,1fr);
}
#coastzoom .subhead>.back:not([hidden])+h3{max-width:calc(100vw - 220px)}
}
`;
root.append(style);
function apply(){
const next=labels.get(title.textContent);
if(!next)return;
title.textContent=next;
if(['← 全景','← 周辺'].includes(back.textContent)&&/^\d+記事$/.test(count.textContent))count.textContent='共通'+count.textContent;
}
apply();
return activationSignal=>{
  const activeSignal=AbortSignal.any([signal,activationSignal]);
  if(activeSignal.aborted)return;
  const obs=new MutationObserver(apply);obs.observe(title,{childList:true});
  activeSignal.addEventListener('abort',()=>obs.disconnect(),{once:true});apply();
};
}
const activateView=enhance(shadow,map,data,signal);
const activateLabel=labelMap(shadow.getElementById('coastzoom'));
return activeSignal=>{activateView(activeSignal);activateLabel?.(activeSignal)};
}
