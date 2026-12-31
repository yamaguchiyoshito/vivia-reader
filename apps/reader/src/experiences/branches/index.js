// 冬梢: the page around the picture, in React: the line that says what is there, the way back
// down, the lists that say the same as the picture, the tags, the note. The wood, the gaze and
// what is chosen are scene.js. No handler is set here: the stage itself is the control, and the
// scene listens on it.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {pointingPages} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {PAPER,branchesScene,count} from './scene.js';

const css=`
:host{display:block}
.branches{box-sizing:border-box;width:100%;max-width:1440px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui)}
.branches *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.branches-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.branches-head h2,.branches-list{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.branches-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.branches .branches-down{margin-left:auto;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--vv-subtle);cursor:pointer}
.branches .branches-down[hidden]{display:grid;visibility:hidden}
.branches .branches-down:hover{background:var(--vv-field)}
.branches-down svg,.branches-tag svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.branches-stage{position:relative;width:100%;aspect-ratio:var(--aspect,1440/900);border-radius:6px;overflow:hidden;background:${PAPER};cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none}
.branches-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.branches-tag{position:absolute;display:flex;align-items:center;gap:10px;min-height:44px;max-width:min(300px,calc(100% - 16px));padding:6px 8px 6px 12px;border:0;border-radius:8px;background:rgba(240,241,232,.92);color:#46614C;font:12px/1.6 var(--vv-sans,system-ui);font-variant-numeric:tabular-nums;text-align:left;text-decoration:none;cursor:pointer;transition:opacity .3s}
.branches-tag b{display:block;font:600 14px/1.5 var(--vv-serif,serif);color:#263D30;overflow-wrap:anywhere}
.branches-tag svg{flex:none;color:#46614C}
.branches-word{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;max-width:min(260px,62%);text-align:center;font:12px/1.7 var(--vv-sans,system-ui);color:#46614C;pointer-events:none;transition:opacity .3s}
.branches-word b{display:block;font:600 19px/1.5 var(--vv-serif,serif);letter-spacing:.04em;color:#263D30;overflow-wrap:anywhere}
.branches.narrow .branches-word b{font-size:16px}
.branches-tag[hidden],.branches-word[hidden]{display:none}
.branches-note{margin:10px 0 0;min-height:1.6em;font-size:12px;color:var(--vv-subtle)}
.branches-tag:focus-visible,.branches .branches-down:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
@media(prefers-reduced-motion:reduce){.branches-tag,.branches-word{transition:none}}
@media(forced-colors:active){.branches-tag{border:1px solid ButtonText}.branches-tag:focus-visible{outline-color:Highlight}}
`;
const arrow=d=>h('svg',{viewBox:'0 0 20 20','aria-hidden':'true'},h('path',{d}));

function Branches({host,root,words,shapes,signal,doc}){
  const [view,setView]=useState({sky:false,chosen:-1,say:null,note:null,word:null,pages:null,leaf:null,tag:null});
  const starting=useRef(true),r=useRef({host}).current,at=name=>node=>{r[name]=node};
  useLayoutEffect(()=>{
    withInfo('branches',attachFullscreen({scene:r.wrap,head:r.head,stage:r.stage,fill:true,root,signal,label:'冬梢',doc}),signal);
    const merge=next=>setView(was=>({...was,...next}));
    branchesScene(r,{words,shapes},{signal,doc,show:next=>{if(starting.current)merge(next);else flushSync(()=>merge(next))}});
    starting.current=false;
  },[]);
  const {pages,leaf,tag}=view;
  return h(Fragment,null,h('style',null,css),h('section',{className:'branches',ref:at('wrap')},
    h('header',{className:'branches-head',ref:at('head')},h('h2',null,'冬梢'),h('p',null,view.say),
      h('button',{className:'branches-down',type:'button','aria-label':'木立へ戻る',title:'木立へ戻る',hidden:!view.sky,ref:at('down')},arrow('M10 4v12M5 11l5 5 5-5'))),
    h('div',{className:'branches-stage',ref:at('stage')},h('canvas',{'aria-hidden':'true',ref:at('canvas')}),
      h('ul',{className:'branches-list','aria-label':'まだ書かれていない言葉',hidden:view.sky,ref:at('wordList')},
        words.map((entry,k)=>h('li',{key:k},h('button',{type:'button','data-word':String(k),'aria-pressed':view.say===null?undefined:String(k===view.chosen)},entry.word+'、'+count(entry))))),
      // Made anew each time the scene tells them, as before.
      h('ul',{className:'branches-list','aria-label':'この言葉を指しているページ',hidden:!view.sky},
        pages&&pages.titles.map((title,k)=>h('li',{key:pages.n+':'+k},h('button',{type:'button','data-limb':String(k),'aria-pressed':String(k===pages.limb)},title)))),
      h('p',{className:'branches-word',hidden:true,ref:at('word')},view.word===null?null:h(Fragment,null,h('b',null,view.word),'まだ書かれていません')),
      h('button',{className:'branches-tag',type:'button',hidden:true,'aria-label':tag?tag.word+'、'+tag.count+'。この言葉の下から見上げる':undefined,ref:at('tag')},
        tag&&h(Fragment,null,h('span',null,h('b',null,tag.word),tag.count),arrow('M10 16V4M5 9l5-5 5 5'))),
      h('a',{className:'branches-tag',hidden:true,target:'_blank',rel:'noopener',href:leaf?leaf.href:undefined,'aria-label':leaf?leaf.title+'（原文を開く）':undefined,ref:at('leaf')},leaf&&h('b',null,leaf.title))),
    h('p',{className:'branches-note','aria-live':'polite'},view.note)));
}

export function mountBranches(panel,{words,shapes},{signal}={}){
  const doc=panel.ownerDocument;
  const host=doc.createElement('section');host.id='vivia-branches';host.setAttribute('aria-label','冬梢');
  const shadow=host.attachShadow({mode:'open'});panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Branches,{host,root:shadow,words,shapes,signal,doc})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
  return {pages:pointingPages(words)};
}
