// 図鑑: every shelf page as a card on a white sheet, with the grid and the order adjustable.
// A card is one of three kinds: a figure with its title, a title with its opening words,
// or a title alone.
// Ported from the vivia. project user script (the 図鑑 tab).
// There is no picture here, so the whole screen is React: the settings and how many cards are
// shown are its state, and the head line, the controls and the cards follow from them.
import { createElement as h, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {sourceURL} from '../../data/articles.js';
import {SORTS,WORDS,RATIOS,GRID_DEFAULTS,naturalOrder,sortRecords,gridSettings,gridStyle,thumbURL,tidyExcerpt} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';

const KEY='vivia-reader-zukan-v1',STEP=120;
const css=`
:host{display:block}
.zukan{box-sizing:border-box;width:100%;max-width:1184px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;background:var(--vv-paper);color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui);--zk-ink:#263d30;--zk-subtle:#46614c}
.zukan *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.zukan-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.zukan-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.zukan-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.zukan-controls{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;margin:0 0 14px;padding:8px 10px;border:1px solid var(--vv-rule);border-radius:7px;background:var(--vv-field);color:var(--zk-subtle);font:12px/1.5 var(--vv-sans,system-ui);accent-color:var(--vv-accent)}
.zukan-controls label{display:inline-flex;align-items:center;gap:6px;min-height:32px}
.zukan-controls :is(select,button){font:inherit;color:var(--zk-ink);background:#fff;border:1px solid var(--zk-subtle);border-radius:5px;padding:4px 8px;min-height:30px}
.zukan-controls button{cursor:pointer;white-space:nowrap}
.zukan-controls input[type=range]{width:110px}
.zukan-controls input:disabled{opacity:.45}
.zukan-controls output{min-width:40px;font-variant-numeric:tabular-nums}
.zukan-grid{display:grid;grid-template-columns:var(--columns);gap:var(--gap);margin:0;padding:0;list-style:none}
.zukan-card{display:grid;grid-template-columns:minmax(0,1fr);min-width:0}
.zukan-card::before{content:'';grid-area:1/1;align-self:start;width:100%;aspect-ratio:var(--ratio);pointer-events:none;visibility:hidden}
.zukan-card>a{position:relative;grid-area:1/1;display:flex;flex-direction:column;min-width:0;padding:10px 11px 8px;overflow:hidden;border:1px solid transparent;border-radius:6px;background:var(--face);color:var(--zk-ink);text-decoration:none;--face:var(--vv-field,#E9EEE3)}
.zukan-card>a:hover{border-color:var(--zk-subtle)}
.zukan-card .title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;flex:none;font:600 15px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.zukan-card :is(.figure,.description){flex:1;contain:size;min-height:0;overflow:hidden}
.zukan-card .description{margin-top:6px;color:var(--zk-subtle);font:13px/1.65 var(--vv-sans,system-ui);overflow-wrap:anywhere;-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 2.6em),transparent calc(100% - .4em));mask-image:linear-gradient(180deg,#000 calc(100% - 2.6em),transparent calc(100% - .4em))}
.zukan-card .description.quote{padding-left:8px;border-left:2px solid #c9d2c2;font-family:var(--vv-serif,serif)}
.zukan-card .figured{padding:0;--face:#fff;border-color:#e3e7dc}
.zukan-card .figured .figure{order:-1;border-bottom:1px solid #e3e7dc}
.zukan-card .figure img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}
.zukan-card .figured .title{-webkit-line-clamp:2;margin:6px 20px 7px 9px;font-size:14px}
.zukan-card .bare{justify-content:center}
.zukan-card .bare .title{-webkit-line-clamp:4;flex:0 1 auto;min-height:0;font-size:16px;line-height:1.55}
.zukan-card .bare .title::before{content:'';display:block;width:22px;margin-bottom:9px;border-top:2px solid #c9d2c2}
.zukan-card .out{position:absolute;right:3px;bottom:2px;padding:0 4px;border-radius:3px;background:var(--face);color:var(--zk-subtle);font:11px/1.5 var(--vv-sans,system-ui);opacity:0}
.zukan-card>a:hover .out,.zukan-card>a:focus-visible .out{opacity:1}
@media(hover:none){.zukan-card .out{display:none}}
.zukan-card .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.zukan :is(a,button,select,input):focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.zukan-more{height:1px}
@media(max-width:700px){.zukan-controls input[type=range]{width:84px}}
@media(pointer:coarse){.zukan-controls label,.zukan-controls :is(select,button){min-height:44px}}
@media(forced-colors:active){.zukan-card>a{border-color:CanvasText}.zukan-card .description{-webkit-mask-image:none;mask-image:none}}
`;

const COLUMNS=[['auto','自動'],...Array.from({length:11},(_,i)=>[String(i+2),(i+2)+'列'])];

// A reviewed article opens in 試読; every other page opens its public source in a new tab.
function Card({page,reviewed}){
  // A figure that cannot be read gives way to the opening words.
  const [failed,setFailed]=useState(false);
  const figure=page.image&&!failed,words=figure?null:tidyExcerpt(page.title,page.excerpt);
  const out=reviewed?{href:'#shidoku/'+page.id}:{href:sourceURL(page.title),target:'_blank',rel:'noopener'};
  return h('li',{className:'zukan-card'},h('a',{title:page.title,...out,className:figure?'figured':words.text?'':'bare'},
    h('span',{className:'title'},page.title),
    figure?h('span',{className:'figure'},h('img',{alt:'',loading:'lazy',decoding:'async',referrerPolicy:'no-referrer',onError:()=>setFailed(true),src:thumbURL(page.image)})):
      words.text?h('span',{className:words.quote?'description quote':'description'},words.text):null,
    reviewed?null:h('span',{className:'sr'},'（新しいタブで開く）'),
    reviewed?null:h('span',{className:'out','aria-hidden':'true'},'↗')));
}

function Zukan({shadow,records,reviewed,signal,lifecycle}){
  const wrap=useRef(null),head=useRef(null),more=useRef(null),controls=useRef(null);
  const view=shadow.ownerDocument.defaultView;
  // The grid and the order are a display preference of this browser, kept in local storage.
  const [settings,setSettings]=useState(()=>{try{return gridSettings(JSON.parse(view.localStorage.getItem(KEY)))}catch{return gridSettings(null)}});
  // `drawn` counts the times the cards were laid out anew; cards are added 120 at a time after that.
  const [drawn,setDrawn]=useState(0),[shown,setShown]=useState(STEP),[live,setLive]=useState(null);
  const direction=settings.order||naturalOrder(settings.sort),asc=direction==='asc';
  const items=useMemo(()=>sortRecords(records,settings.sort,direction),[records,settings.sort,direction]);
  const count=Math.min(items.length,shown),rest=useRef(false);rest.current=count<items.length;
  const change=(next,again)=>{
    try{view.localStorage.setItem(KEY,JSON.stringify(next))}catch{}
    setSettings(next);if(again){setDrawn(drawn+1);setShown(STEP)}
  };
  const set=key=>event=>{const next=gridSettings({...settings,[key]:event.target.value,...(key==='sort'?{order:''}:{})});change(next,next.sort!==settings.sort)};
  useLayoutEffect(()=>{
    withInfo('zukan',attachFullscreen({scene:wrap.current,head:head.current,root:shadow,signal,lifecycle,label:'図鑑',sheet:true,doc:shadow.ownerDocument}),signal);
    const onActivate=lifecycle?.onActivate??(start=>start(signal));
    onActivate(active=>setLive(active));
  },[]);
  // More cards as the end of the grid approaches the viewport, while the screen is active.
  useEffect(()=>{
    if(!rest.current||!live||live.aborted)return;
    const watch=new view.IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting))return;
      flushSync(()=>setShown(n=>n+STEP));
      if(!rest.current)watch.disconnect();
    },{rootMargin:'1200px 0px'});
    watch.observe(more.current);
    const stop=()=>watch.disconnect();live.addEventListener('abort',stop,{once:true});
    return ()=>{watch.disconnect();live.removeEventListener('abort',stop)};
  },[drawn,live]);
  // A range keeps its place in the element, not in an attribute, as it did before.
  useLayoutEffect(()=>{for(const input of controls.current.querySelectorAll('input[data-key]'))input.value=String(settings[input.dataset.key])});
  const shape=gridStyle(settings);
  const select=(key,options)=>h('select',{'data-key':key,value:String(settings[key]),onChange:set(key)},options.map(([value,label])=>h('option',{key:value,value},label)));
  const range=(key,min,max,disabled)=>[
    h('input',{key:'i',type:'range',min:String(min),max:String(max),step:'1','data-key':key,disabled,onInput:set(key)}),
    h('output',{key:'o','data-value':key},settings[key]+'px')];
  return h(Fragment,null,
    h('style',null,css),
    h('section',{className:'zukan',ref:wrap},
      h('header',{className:'zukan-head',ref:head},h('h2',null,'図鑑'),
        h('p',null,records.length+'ページ · '+SORTS.find(([key])=>key===settings.sort)[1]+'・'+WORDS[settings.sort][asc?0:1])),
      h('div',{className:'zukan-controls',role:'group','aria-label':'図鑑の表示設定',ref:controls},
        h('label',null,'並べ替え',select('sort',SORTS)),
        h('label',null,'並び順',h('button',{type:'button',title:'クリックで'+(asc?'降順':'昇順')+'に切り替え',onClick:()=>{
          const next=asc?'desc':'asc';change({...settings,order:next===naturalOrder(settings.sort)?'':next},true)}},
          (asc?'昇順':'降順')+'（'+WORDS[settings.sort][asc?0:1]+'）')),
        h('label',null,'列数',select('columns',COLUMNS)),
        h('label',null,'サイズ',range('size',100,400,settings.columns!=='auto')),h('label',null,'縦横比',select('ratio',RATIOS)),h('label',null,'間隔',range('gap',2,32,false)),
        h('button',{type:'button',onClick:()=>change(gridSettings(null),settings.sort!==GRID_DEFAULTS.sort||settings.order!=='')},'初期化')),
      h('ul',{className:'zukan-grid',style:{'--columns':shape.columns,'--ratio':shape.ratio,'--gap':shape.gap}},
        items.slice(0,count).map(page=>h(Card,{key:drawn+':'+page.id,page,reviewed:reviewed.has(page.id)}))),
      h('div',{className:'zukan-more',ref:more})));
}

// records: see zukanRecords. reviewed: ids with a published trial-reading body.
export function mountZukan(panel,records,{signal,lifecycle,reviewed=new Set()}={}){
  const doc=panel.ownerDocument;
  const host=doc.createElement('section');host.id='vivia-zukan';host.setAttribute('aria-label','図鑑');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Zukan,{shadow,records,reviewed,signal,lifecycle})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
