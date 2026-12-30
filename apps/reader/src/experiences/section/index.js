// 断面 (prototype): the ground cut open and looked into (DESIGN.md, 断面). The picture is ./scene.js.
// What stands around it (head line, icons, the marks over shafts and boxes, sheet, legend) is
// React and the shared parts of ../../ui/parts.js, as in 灯火 and 群街.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {LIGHT_DAYS} from './model.js?v=section1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {sectionScene} from './scene.js';
import {ViewHead,IconButton,Sheet,Legend,PARTS_CSS} from '../../ui/parts.js';

const BACK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5H5v4M15 19h4v-4M5 5l5.5 5.5M19 19l-5.5-5.5"/></svg>';
// What only this screen has: the stage and the marks over the shafts and boxes.
const SECTION_CSS=`
:host{display:block}
.section{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.section *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.section-back{margin-right:0}
.section-back[hidden]{display:none}
.section-card{bottom:12px;max-width:min(340px,calc(100% - 24px))}
.section-legend{width:min(380px,calc(100% - 24px))}
.section-stage{position:relative;width:100%;aspect-ratio:1440/900;border-radius:6px;overflow:hidden;background:#16251e}
.section.narrow .section-stage{aspect-ratio:3/4}
.section-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.section-marks{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.section-marks button{position:absolute;min-width:44px;min-height:44px;padding:0;border:0;border-radius:6px;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-50%)}
.section-marks button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
@media(forced-colors:active){.section-marks button:focus-visible{outline-color:Highlight}}
`;
const LEGEND=[
  ['井戸','地図の話題の言葉です。幅と深さは、その言葉を使った日の数。最後に使ってから7日で口が閉じます。'],
  ['井戸に出た部屋','言葉を使った日ごとの束です。上が新しい日で、数と張り出しはその日のページの数。'],
  ['箱','その言葉を持つページ。書いて'+LIGHT_DAYS+'日は灯り、日がたつと縁が土の色に寄ります。奥の壁は、書き出しか画像です。'],
  ['継ぎ板と庇','書いた日より後の日に直したページ。'],
  ['灯らない部屋','どの言葉も持たないページ。'],
  ['黒い穴','リンクはあるのに、まだ書かれていないページの場所。'],
  ['景色','土、綱、金具、岩肌は景色で、データではありません。置き場所が見つからなかったページは描いていません。']
];

function Section({M,now,signal,lifecycle,host,shadow}){
  const [view,setView]=useState({marks:[],near:false,says:'',chosen:null,sheet:null,moving:false,narrow:null}),[legend,setLegend]=useState(false);
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),marks=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. What it tells afterwards
  // comes from outside React (a frame, a resize, a picture that has come), and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,ink:'light',root:shadow,signal,lifecycle,label:'断面',doc});
    starting.current=true;
    scene.current=sectionScene({host,wrap:wrap.current,stage:stage.current,canvas:canvas.current},M,
      {signal,lifecycle,doc,now,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {chosen,sheet}=view;
  // A mark is placed by the same words the scene always wrote, so that its place is the same to the last digit.
  const place=css=>node=>{if(node&&node.style.cssText!==css)node.style.cssText=css};
  const focusPage=page=>marks.current.querySelector('button[data-page="'+page+'"]')?.focus({preventScroll:true});
  // Only one of the legend and the sheet is shown, so that neither covers the other.
  const openLegend=open=>{setLegend(open);if(open&&chosen!==null)scene.current.choose(null)};
  const press=page=>{const next=chosen===page?null:page;if(next!==null)setLegend(false);scene.current.choose(next);focusPage(page)};
  const close=()=>{const page=chosen;scene.current.choose(null);focusPage(page)};
  return h(Fragment,null,
    h('style',null,PARTS_CSS+SECTION_CSS),
    h('section',{className:'section',ref:wrap,onKeyDown:event=>{
      if(event.key!=='Escape')return;
      if(legend){setLegend(false);info.current.focus()}else if(chosen!==null)scene.current.choose(null);else if(scene.current.near)scene.current.leave();
    }},
      h(ViewHead,{name:'断面',className:'section-head',ref:head,actions:h(Fragment,null,
        h('button',{type:'button',className:'vv-icon section-back','aria-label':'全体にもどる',hidden:!view.near,dangerouslySetInnerHTML:{__html:BACK},
          onClick:()=>{scene.current.leave();info.current.focus({preventScroll:true})}}),
        h(IconButton,{icon:'info',label:'凡例',className:'section-info',expanded:legend,ref:info,onClick:()=>openLegend(!legend)}))},view.says),
      h('div',{className:'section-stage',ref:stage},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('ul',{className:'section-marks',ref:marks},view.marks.map(one=>one.word!==undefined
          ?h('li',{key:'w'+one.word},h('button',{type:'button','data-word':one.word,ref:place(one.place),onClick:()=>{setLegend(false);scene.current.enter(one.word)}},one.label))
          :h('li',{key:'p'+one.page},h('button',{type:'button','data-page':one.page,'aria-pressed':String(chosen===one.page),ref:place(one.place),onClick:()=>press(one.page)},one.label)))),
        sheet?h(Sheet,{className:'section-card',title:sheet.title,line:sheet.line,href:sheet.href,onClose:close,
          style:view.narrow?{left:12,right:12,width:'auto',maxWidth:'none'}:sheet.right?{right:12}:{left:12}}):null,
        h(Legend,{open:legend,items:LEGEND,className:'section-legend'}))));
}

// M: the model (sectionModel). now is in milliseconds.
export function mountSection(panel,M,{signal,lifecycle,now=Date.now()}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-section';host.setAttribute('aria-label','断面');
  const shadow=host.attachShadow({mode:'open'});panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Section,{M,now,signal,lifecycle,host,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
