// ホーム (prototype): a platform at night where each train is one sitting (DESIGN.md, ホーム).
// The train, the clock and boarding are ./scene.js. The frame around them (the head line, the
// icons, the slip, the list) and the reading guide are React; the scene fills what changes as
// the train moves.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {PLATFORM_SPEC as S,sittings,timetable} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {platformScene} from './scene.js';

const styles=`
:host{display:block;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:#e9ecdf;font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.platform{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--platform-offset,152px)),760px);background:#0b1210}
canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.head{position:absolute;z-index:3;left:0;right:0;top:var(--vv-head-inset,8px);min-height:var(--vv-head-row,44px);display:flex;align-items:center;gap:var(--vv-head-gap,8px);padding:0 8px 0 20px}
.head p{flex:1;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 var(--sans));color:#e9ecdfb8;font-variant-numeric:tabular-nums}
.icon{flex:none;width:44px;height:44px;display:inline-grid;place-items:center;padding:0;border:0;border-radius:50%;background:none;color:#e9ecdf;opacity:.7;cursor:pointer}
.icon:hover,.icon:focus-visible,.icon[aria-expanded="true"]{opacity:1}
.icon svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:2px solid #cfe0d2;outline-offset:2px}
.slip{position:absolute;z-index:2;left:28px;bottom:26px;max-width:min(560px,calc(100% - 56px));min-height:44px;padding:0;border:0;background:none;color:inherit;text-align:left;cursor:pointer;transition:opacity .9s;border-radius:8px}
.slip .when{display:block;font:12px/1.5 var(--sans);color:#e9ecdfa8;font-variant-numeric:tabular-nums;margin-bottom:6px}
.slip .from{display:block;font:500 22px/1.5 var(--serif);color:#f4f1e2}
.slip .to{display:block;font:400 15px/1.7 var(--serif);color:#f4f1e2c7}
.ride{position:absolute;z-index:4;left:20px;bottom:20px;width:min(440px,calc(100% - 40px));max-height:calc(100% - 84px);display:flex;flex-direction:column;border-radius:14px;background:#0f1815eb;box-shadow:0 12px 40px #0008}
.ride header{display:flex;align-items:center;gap:8px;padding:4px 4px 0 18px}
.ride header p{flex:1;margin:0;font:12px/1.5 var(--sans);color:#e9ecdfa8;font-variant-numeric:tabular-nums}
.ride ol{margin:0;padding:4px 18px 40px;list-style:none;overflow:auto;overscroll-behavior:contain;-webkit-mask-image:linear-gradient(#000 calc(100% - 44px),transparent);mask-image:linear-gradient(#000 calc(100% - 44px),transparent)}
.boarded .slip{visibility:hidden}
.ride li{display:grid;grid-template-columns:3.4em 1fr;align-items:baseline;gap:10px}
.ride time{font:12px/1.5 var(--sans);color:#e9ecdf8f;font-variant-numeric:tabular-nums}
.ride a{display:block;min-height:44px;padding:9px 0;color:#f4f1e2;font:500 16px/1.6 var(--serif);text-decoration:none}
.ride a:hover,.ride a:focus-visible{text-decoration:underline;text-underline-offset:4px}
.ride li.dark a{color:#f4f1e296}
.ride small{display:block;font:11.5px/1.5 var(--sans);color:#e9ecdf80}
.legend{position:absolute;z-index:5;right:12px;top:calc(var(--vv-head-inset,8px) + var(--vv-head-row,44px) + 4px);width:min(340px,calc(100% - 24px));max-height:calc(100% - 72px);overflow:auto;padding:14px 16px;border-radius:14px;background:#0f1815f2;box-shadow:0 12px 40px #0008;font:12.5px/1.75 var(--sans);color:#e9ecdfd6}
.legend p{margin:0 0 8px}.legend p:last-child{margin:0;color:#e9ecdf99}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:620px){.slip{left:18px;bottom:18px;max-width:calc(100% - 36px)}.slip .from{font-size:18px}.slip .to{font-size:13px}.head{padding-left:14px}.ride{left:10px;bottom:10px;width:calc(100% - 20px)}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const icon=(box,...children)=>h('svg',{viewBox:box,'aria-hidden':'true'},...children);
const PASS=icon('0 0 24 24',h('path',{d:'M6 6l6 6-6 6M13 6l6 6-6 6'}));
const INFO=icon('0 0 24 24',h('circle',{cx:'12',cy:'12',r:'8.5'}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:'12',cy:'7.8',r:'.6',fill:'currentColor'}));
const CLOSE=icon('0 0 14 14',h('path',{d:'M2 2l10 10M12 2L2 12'}));
const GUIDE=['電車は、ひと続きに書いたページの束。30分あくと、つぎの電車になる。',
  '時刻は書きはじめた時刻。日付は外してある。行き先は、その束で最後に書いたページ。',
  '窓ひとつが1ページ。灯りを落とした窓は、まだ文のないページ。書いた間隔が長い束ほど、ゆっくり入ってくる。車体の汚れは、書いた日からの日数。',
  '札を押すと乗る。書いた順に並ぶ。',
  '空、町、ホームは何も表さない。待つ時間は縮めてある。1日に'+S.bulkDay+'ページ以上が入った日は、時刻表に載せていない。'];

function Platform({host,panel,shadow,rows,signal,lifecycle}){
  const [open,setOpen]=useState(false);
  const stage=useRef(null),head=useRef(null),info=useRef(null),isOpen=useRef(false);
  isOpen.current=open;
  // The scene is started once, with the elements React made for it.
  useLayoutEffect(()=>{
    attachFullscreen({scene:stage.current,head:head.current,root:shadow,signal,lifecycle,label:'列車',bleed:true,className:'icon'});
    const scene=platformScene({host,panel,root:shadow},rows,{signal,lifecycle});
    // Escape puts the reading guide away first, and otherwise lets the reader off the train.
    shadow.addEventListener('keydown',event=>{
      if(event.key!=='Escape'||event.defaultPrevented)return;
      if(isOpen.current){event.preventDefault();flushSync(()=>setOpen(false));info.current.focus()}else if(scene.escape())event.preventDefault();
    },{signal});
    shadow.addEventListener('pointerdown',event=>{if(isOpen.current&&!event.target.closest?.('#legend,#info'))flushSync(()=>setOpen(false))},{signal});
  },[]);
  return h(Fragment,null,
    h('style',null,styles),
    h('div',{className:'platform',id:'stage',ref:stage},
      h('h2',{className:'sr'},'列車'),
      h('canvas',{id:'scene','aria-hidden':'true'}),
      h('div',{className:'head',ref:head},h('p',{id:'line','aria-live':'polite'}),
        h('button',{className:'icon',id:'pass',type:'button','aria-label':'つぎの電車へ',title:'つぎの電車へ'},PASS),
        h('button',{className:'icon',id:'info',type:'button','aria-label':'この画面の読み方',title:'この画面の読み方','aria-expanded':String(open),'aria-controls':'legend',ref:info,onClick:()=>setOpen(!open)},INFO)),
      // The scene shows and fills the slip and the list; React draws them once and leaves them alone.
      h('button',{className:'slip',id:'slip',type:'button','aria-expanded':'false','aria-controls':'ride',hidden:true},
        h('span',{className:'when',id:'when'}),h('span',{className:'from',id:'from'}),h('span',{className:'to',id:'to'}),h('span',{className:'sr'},'この電車に乗る')),
      h('section',{className:'ride',id:'ride','aria-label':'この電車で書いたページ',hidden:true},
        h('header',null,h('p',{id:'ride-when'}),h('button',{className:'icon',id:'off',type:'button','aria-label':'降りる',title:'降りる'},CLOSE)),
        h('ol',{id:'pages'})),
      h('div',{className:'legend',id:'legend',hidden:!open},GUIDE.map((line,i)=>h('p',{key:i},line)))));
}

export function mountPlatform(panel,books,signal,lifecycle){
  const rows=timetable(sittings(books));
  if(!rows.length)throw Error('No sitting to show');
  const host=document.createElement('div'),shadow=host.attachShadow({mode:'open'});host.id='vivia-platform';
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Platform,{host,panel,shadow,rows,signal,lifecycle})));
  signal.addEventListener('abort',()=>root.unmount(),{once:true});
}
