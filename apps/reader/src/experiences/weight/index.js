// 重 (prototype): a town where weight comes from being pointed at (DESIGN.md, 重). The picture
// is ./scene.js. What stands around it (head line, icon, the pages as buttons, the places to
// stand, sheet, legend) is React and the shared parts of ../../ui/parts.js. The sheet is this
// screen's own.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {layoutCity,headline,sentence} from './model.js?v=weight2';
import {buildCity} from './city.js?v=weight2';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {weightScene} from './scene.js';
import {ViewHead,IconButton,Legend,PARTS_CSS} from '../../ui/parts.js';

// What only this screen has: the stage, the pages as buttons, the places to stand, the title under
// the pointer, and its own light sheet.
const WEIGHT_CSS=`
:host{display:block;color:inherit}
.weight{position:relative}
/* View head: the tab names the view; the view shows one quiet row, a sentence and icons. */
.weight-head button{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.weight-head button:last-child{margin-right:-8px}
.weight-head button[aria-pressed=true]{background:color-mix(in srgb,currentColor 12%,transparent)}
.weight-head svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.weight-stage:focus{outline:none}
.weight-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#E7EBDF;touch-action:pan-y;cursor:grab}
.weight-stage.over{cursor:pointer}
.weight-stage.held{cursor:grabbing}
.weight.narrow .weight-stage{aspect-ratio:390/700}
.weight-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.weight-stage>p{position:absolute;inset:0;display:grid;place-items:center;margin:0;padding:24px;font-size:13px;color:#263D30;text-align:center}
/* The most pointed-at pages are buttons for a keyboard and a screen reader. The stage itself takes the pointer. */
.weight-pages{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.weight-pages button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.weight-pages button:focus-visible,.weight-card a:focus-visible,.weight-card button:focus-visible,.weight-head button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.weight-card{position:absolute;z-index:2;width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(245,245,237,.95);color:#192822}
.weight-card[hidden],.weight-legend[hidden],.weight-tip[hidden]{display:none}
.weight.narrow .weight-card{left:12px;right:12px;bottom:72px;width:auto}
.weight-card button.weight-along{position:static;display:inline-block;width:auto;height:auto;min-height:24px;margin:4px 14px 0 0;border-radius:0;font:inherit;font-size:12px;line-height:24px;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.weight-places{position:absolute;z-index:2;left:12px;bottom:12px;display:flex;gap:4px;margin:0;padding:4px;border-radius:10px;background:rgba(245,245,237,.92)}
.weight-places button{width:60px;height:44px;padding:0;border:0;border-radius:7px;background:#C5CFC0 center/cover no-repeat;opacity:.66;cursor:pointer}
.weight-places button[aria-pressed=true]{opacity:1}
.weight-places button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.weight.narrow .weight-places button{width:52px}
.weight-tip{position:absolute;z-index:1;pointer-events:none;max-width:min(280px,calc(100% - 24px));margin:0;padding:3px 9px;border-radius:7px;background:rgba(25,40,34,.9);color:#F1EEE5;font:500 13px/1.5 var(--vv-serif,serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.weight-card b{display:block;font:500 17px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.weight-card p{margin:5px 0 0;font-size:12px;line-height:1.7;color:#3D5148;font-variant-numeric:tabular-nums}
.weight-card a{display:inline-block;min-height:24px;margin-top:4px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.weight-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.weight-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.weight-legend{width:min(390px,calc(100% - 24px))}
@media(forced-colors:active){.weight-pages button:focus-visible,.weight-head button:focus-visible{outline-color:Highlight}}
`;
const LISTED=24;
// Where to stand: three small pictures of the view itself, within reach of the thumb.
const PLACES=[['rest','全体を見る'],['street','通りに立って見上げる'],['lee','風下から街を振り返る']];

function Weight({model,street,city,listed,signal,lifecycle,shadow}){
  const legendItems=[
      ['地に着いた家','ほかのページから指されているページです。指された数が多いほど大きい。'],
      ['綱の先の家','ほかのページを指していて、まだどこからも指されていないページです。綱の先が、指している相手。綱の長さは、作ってからの日数です（指した日は記録にありません）。'],
      ['離れていく家','どこも指さず、どこからも指されていないページです。作ってからの日数ぶん、風下へ昇ります。同じ日のページは群れになります。'],
      ['綱の数','綱は一軒に一本だけ見せています。二つ以上を指す家の残り '+model.hidden+' 本は、その家か相手を選ぶと張られます。'],
      ['家の形','継ぎ足しは指しているページの数。屋根、色、窓は作った日ごとの手。大きさは書き出しの長さ。'],
      ['景色','街の並び、通り、束の開き方、綱のたわみ、床下、土、空、霞、影は景色で、データではありません。'],
  ];
  const [view,setView]=useState({failed:false,legend:false,sheet:null});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),list=useRef(null),places=useRef(null),tip=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. It lays each page's button on
  // its house, marks the place to stand and paints its small picture, and moves the title under
  // the pointer; what it tells afterwards comes from outside React (a frame, a hand, a resize),
  // and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,root:shadow,signal,lifecycle,label:'重力',doc});
    starting.current=true;
    scene.current=weightScene({wrap:wrap.current,stage:stage.current,canvas:canvas.current,list:list.current,places:places.current,tip:tip.current,info:info.current,root:shadow},
      {model,street,city,listed},{signal,lifecycle,doc,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {sheet}=view;
  return h(Fragment,null,
    h('style',null,PARTS_CSS+WEIGHT_CSS),
    h('section',{className:'weight',ref:wrap},
      h(ViewHead,{name:'重力',className:'weight-head',ref:head,
        actions:h(IconButton,{icon:'info',label:'凡例',bare:true,className:'weight-info',expanded:view.legend,ref:info,onClick:()=>scene.current?.showLegend(!view.legend)})},headline(model)),
      // When the picture cannot be drawn the stage says so and holds nothing else.
      h('div',{className:'weight-stage',tabIndex:-1,ref:stage},view.failed?h('p',null,'この端末では、この景色を描けませんでした。'):h(Fragment,null,
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('ul',{className:'weight-pages',ref:list},listed.map((one,i)=>h('li',{key:i},
          h('button',{type:'button','data-index':String(i),'aria-pressed':'false'},one.house.title+'。'+sentence(model,one.house))))),
        h('div',{className:'weight-tip',hidden:true,'aria-hidden':'true',ref:tip}),
        sheet?h('div',{className:'weight-card',role:'status',ref:node=>{if(node&&node.style.cssText!==sheet.css)node.style.cssText=sheet.css}},
          h('b',null,sheet.house.title),h('p',null,sentence(model,sheet.house)),
          sheet.way?h('button',{type:'button',className:'weight-along',onClick:sheet.along},sheet.way):null,
          h('a',{href:sourceURL(sheet.house.title),target:'_blank',rel:'noopener'},'原文をひらく'),
          h(IconButton,{icon:'close',label:'閉じる',bare:true,onClick:()=>scene.current.close()})):null,
        h('div',{className:'weight-places',role:'group','aria-label':'立つ場所',ref:places},PLACES.map(([name,label])=>
          h('button',{key:name,type:'button','data-place':name,'aria-label':label,'aria-pressed':String(name==='rest')}))),
        h(Legend,{open:view.legend,items:legendItems,className:'weight-legend'})))));
}

// model: weightModel(railway, shelf, figures). With no page the plain is drawn empty and the head says so.
export function mountWeight(panel,model,{signal,lifecycle}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-weight';host.setAttribute('aria-label','重力');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  // On a narrow view the far houses are smaller still, so more of them are built as one mass.
  const small=panel.getBoundingClientRect().width>0&&panel.getBoundingClientRect().width<620;
  const {street}=layoutCity(model),city=buildCity(model,small?{far:3,tiny:6}:{});
  // The pages most pointed at, as buttons.
  const listed=city.houses.filter(one=>one.house.kind==='ground').sort((a,b)=>b.house.w-a.house.w).slice(0,LISTED);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Weight,{model,street,city,listed,signal,lifecycle,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
