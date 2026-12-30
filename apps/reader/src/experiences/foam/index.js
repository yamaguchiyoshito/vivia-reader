// 泡沫 (prototype): every page a bubble, every link a film two bubbles share (DESIGN.md, 泡沫).
// The picture is ./scene.js. What stands around it (head line, icons, sheet, legend, the band of
// days) is React and the shared parts of ../../ui/parts.js.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {foamModel,headline,dayLabel} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {foamScene,BAND} from './scene.js';
import {GROUND} from './render.js';
import {ViewHead,IconButton,Legend,PARTS_CSS} from '../../ui/parts.js';

const NAME='泡沫';
const FOAM_CSS=`
:host{display:block}
.foam{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.foam *{box-sizing:border-box}
.foam-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:${GROUND};touch-action:pan-y;cursor:pointer}
.foam.narrow .foam-stage{aspect-ratio:3/4}
.foam-stage:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.foam-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;transition:opacity .9s ease}
.foam-stage canvas[data-ready=false]{opacity:0}
.foam-card{left:16px;bottom:16px;width:min(320px,calc(100% - 24px));max-height:calc(100% - 32px);overflow:auto;cursor:default}
.foam.narrow .foam-card{left:8px;right:8px;bottom:8px;width:auto;max-width:none;max-height:52%}
.foam-card a{min-height:44px;line-height:44px;margin-top:0}
.foam-card p{margin:6px 0 0;font-size:12px;line-height:1.5;color:var(--sheet-quiet)}
.foam-card ul{margin:0 -44px 0 -14px;padding:0;list-style:none}
.vv-sheet.foam-card ul button{position:static;display:block;width:100%;min-height:44px;height:auto;padding:6px 14px;border-radius:0;color:var(--sheet-ink);font:500 13px/1.5 var(--vv-serif,serif);text-align:left;overflow-wrap:anywhere}
@media(hover:hover){.vv-sheet.foam-card ul button:hover{background:rgba(241,238,229,.08)}}
.foam-legend{width:min(400px,calc(100% - 24px));cursor:default}
.foam-time{display:flex;align-items:center;gap:12px;margin-top:8px;font-size:11px;color:var(--vv-muted);font-variant-numeric:tabular-nums}
.foam-time .vv-icon{margin:0 -8px 0 -12px}
.foam-time .vv-icon svg{width:17px;height:17px}
.foam-play [data-go]{fill:currentColor}
.foam-play [data-halt],.foam-play[aria-pressed=true] [data-go]{display:none}
.foam-play[aria-pressed=true] [data-halt]{display:inline}
.foam-pace [data-each],.foam-pace[aria-pressed=true] [data-all]{display:none}
.foam-pace[aria-pressed=true] [data-each]{display:inline}
.foam-time .vv-icon:disabled{opacity:.35;cursor:default}
.foam-band{position:relative;flex:1;min-width:0;height:44px}
.foam-band i{position:absolute;left:0;right:0;top:20px;height:4px;border-radius:2px;background:linear-gradient(90deg,var(--vv-sage,#B9C8AE) var(--foam-at,100%),color-mix(in srgb,var(--vv-sage,#B9C8AE) 28%,transparent) var(--foam-at,100%))}
.foam-band input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.foam-band:focus-within{outline:2px solid var(--vv-focus,#354c3d);outline-offset:2px;border-radius:6px}
.foam.big .foam-stage{aspect-ratio:auto}
@media(prefers-reduced-motion:reduce){.foam-stage canvas{transition:none}}
`;
const svg=(...paths)=>h('svg',{viewBox:'0 0 18 18','aria-hidden':'true'},...paths);

function Foam({model,catalog,signal,lifecycle,shadow}){
 const reviewed=useMemo(()=>new Set((catalog??[]).map(entry=>entry.id)),[catalog]);
 const legendItems=useMemo(()=>[
  ['泡','ページ一枚が泡一つです。大きさは文字の数。'],
  ['膜','リンクした二枚は、一枚の膜を分けあいます。'],
  ['白さ','分けあう膜が多いページほど、白く濁ります。'],
  ['場所','十分のうちに続けて書いたページは、同じ場所に湧きます。リンクした泡は寄りあいます。塊の数も山の高さも、決めていません。'],
  ['動き','再生すると、書いた順に湧きます。寄る速さと膜が一枚になる動きは泡のふるまいで、データではありません。'],
  ['景色','水面、光、池の中のどこに湧くかは景色で、データではありません。'],
  ...(model.asOf?[['時点',dayLabel(model.asOf)+' に数えたページです。']]:[])
 ],[model]);
 const [view,setView]=useState({says:headline(model),at:100,sheet:null,playing:false,pace:'all',narrow:null,ready:false});
 const [legend,setLegend]=useState(false);
 const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),band=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
 useLayoutEffect(()=>{
  const doc=wrap.current.ownerDocument;
  attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,ink:'light',root:shadow,signal,lifecycle,label:NAME,doc,onChange:()=>scene.current?.schedule()});
  starting.current=true;
  scene.current=foamScene({wrap:wrap.current,stage:stage.current,canvas:canvas.current,band:band.current},model,
   {signal,lifecycle,doc,reviewed,href:(page,inside)=>inside?'#shidoku/'+page.id:sourceURL(page.title),
    onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
  starting.current=false;
 },[]);
 const {sheet}=view,few=model.n<2;
 const onKey=event=>{
  if(event.target!==stage.current)return;
  if(event.key==='Escape'&&legend){setLegend(false);info.current.focus();return}
  if(scene.current.key(event.key)){event.preventDefault();if(event.key==='Escape')event.stopPropagation()}
 };
 const paceSays=view.pace==='each'?'速さ: 一枚ずつゆっくり。押すと全体を一分半で':'速さ: 全体を一分半で。押すと一枚ずつゆっくり';
 return h(Fragment,null,
  h('style',null,PARTS_CSS+FOAM_CSS),
  h('section',{className:'foam',ref:wrap},
   h(ViewHead,{name:NAME,className:'foam-head',ref:head,live:!view.playing,
    actions:h(IconButton,{icon:'info',label:'凡例',className:'foam-info',expanded:legend,ref:info,onClick:()=>setLegend(!legend)})},view.says),
   h('div',{className:'foam-stage',tabIndex:0,role:'group','aria-label':NAME+'。ページを泡として、リンクを分けあう膜として見ます。左右の矢印で見回し、上下の矢印で前後のページを選びます。',ref:stage,onKeyDown:onKey,
     onClick:()=>{if(legend)setLegend(false)}},
    h('canvas',{'aria-hidden':'true','data-ready':'false',ref:canvas}),
    sheet?h('div',{className:'vv-sheet foam-card',role:'status',onPointerDown:e=>e.stopPropagation(),onPointerUp:e=>e.stopPropagation()},
     h('b',null,sheet.title),h('span',null,sheet.line),
     h('a',sheet.inside?{href:sheet.href}:{href:sheet.href,target:'_blank',rel:'noopener noreferrer'},sheet.inside?'試読で開く':'原文を開く ↗'),
     sheet.links.length?h(Fragment,null,h('p',null,'膜を分けあうページ'),
      h('ul',null,sheet.links.map(link=>h('li',{key:link.index},h('button',{type:'button','data-link':String(link.index),onClick:()=>scene.current.choose(link.index)},link.title)))),
      sheet.more?h('p',null,'ほか '+sheet.more+' 枚'):null):null,
     h(IconButton,{icon:'close',label:'閉じる',bare:true,className:'foam-close',onClick:()=>{scene.current.choose(-1);stage.current.focus()}})):null,
    h(Legend,{open:legend,items:legendItems,className:'foam-legend'})),
   h('div',{className:'foam-time'},
    h('button',{type:'button',className:'vv-icon foam-play','data-play':'','aria-pressed':String(view.playing),'aria-label':view.playing?'止める':'再生',title:view.playing?'止める':'再生',disabled:few||!view.ready,onClick:()=>scene.current.play()},
     svg(h('path',{'data-go':'',d:'M6 4l8 5-8 5z'}),h('path',{'data-halt':'',d:'M6 4v10M12 4v10'}))),
    h('span',null,model.n?dayLabel(model.first).slice(5).replace('-','/'):''),
    h('div',{className:'foam-band',style:{'--foam-at':view.at+'%'}},h('i'),
     h('input',{type:'range',min:0,max:BAND,step:1,defaultValue:BAND,'aria-label':'ここまで書いたところ',disabled:few,ref:band})),
    h('span',null,model.n?dayLabel(model.last).slice(5).replace('-','/'):''),
    h('button',{type:'button',className:'vv-icon foam-pace','data-pace':'','aria-pressed':String(view.pace==='each'),'aria-label':paceSays,title:paceSays,onClick:()=>scene.current.setPace()},
     svg(h('path',{'data-all':'',d:'M4 5l4 4-4 4M10 5l4 4-4 4'}),h('path',{'data-each':'',d:'M7 5l4 4-4 4'}))))));
}

// data: {railway, book, catalog}. With no page the head says so and only the water lies there.
export function mountFoam(panel,{railway,book,catalog},{signal,lifecycle}={}){
 const model=foamModel(railway,book);
 const host=panel.ownerDocument.createElement('section');host.id='vivia-foam';host.setAttribute('aria-label',NAME);
 const shadow=host.attachShadow({mode:'open'});
 panel.replaceChildren(host);
 const root=createRoot(shadow);
 flushSync(()=>root.render(h(Foam,{model,catalog,signal,lifecycle,shadow})));
 signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
