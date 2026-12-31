// 水底, the elements round the lake: the two canvases, the titles, the way up, the still
// sentences, the hint and the link. React draws them; the lake is the scene's (scene.js).
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {frameScheduler} from '../../runtime/animation/frames.js';
import {diveArticles} from './model.js';
import {diveScene} from './scene.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';

const styles=`
:host{display:block;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:#f1f5ee;font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.lake{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--lake-offset,152px)),1000px);background:#0c1612;font-family:var(--serif);touch-action:none;cursor:crosshair;color-scheme:dark}
.lake canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#ink{z-index:1}
.titles{position:absolute;inset:0;z-index:2;transition:opacity .25s}
.titles.leaving{opacity:0;pointer-events:none}
.title{position:absolute;transform:translate(-50%,-50%);max-width:min(70%,30em);min-width:44px;min-height:44px;padding:8px 12px;border:0;background:none;color:#eef3ea;font:500 clamp(17px,1.6vw,23px)/1.6 var(--serif);letter-spacing:.03em;text-align:center;cursor:pointer;text-wrap:balance;line-break:strict}
.title:hover,.title:focus-visible{color:#fff}
:focus-visible{outline:2px solid #cfe0d2;outline-offset:3px;border-radius:10px}
.up{position:absolute;left:0;top:0;width:100%;height:20%;z-index:3;border:0;background:none;cursor:pointer}
.up:focus-visible{outline-offset:-6px}
.hint{position:absolute;left:28px;bottom:22px;right:120px;z-index:3;margin:0;color:#dce4d4;font:13.5px/1.6 var(--sans);opacity:.86;pointer-events:none;transition:opacity 1.2s}
.hint.quiet{opacity:0}
.source{position:absolute;right:14px;bottom:8px;z-index:4;width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#dce4d4;opacity:.78}.source:hover,.source:focus-visible{opacity:1}.source svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.still{position:absolute;z-index:2;left:50%;top:26%;bottom:16%;transform:translateX(-50%);width:min(86%,36em);margin:0;padding:0;list-style:none;display:grid;align-content:space-evenly;gap:12px;overflow:auto;color:#f6f9f3;font:500 clamp(15.5px,1.4vw,20px)/1.65 var(--serif);text-align:center}
.next{position:absolute;z-index:4;left:50%;bottom:54px;transform:translateX(-50%);min-height:44px;padding:0 16px;border:0;border-radius:22px;background:#f5f5ed24;color:#f1f5ee;font:13px/1 var(--sans);cursor:pointer}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:540px){.hint{left:16px;bottom:18px;font-size:12.5px;right:96px}.source{right:8px;bottom:6px}.title{max-width:78%}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;

const items=list=>list&&list.texts.map((text,k)=>h('li',{key:list.n+':'+k},text));

function Dive({host,root,panel,articles,frames,signal,lifecycle,failed}){
  const [view,setView]=useState({titles:null,lines:null,still:null});
  const starting=useRef(true),lake=useRef(null),scene=useRef(null);
  useLayoutEffect(()=>{
    withInfo('dive',attachFullscreen({scene:lake.current,root,signal,lifecycle,label:'水底',bleed:true,over:true}),signal);
    const merge=next=>setView(was=>({...was,...next}));
    try{scene.current=diveScene({host,root,panel},articles,{frames,signal,lifecycle,tell:next=>{if(starting.current)merge(next);else flushSync(()=>merge(next))}})}
    catch(error){failed(error)}
    starting.current=false;
  },[]);
  const {titles,lines,still}=view;
  return h(Fragment,null,h('style',null,styles),h('div',{className:'lake',id:'lake',ref:lake},h('h2',{className:'sr'},'水底'),'\n',
    h('canvas',{id:'water','aria-hidden':'true'}),h('canvas',{id:'ink','aria-hidden':'true'}),'\n',
    // Made anew each time the scene offers them, as before.
    h('div',{className:'titles',id:'titles',role:'group','aria-label':'落ちる記事を選ぶ'},
      titles&&titles.items.map((item,k)=>h('button',{key:titles.n+':'+k,type:'button',className:'title',style:{left:item.left,top:item.top},onClick:()=>scene.current.pick(titles.n,k)},item.title))),'\n',
    h('button',{className:'up',id:'up',type:'button','aria-label':'水面へ戻る',hidden:true}),'\n',
    h('ol',{className:'still',id:'still',hidden:true},items(still)),'\n',
    h('button',{className:'next',id:'next',type:'button',hidden:true},'次の文へ'),'\n',
    h('section',{className:'sr',id:'text','aria-live':'polite'},h('h3',{id:'article'}),h('ol',{id:'lines'},items(lines))),'\n',
    h('p',{className:'hint',id:'hint'}),h('a',{className:'source',id:'source','aria-label':'元の記事を開く',title:'元の記事を開く',hidden:true},
      h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{d:'M10 6H6v12h12v-4M13 5h6v6M19 5l-8 8'})))));
}

export function mountDive(panel,library,signal,lifecycle){
  const frames=frameScheduler.client('dive',signal,()=>lifecycle?.active!==false);
  const articles=diveArticles(library);
  if(!articles.length)throw Error('No article is deep enough');
  const host=document.createElement('div'),shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);let error=null;
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Dive,{host,root:shadow,panel,articles,frames,signal,lifecycle,failed:e=>{error=e}})));
  signal.addEventListener('abort',()=>root.unmount(),{once:true});
  if(error)throw error;
}
