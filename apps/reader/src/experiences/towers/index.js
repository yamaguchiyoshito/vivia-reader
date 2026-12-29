// 塔 (prototype): the words this library named, as stepped towers along a void (DESIGN.md, 塔).
// The picture is ./scene.js. What stands around it (head line, icon, the words as buttons, sheet,
// legend) is React and the shared parts of ../../ui/parts.js. The sheet is this screen's own: it
// lists the pages that used the word.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {namedOn,usedSince,headline} from './model.js?v=towers3';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {towersScene} from './scene.js';
import {ViewHead,IconButton,Legend,PARTS_CSS} from '../../ui/parts.js';

// What only this screen has: the stage, the words, and its own light sheet.
const TOWERS_CSS=`
:host{display:block}
.towers{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.towers *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.towers-stage:focus{outline:none}
.towers-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#54705f;touch-action:pan-y;cursor:default}
.towers.narrow .towers-stage{aspect-ratio:3/4}
.towers-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Every word is a button for a keyboard and a screen reader. The stage itself takes the pointer. */
.towers-words{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.towers-words button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.towers-words button:focus-visible,.towers-card a:focus-visible,.towers-card button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.towers-card{position:absolute;z-index:2;width:min(340px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(244,243,235,.96);color:#192822}
.towers-card[hidden],.towers-legend[hidden]{display:none}
.towers-card time,.towers-card i,.towers-card small{display:block;font-size:12px;line-height:1.6;font-style:normal;color:#46614C;font-variant-numeric:tabular-nums}
.towers-card b{display:block;margin:2px 0;font:500 19px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.towers-card i{font-family:var(--vv-serif,serif)}
.towers-card p{margin:6px 0;font:400 13px/1.7 var(--vv-serif,serif);color:#263D30;overflow-wrap:anywhere}
.towers-card small{color:#192822}
.towers-card ul{margin:4px 0 0;padding:0;list-style:none}
.towers-card a{display:inline-block;min-height:24px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;overflow-wrap:anywhere}
.towers-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.towers-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.towers-legend{width:min(380px,calc(100% - 24px))}
@media(forced-colors:active){.towers-words button:focus-visible{outline-color:Highlight}}
`;

function Towers({model,signal,lifecycle,host,shadow}){
  const {words}=model;
  const legendItems=useMemo(()=>{
    const asOf=model.asOf?new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(model.asOf*1000)):null;
    return [
      ['塔','この場所で名づけた言葉です。「これを〜と呼びたい」のような文から拾っています。拾いこぼしがあります。'],
      ['灯る部屋','その言葉を、あとから書いたページが使った印です。ページ一つにつき部屋一つ。本文に言葉があるかで数えています。'],
      ['灯りのない塔','名づけたあと、ほかのページに出てこない言葉です。'],
      ['回廊','名づけたページが、もう一つの名づけた言葉を使っています。'],
      ['景色','塔の形、高さ、並び、霞は景色で、データではありません。'],
      ...(asOf?[['時点',asOf+' までに読んだページから拾っています。']]:[])
    ];
  },[model]);
  const [view,setView]=useState({chosen:null,near:false,legend:false,narrow:null,sheet:null});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),list=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. It lays each word's button on
  // its name as it paints, and marks the chosen one; what it tells afterwards comes from outside
  // React (a frame, a resize, a tap on a wall), and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,root:shadow,signal,lifecycle,label:'言塔',doc});
    starting.current=true;
    scene.current=towersScene({host,wrap:wrap.current,stage:stage.current,canvas:canvas.current,list:list.current},model,
      {signal,lifecycle,doc,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {sheet}=view,word=sheet?words[sheet.index]:null;
  const place=css=>node=>{if(node&&node.style.cssText!==css)node.style.cssText=css};
  return h(Fragment,null,
    h('style',null,PARTS_CSS+TOWERS_CSS),
    h('section',{className:'towers',ref:wrap,onKeyDown:event=>{
      if(event.key!=='Escape')return;
      // Esc steps back one thing at a time, and is passed on only when nothing is left to step back from.
      if(view.legend){scene.current.showLegend(false);info.current.focus()}else if(!scene.current.back())return;
      event.stopPropagation();event.preventDefault();
    }},
      h(ViewHead,{name:'言塔',className:'towers-head',ref:head,
        actions:h(IconButton,{icon:'info',label:'凡例',className:'towers-info',expanded:view.legend,ref:info,onClick:()=>scene.current.showLegend(!view.legend)})},headline(model)),
      h('div',{className:'towers-stage',tabIndex:-1,ref:stage},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('ul',{className:'towers-words',ref:list},words.map((one,i)=>h('li',{key:i},
          h('button',{type:'button','data-index':String(i)},one.term+'、'+namedOn(one.created)+'。'+usedSince(one))))),
        word?h('div',{className:'towers-card',role:'status',ref:place(sheet.place)},
          h('time',null,namedOn(word.created)),h('b',null,word.term),word.en?h('i',null,word.en):null,
          sheet.near?h('p',null,word.sentence):null,h('small',null,usedSince(word)+'。'),
          h('ul',null,word.uses.map((use,i)=>h('li',{key:i},h('a',{href:sourceURL(use.title),target:'_blank',rel:'noopener'},use.title)))),
          h('a',{href:sourceURL(word.title),target:'_blank',rel:'noopener'},'名づけたページ「'+word.title+'」'),
          h(IconButton,{icon:'close',label:'閉じる',bare:true,onClick:()=>scene.current.close()})):null,
        h(Legend,{open:view.legend,items:legendItems,className:'towers-legend'}))));
}

// model: cityModel(named words, shelf). With no word the void is drawn empty and the head says so.
export function mountTowers(panel,model,{signal,lifecycle}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-towers';host.setAttribute('aria-label','言塔');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Towers,{model,signal,lifecycle,host,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
