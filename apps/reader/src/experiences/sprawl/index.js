// 増 (prototype): a city that grows by itself out of the words nobody named (DESIGN.md, 増).
// The picture is ./scene.js. What stands around it (head line, icon, the words as buttons, the
// window, sheet, legend) is React and the shared parts of ../../ui/parts.js. The sheet is this
// screen's own.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {headline,saysWord} from './model.js?v=sprawl1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {sprawlScene} from './scene.js';
import {ViewHead,IconButton,Legend,PARTS_CSS} from '../../ui/parts.js';

// What only this screen has: the stage, the words, the window, and its own light sheet.
const SPRAWL_CSS=`
:host{display:block}
.sprawl{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.sprawl *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.sprawl-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#e2e7dd;touch-action:pan-y;cursor:default}
.sprawl-stage:focus{outline:none}
.sprawl.narrow .sprawl-stage{aspect-ratio:3/4}
.sprawl-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Every word is a button for a keyboard and a screen reader. The stage itself takes the pointer. */
.sprawl-words{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.sprawl-words button,.sprawl-window{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.sprawl-window[hidden]{display:none}
.sprawl-words button:focus-visible,.sprawl-window:focus-visible,.sprawl-card a:focus-visible,.sprawl-card button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.sprawl-card{position:absolute;z-index:2;left:24px;bottom:24px;width:min(340px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(244,243,235,.96);color:#192822}
.sprawl.narrow .sprawl-card{left:8px;right:8px;bottom:8px;width:auto;max-height:46%;padding:8px 44px 8px 12px}
.sprawl.narrow .sprawl-card small,.sprawl.narrow .sprawl-card p{margin-top:2px;font-size:11px;line-height:1.55}
.sprawl-card[hidden],.sprawl-legend[hidden]{display:none}
.sprawl-card b{display:block;margin:0 0 2px;font:500 19px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.sprawl-card small,.sprawl-card p{display:block;margin:4px 0 0;font-size:12px;line-height:1.7;color:#263D30;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.sprawl-card a{display:inline-block;min-height:24px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;overflow-wrap:anywhere}
.sprawl-card .sprawl-close{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.sprawl-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.sprawl-legend{width:min(400px,calc(100% - 24px))}
@media(forced-colors:active){.sprawl-words button:focus-visible{outline-color:Highlight}}
`;

function Sprawl({model,signal,lifecycle,host,shadow}){
  const {words}=model;
  const legendItems=useMemo(()=>{
    const asOf=model.asOf?new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(model.asOf*1000)):null;
    return [
      ['塔','名づけていないのに、くり返し出てくる言葉です。題名と書き出しから拾っています。その言葉を題にしたページも、そこへのリンクもありません。'],
      ['階','その言葉が出てくるページです。古いページほど下にあり、壁が古びています。二時間のうちに書いたページは一つの塊になります。'],
      ['窓','その階のページにある、もう一つの言葉の塔が見えます。入ると、その塔の前に立ちます。'],
      ['電線','同じページは二つの言葉の塔の両方に階を持ちます。その二つの階を結ぶ線と、電柱づたいの束です。束の本数は、そろって出たページの数（六本まで）。早くからそろって出ていた組ほど、黒く太くたるみます。'],
      ['低い家','どの言葉も持たないページです。'],
      ['景色','塔の並び、家と柱の形、霞は景色で、データではありません。'],
      ...(asOf?[['時点',asOf+' に拾った言葉です。同期では更新されません。']]:[])
    ];
  },[model]);
  const [view,setView]=useState({says:headline(model),chosen:null,near:false,legend:false,narrow:null,sheet:null});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),list=useRef(null),through=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. It lays each word's button on
  // its tower and the window's button on the window as it paints; what it tells afterwards comes
  // from outside React (a frame, a resize, a tap on the stage), and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,root:shadow,signal,lifecycle,label:'増殖',doc});
    starting.current=true;
    scene.current=sprawlScene({host,wrap:wrap.current,stage:stage.current,canvas:canvas.current,list:list.current,through:through.current},model,
      {signal,lifecycle,doc,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {sheet}=view;
  return h(Fragment,null,
    h('style',null,PARTS_CSS+SPRAWL_CSS),
    h('section',{className:'sprawl',ref:wrap,onKeyDown:event=>{if(scene.current.key(event.key)==='legend')info.current.focus()}},
      h(ViewHead,{name:'増殖',className:'sprawl-head',ref:head,
        actions:h(IconButton,{icon:'info',label:'凡例',className:'sprawl-info',expanded:view.legend,ref:info,onClick:()=>scene.current.showLegend(!view.legend)})},view.says),
      h('div',{className:'sprawl-stage',tabIndex:-1,ref:stage},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('ul',{className:'sprawl-words',ref:list},words.map((one,i)=>h('li',{key:i},
          h('button',{type:'button','data-index':String(i)},one.term+'、'+saysWord(one))))),
        h('button',{type:'button',className:'sprawl-window',ref:through}),
        sheet?h('div',{className:'sprawl-card',role:'status'},
          h('b',null,'「'+sheet.term+'」'),h('small',null,sheet.small),
          sheet.floor?h(Fragment,null,h('p',null,'この階のページ'),
            h('a',{href:sourceURL(sheet.floor.title),target:'_blank',rel:'noopener'},sheet.floor.title),
            h('p',null,'窓の先は「'+sheet.floor.beyond+'」。このページにある、もう一つの名づけていない言葉です。'))
            :sheet.hint?h('p',null,'もう一度選ぶと、階の前まで寄ります。'):null,
          h(IconButton,{icon:'close',label:'閉じる',bare:true,className:'sprawl-close',onClick:()=>scene.current.close()})):null,
        h(Legend,{open:view.legend,items:legendItems,className:'sprawl-legend'}))));
}

// model: cityModel(unnamed words, shelf). With no word the head says so and only houses stand.
export function mountSprawl(panel,model,{signal,lifecycle}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-sprawl';host.setAttribute('aria-label','増殖');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Sprawl,{model,signal,lifecycle,host,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
