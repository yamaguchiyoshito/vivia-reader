// 壁 (#wall): everything written so far as one wall, seen from a ledge on it. The wall, the lamp
// and the eye are ./scene.js (WebGL2). The head line, the two icons, the card of the lamp's
// page, the legend, the list of pages for the keyboard and the note are React, drawn from the
// one value the scene tells. What stands for a record is listed in the legend.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {wallModel,readingTime,headline,READ,LIT_DAYS} from './model.js?v=wall1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {wallScene} from './scene.js';
export {wallGeometry,TIMING} from './scene.js';

const css=`
:host{display:block}
.wall{box-sizing:border-box;width:100%;max-width:1440px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui)}
.wall *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.wall-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.wall-head h2,.wall-list{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.wall-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.wall-head button{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.wall-head button:last-child{margin-right:-10px}
.wall-head button:hover{background:var(--vv-field)}
.wall-head svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.wall-stage{position:relative;width:100%;aspect-ratio:1440/900;border-radius:6px;overflow:hidden;background:#4E5F56;cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.wall.narrow .wall-stage{aspect-ratio:3/4}
.wall-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.wall-card{position:absolute;z-index:2;left:12px;bottom:12px;width:max-content;max-width:min(320px,calc(100% - 24px));padding:12px 14px;border-radius:8px;background:rgba(240,241,232,.92);color:#46614C;font-size:12px;line-height:1.6;font-variant-numeric:tabular-nums;cursor:default}
.wall-card b{display:block;font:600 15px/1.5 var(--vv-serif,serif);color:#263D30;overflow-wrap:anywhere}
.wall-card span{display:block}
.wall-card a{display:inline-block;margin-top:2px;min-height:24px;line-height:24px;color:#263D30;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.wall-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(240,241,232,.96);color:#263D30;font-size:12px;line-height:1.6;cursor:default}
.wall-legend dt{font-weight:600;white-space:nowrap}
.wall-legend dd{margin:0;color:#46614C}
.wall-card[hidden],.wall-legend[hidden]{display:none}
.wall-note{margin:10px 0 0;min-height:1.6em;font-size:12px;color:var(--vv-subtle)}
.wall-head button:focus-visible,.wall-card a:focus-visible,.wall-stage:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
@media(forced-colors:active){.wall-card,.wall-legend{border:1px solid CanvasText}.wall-head button:focus-visible{outline-color:Highlight}}
`;
const icon=(...shapes)=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},shapes);
const INFO=icon(h('circle',{key:1,cx:'12',cy:'12',r:'8.5'}),h('path',{key:2,d:'M12 11v5.5'}),h('circle',{key:3,cx:'12',cy:'7.8',r:'.6',fill:'currentColor'}));
const AWAY=icon(h('path',{key:1,d:'M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5'})),CLOSER=icon(h('path',{key:1,d:'M20 4l-6 6M19 10h-5V5M4 20l6-6M5 14h5v5'}));

function Wall({host,shadow,model,signal,lifecycle}){
  const empty=!model.pages;
  const [view,setView]=useState({far:true,legend:false,card:false,index:-1,note:''});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),list=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. What it tells afterwards
  // comes from outside React (a press on the wall, a key), and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,ink:'light',root:shadow,signal,lifecycle,label:'巨壁',doc});
    if(empty)return;
    starting.current=true;
    scene.current=wallScene({host,root:shadow,wrap:wrap.current,stage:stage.current,canvas:canvas.current,list:list.current,info:info.current},model,
      {signal,lifecycle,doc,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const slab=view.index>=0?model.slabs[view.index]:null;
  return h(Fragment,null,
    h('style',null,css),
    h('section',{className:'wall',ref:wrap},
      h('header',{className:'wall-head',ref:head},h('h2',null,'巨壁'),h('p',null,headline(model)),
        h('button',empty?{className:'wall-step',type:'button',hidden:true}:{className:'wall-step',type:'button','aria-label':view.far?'灯りへ近づく':'壁から離れる',onClick:()=>scene.current.step()},empty?null:view.far?CLOSER:AWAY),
        h('button',{className:'wall-info',type:'button','aria-label':'凡例','aria-expanded':String(view.legend),hidden:empty,ref:info,onClick:()=>scene.current.toggleLegend()},INFO)),
      h('div',{className:'wall-stage',ref:stage,hidden:empty},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('div',{className:'wall-card',role:'status',hidden:!view.card},slab?h(Fragment,null,
          h('b',null,slab.title),h('span',null,readingTime(slab.chars)),
          slab.body||!slab.excerpt?null:h('span',null,'輪の中は書き出しです'),
          h('a',{href:sourceURL(slab.title),target:'_blank',rel:'noopener'},'原文')):null),
        h('dl',{className:'wall-legend',hidden:!view.legend,'aria-label':'凡例'},empty?null:[
          ['板','一枚が一ページ。面積は、そのページの文字数です。奥ほど前に作ったページです。'],
          ['灯りの輪','一分で読めるぶん（'+READ+'字として）。輪の中の文字は、そのページの本文か書き出しです。'],
          ['戸口','一ページに一つ。灯っているのは、この'+LIT_DAYS+'日に手を入れたページです（'+model.lit+'）。'],
          ['掛けた布','画像のあるページです（'+model.cloths+'）。'],
          ['雨だれと継ぎ板','雨だれは作ってからの日数。汚れていない継ぎ板は、作った日よりあとに直したページです（'+model.patches+'）。'],
          ['景色','板の出入り、霞、空の明るさは景色で、記録を表しません。']
        ].map(([term,text],i)=>h(Fragment,{key:i},h('dt',null,term),h('dd',null,text))))),
      // The pages as a list for the keyboard. The scene marks the one the lamp is on and moves the tab stop.
      h('ul',{className:'wall-list',ref:list},empty?null:model.slabs.map((s,i)=>h('li',{key:i},h('button',{type:'button','data-index':i,tabIndex:i?-1:0},s.title)))),
      h('p',{className:'wall-note'},view.note)));
}

// data: {shelf, volumes, strata, figures, catalog}
export function mountWall(panel,data,{signal,lifecycle}={}){
  const doc=panel.ownerDocument,host=doc.createElement('section');host.id='vivia-wall';host.setAttribute('aria-label','巨壁');
  const shadow=host.attachShadow({mode:'open'});panel.replaceChildren(host);
  const model=wallModel(data.shelf,data.volumes,data.strata,data.figures,new Set((data.catalog??[]).map(page=>page.id)));
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Wall,{host,shadow,model,signal,lifecycle})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
