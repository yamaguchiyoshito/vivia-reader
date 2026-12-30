// 角 (prototype): tangled alleys at night, walked by the reader's own hand, and at the end a lit
// wall where a sentence written to someone may be waiting (DESIGN.md, 角). The alley, the walk
// and the sentence are ./scene.js. The frame around them (the icons, the link, the note) and the
// reading guide are React; the scene shows and fills what changes as the reader walks.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {cornerScene} from './scene.js';

const styles=`
:host{display:block;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:#e9ecdf;font:14px/1.7 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.corner{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--corner-offset,152px)),760px);background:#0a110e;outline:0}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:ns-resize;transition:opacity .7s}
.turning canvas{opacity:0}
.head{position:absolute;z-index:3;left:0;right:0;top:var(--vv-head-inset,8px);min-height:var(--vv-head-row,44px);display:flex;align-items:center;justify-content:flex-end;gap:var(--vv-head-gap,8px);padding:0 8px;pointer-events:none}
.icon{pointer-events:auto;flex:none;width:44px;height:44px;display:inline-grid;place-items:center;padding:0;border:0;border-radius:50%;background:none;color:#e9ecdf;opacity:.62;cursor:pointer;filter:drop-shadow(0 0 3px #000b)}
.icon:hover,.icon:focus-visible,.icon[aria-expanded="true"]{opacity:1}
.icon svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:2px solid #cfe0d2;outline-offset:2px}.corner:focus-visible{outline:1px solid #cfe0d266;outline-offset:-1px}
.voice{position:absolute;z-index:2;display:block;min-width:44px;min-height:44px;border-radius:6px;color:transparent;overflow:hidden;font-size:1px}
.legend{position:absolute;z-index:5;right:12px;top:calc(var(--vv-head-inset,8px) + var(--vv-head-row,44px) + 4px);width:min(340px,calc(100% - 24px));max-height:calc(100% - 72px);overflow:auto;padding:14px 16px;border-radius:12px;background:#0f1815eb;box-shadow:0 12px 40px #0008;font:12.5px/1.8 var(--sans);color:#e9ecdfd9}
.legend p{margin:0 0 8px}.legend p:last-child{margin:0;color:#e9ecdf99}
.note{position:absolute;z-index:2;left:24px;bottom:22px;margin:0;font:12px/1.6 var(--sans);color:#e9ecdf99}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const icon=(...children)=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},...children);
const SKIP=icon(h('path',{d:'M6 6l6 6-6 6M13 6l6 6-6 6'}));
const NEXT=icon(h('path',{d:'M5 12h13M13 6.5l5.5 5.5-5.5 5.5'}));
const INFO=icon(h('circle',{cx:'12',cy:'12',r:'8.5'}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:'12',cy:'7.8',r:'.6',fill:'currentColor'}));
const GUIDE=['入り組んだ路地を、自分で歩く。上へなぞるか、ホイールか、矢印キーで進む。戻ることもできる。',
  '曲がった先の灯りの壁に、だれかに向けて書かれた一文が待っていることがある。待っていない路地のほうが多い。',
  '一文を押すと、その文のあるページが開く。',
  '路地、家、灯りは何も表さない。あらかじめ描いた一本の路地で、一文だけがページから来る。'];

function Corner({host,shadow,data,options}){
  const [open,setOpen]=useState(false);
  const stage=useRef(null),head=useRef(null),canvas=useRef(null),link=useRef(null),said=useRef(null),note=useRef(null),next=useRef(null),skip=useRef(null),info=useRef(null),isOpen=useRef(false);
  isOpen.current=open;
  // The scene is started once, with the elements React made for it.
  useLayoutEffect(()=>{
    const {signal,lifecycle}=options;
    attachFullscreen({scene:stage.current,head:head.current,root:shadow,signal,lifecycle,label:'辻灯',bleed:true,className:'icon'});
    cornerScene({host,root:shadow,stage:stage.current,canvas:canvas.current,link:link.current,said:said.current,note:note.current,next:next.current,skip:skip.current},data,options);
    // Escape puts the reading guide away and gives the icon the focus back.
    shadow.addEventListener('keydown',event=>{if(event.key==='Escape'&&isOpen.current){flushSync(()=>setOpen(false));info.current.focus()}},{signal});
  },[]);
  return h(Fragment,null,
    h('style',null,styles),
    h('div',{className:'corner',id:'stage',tabIndex:0,role:'group','aria-label':'路地。上下の矢印キーで歩く',ref:stage},
      h('h2',{className:'sr'},'辻灯'),
      h('canvas',{id:'scene','aria-hidden':'true',ref:canvas}),
      h('div',{className:'head',ref:head},
        h('button',{className:'icon',id:'skip',type:'button','aria-label':'灯りの壁まで進む',title:'灯りの壁まで進む',ref:skip},SKIP),
        // The scene shows this one when the walk has reached the wall.
        h('button',{className:'icon',id:'next',type:'button','aria-label':'つぎの路地へ',title:'つぎの路地へ',hidden:true,ref:next},NEXT),
        h('button',{className:'icon',id:'info',type:'button','aria-label':'この画面の読み方',title:'この画面の読み方','aria-expanded':String(open),'aria-controls':'legend',ref:info,onClick:()=>setOpen(!open)},INFO)),
      // The scene places, fills and shows these three; React draws them once and leaves them alone.
      h('a',{className:'voice',id:'voice',target:'_blank',rel:'noopener',hidden:true,ref:link}),
      h('p',{className:'note',id:'note',hidden:true,ref:note}),
      h('p',{className:'sr',id:'said','aria-live':'polite',ref:said}),
      h('div',{className:'legend',id:'legend',hidden:!open},GUIDE.map((line,i)=>h('p',{key:i},line)))));
}

export function mountCorner(panel,data,options={}){
  const host=document.createElement('div'),shadow=host.attachShadow({mode:'open'});host.id='vivia-corner';
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Corner,{host,shadow,data,options})));
  options.signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
