// 観測: the growth of Scrapbox's view counters, as numbers and bars. There is no picture here, so the
// whole screen is React: the period chosen is its only state, and the report follows from it.
import { createElement as h, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {attachInfo} from '../../ui/info.js';

// Same URL form as data/articles.js sourceURL; kept local so this module reads no article data.
const sourceURL=title=>'https://scrapbox.io/vivia/'+encodeURIComponent(title.replace(/ /g,'_'));
// Project-maintenance pages are not articles; keep them out of the ranking.
const hidden=/^(?:custom-scripts|ymgc)$/i;
const dateKey=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const ROW={display:'grid',gridTemplateColumns:'minmax(0,2fr) minmax(0,3fr) 48px',gap:'12px',alignItems:'center',margin:'8px 0',overflowWrap:'anywhere'};
const TRACK={background:'var(--vv-sage)',height:'8px',borderRadius:'999px',overflow:'hidden'};

function Bars({title,items}){
  const max=Math.max(1,...items.map(x=>x[1]));
  return h(Fragment,null,h('h2',null,title),items.map(([label,value,display,href],i)=>h('div',{key:i,style:ROW},
    href?h('a',{href,target:'_blank',rel:'noopener noreferrer',style:{color:'inherit'}},label):h('span',null,label),
    h('div',{style:TRACK},h('div',{style:{background:'var(--vv-control)',height:'100%',borderRadius:'999px',width:100*value/max+'%'}})),
    h('span',null,display??String(value)))));
}
// What the chosen period holds: the totals, then the days, the hours and the pages that grew most.
function Report({latest,history,period}){
  const cutoff=Date.parse(latest.at)-period*86400000;
  const rows=history.filter(r=>Date.parse(r.start)>=cutoff);
  if(!rows.length)return h('p',null,'差分は次回取得以降に表示されます。');
  const days=new Map(),articles=new Map(),hours=Array.from({length:24},()=>({sum:0,n:0}));
  let total=0,old=0,resets=0,gaps=0;
  for(const r of rows){
    const d=dateKey(r.end);let sum=0;
    for(const c of r.changes){
      sum+=c.delta;if(c.ageDays>=90)old+=c.delta;
      const prev=articles.get(c.id);articles.set(c.id,{title:latest.pages[c.id]?.title||c.title,delta:(prev?.delta||0)+c.delta});
    }
    total+=sum;resets+=r.resets;days.set(d,(days.get(d)||0)+sum);
    const duration=Date.parse(r.end)-Date.parse(r.start);
    if(duration<=90*60000 && duration>=30*60000){
      const hour=(new Date(r.end).getUTCHours()+9)%24;hours[hour].sum+=sum;hours[hour].n++;
    }else gaps++;
  }
  return h(Fragment,null,
    h('p',null,'閲覧増分 '+total.toLocaleString()+' ／ 閲覧増加記事 '+articles.size+' ／ 90日以上の旧記事の増分 '+old),
    h('p',null,'観測区間 '+rows.length+' ／ 時間帯集計から除外した区間 '+gaps+' ／ カウンター減少 '+resets),
    h(Bars,{title:'日別閲覧増分（取得時点の日付）',items:[...days.entries()].sort()}),
    h(Bars,{title:'時間帯別・1観測区間平均（JST・取得終了時刻）',items:hours.flatMap((x,i)=>x.n?[[i+'時',x.sum/x.n,(x.sum/x.n).toFixed(1)]]:[])}),
    h(Bars,{title:'閲覧増加ランキング',items:[...articles.values()].filter(a=>!hidden.test(a.title)).sort((a,b)=>b.delta-a.delta).slice(0,30).map(a=>[a.title,a.delta,undefined,sourceURL(a.title)])}),
    h('p',null,'欠測区間・新規記事の初回カウンター・減少カウンターは正確な増分を推定できません。時刻は実際の閲覧時刻ではありません。'));
}
// `waiting` while the first snapshot has not been taken; `latest` and `history` once they are read.
function Observe({waiting,latest,history}){
  const [period,setPeriod]=useState(7);
  return h(Fragment,null,
    h('h1',null,'観測 — vivia. 本体'),
    h('p',null,'Scrapboxの閲覧カウンターの増分。個人・流入元は識別しません。'),
    waiting?h('p',null,'初回の観測データを収集中です。'):null,
    latest&&history?h(Fragment,null,
      h('p',null,'最終取得：'+new Date(latest.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST ／ '+Object.keys(latest.pages).length+' 記事'),
      h('div',null,h('select',{'aria-label':'集計期間',value:period,onChange:event=>setPeriod(Number(event.target.value))},[7,30,90].map(d=>h('option',{key:d,value:d},d+'日間')))),
      h('div',null,h(Report,{latest,history,period}))):null);
}

export async function mount(panel,signal) {
  signal?.throwIfAborted();
  const holder=document.createElement('div');
  holder.style.cssText='padding:clamp(16px,4vw,42px);max-width:1000px;margin:auto;line-height:1.5;font-variant-numeric:tabular-nums';
  // The i stands top right, above the report; React draws the report under it.
  const bar=document.createElement('div'),sheet=document.createElement('div');
  bar.style.cssText='display:flex;justify-content:flex-end;height:44px;margin:-8px 0 -36px';
  holder.append(bar,sheet);panel.replaceChildren(holder);
  if(signal)attachInfo({id:'observe',host:bar,signal});
  const root=createRoot(sheet);
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
  // Each stage is drawn before the next read begins, as the screen was before.
  const show=props=>flushSync(()=>root.render(h(Observe,props)));
  show({});
  const response=await fetch('./analytics/latest.json',{cache:'no-store',signal});
  signal?.throwIfAborted();
  if(response.status===404){show({waiting:true});return;}
  if(!response.ok)throw Error('snapshot');
  const latest=await response.json();
  signal?.throwIfAborted();
  const h2=await fetch('./analytics/history.json',{cache:'no-store',signal});
  if(!h2.ok)throw Error('history');
  const history=await h2.json();
  signal?.throwIfAborted();
  show({latest,history});
}
