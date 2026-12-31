// 発見: the stage in React. The head row and the paper come from data/relations.js frame(), which
// is pinned; the pair, its motion and the copied text are scene.js.
import { createElement as h, useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {frame, readState, saveState} from '../../data/relations.js';
import {restoreHistory, stepHistory} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {copyName, discoveryScene, drawFrom} from './scene.js';

// The screen stops just before the collision: two titles approach, stop short, and leave the space
// between them open. Pressing that space copies the text that starts the collision elsewhere.
const discoveryCss=`
/* View head: the tab names the view; the view shows one quiet row. */
.view-heading{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
/* Sheet: the same paper as the other day views. relations.js is pinned, so its lighter sheet is replaced here. */
:host{--vv-paper:var(--vivia-ui-sheet,#F5F5ED);--vv-field:var(--vv-bg,#E9EEE3);padding-top:var(--vv-head-inset,8px);background:var(--vv-paper);border-radius:var(--vds-interface-radius-panel,16px)}
.view-heading{margin-inline:var(--vv-padding)}
.view-heading h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.view-heading span{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
  .discovery{box-sizing:border-box;width:100%;margin:0 auto;padding:10px var(--vv-padding) 18px;background:var(--vv-paper);color:var(--vv-ink)}
  .discovery [hidden]{display:none!important}
  .discovery-stage{--reach:30px;--approach:var(--reach);--part:calc(var(--reach)*.5);--leave:0ms;--settle:0ms;--word-delay:0ms;display:grid;grid-template-rows:1fr auto 1fr;box-sizing:border-box;max-width:56rem;min-height:clamp(340px,calc(100svh - 330px),520px);margin:0 auto;padding:26px 0 8px}
  .discovery-page{min-width:0;max-width:64%;transition:transform var(--settle) cubic-bezier(.16,1,.3,1),opacity calc(var(--settle)*.4) ease-out}
  .discovery-seed{align-self:end}
  .discovery-peer{align-self:start;justify-self:end;text-align:right}
  .discovery-far .discovery-page{opacity:0;transform:translate(calc(var(--approach)*-1),calc(var(--approach)*-.35))}
  .discovery-far .discovery-peer{transform:translate(var(--approach),calc(var(--approach)*.35))}
  .discovery-placing .discovery-page{transition:none}
  .discovery-leaving .discovery-page{opacity:0;transform:translate(calc(var(--part)*-1),calc(var(--part)*-.35));transition:transform var(--leave) cubic-bezier(.4,0,1,1),opacity var(--leave) ease-in}
  .discovery-leaving .discovery-peer{transform:translate(var(--part),calc(var(--part)*.35))}
  .discovery-stage.discovery-leaving .discovery-gap .discovery-word{opacity:0;transition:opacity calc(var(--leave)*.6) ease-in}
  .discovery h3{margin:0;font:600 clamp(23px,2.7vw,34px)/1.5 var(--vv-serif);word-break:keep-all;overflow-wrap:anywhere;line-break:strict;text-wrap:balance}
  .discovery h3 a{color:var(--vv-ink);text-decoration:none}
  .discovery h3 a:hover{text-decoration:underline;text-decoration-color:var(--vv-rule);text-underline-offset:.2em}
  .discovery-copy{max-width:30em;margin:10px 0 0;font:14px/1.85 var(--vv-sans);color:var(--vv-subtle);min-height:1.85em;transition:opacity .5s ease-out}
  .discovery-copy:empty{opacity:0}
  .discovery-peer .discovery-copy{margin-left:auto}
  .discovery .discovery-gap{display:grid;place-items:center;box-sizing:border-box;width:100%;min-height:96px;margin:6px 0;padding:0 12px;border:0;border-radius:var(--vds-interface-radius-panel,16px);background:transparent;color:var(--vv-accent);font:13px/1.6 var(--vv-sans);text-align:center;cursor:pointer;transition:background-color .3s}
  .discovery .discovery-gap:disabled{cursor:default}
  .discovery .discovery-gap:hover:enabled,.discovery .discovery-gap:focus-visible{background:var(--vv-field)}
  .discovery-word{letter-spacing:.22em;margin-right:-.22em;opacity:0}
  .discovery-stage:not(.discovery-far) .discovery-gap:enabled .discovery-word{opacity:1;transition:opacity .7s ease-out var(--word-delay)}
  .discovery-copied .discovery-word{letter-spacing:.04em;margin-right:0;color:var(--vv-subtle)}
  .discovery-nav{display:flex;justify-content:flex-end;gap:4px;max-width:56rem;margin:0 auto}
  .discovery .discovery-nav button{display:grid;place-items:center;width:44px;height:44px;padding:0;border-color:transparent;border-radius:var(--vds-interface-radius-tab,999px);background:transparent;color:var(--vv-accent)}
  .discovery .discovery-nav button:hover:enabled{border-color:var(--vv-rule)}
  .discovery .discovery-nav button:disabled{opacity:.4;cursor:default}
  .discovery-nav svg{width:18px;height:18px;pointer-events:none}
  .discovery-manual{max-width:56rem;margin:10px auto 0}
  .discovery-manual p{margin:0 0 6px;font:13px/1.6 var(--vv-sans);color:var(--vv-subtle)}
  .discovery-manual textarea{box-sizing:border-box;width:100%;min-height:9em;padding:8px;font:14px/1.6 var(--vv-sans)}
  .discovery-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  @media(max-width:700px){.discovery-stage{--reach:16px;min-height:clamp(380px,calc(100svh - 300px),560px);padding-top:18px}.discovery-page{max-width:92%}.discovery-copy{font-size:13px;min-height:3.7em}.discovery .discovery-gap{min-height:80px}}
  @media(prefers-reduced-motion:reduce){.discovery-word,.discovery .discovery-gap,.discovery-copy{transition:none!important}.discovery-page{transform:none!important;transition:opacity var(--leave) linear!important}}
`;
const ICON={'aria-hidden':'true',viewBox:'0 0 24 24'};
const STROKE={fill:'none',stroke:'currentColor',strokeWidth:'1.8',strokeLinecap:'round',strokeLinejoin:'round'};
function Side({extra,refs}){
  return h('article',{className:'discovery-page '+extra,ref:refs.box},h('h3',{ref:refs.name}),h('p',{className:'discovery-copy',ref:refs.copy}));
}
function Arrow({label,d,onClick,button}){
  return h('button',{type:'button',title:label,'aria-label':label,onClick,ref:button},h('svg',ICON,h('path',{d,...STROKE})));
}
const side=()=>({box:{current:null},name:{current:null},copy:{current:null}});
const held=refs=>({box:refs.box.current,name:refs.name.current,copy:refs.copy.current});

// Everything inside the stage is written by the scene: this draws it once and leaves it alone.
function Discovery({model,start,remember,signal,lifecycle,scene}){
  const wrapper=useRef(null),stage=useRef(null),gap=useRef(null),word=useRef(null),status=useRef(null);
  const manual=useRef(null),manualText=useRef(null),back=useRef(null),first=useRef(side()).current,second=useRef(side()).current;
  useLayoutEffect(()=>{
    if(!start)return;
    scene.current=discoveryScene({wrapper:wrapper.current,stage:stage.current,first:held(first),second:held(second),gap:gap.current,word:word.current,
      status:status.current,manual:manual.current,manualText:manualText.current,back:back.current},model,{...start,remember,signal,lifecycle});
  },[]);
  if(!start)return h('section',{className:'discovery'},h('p',null,'並べられる記事がまだありません。'));
  return h('section',{className:'discovery',ref:wrapper},
    h('div',{className:'discovery-stage',ref:stage},
      h(Side,{extra:'discovery-seed',refs:first}),
      h('button',{type:'button',className:'discovery-gap','aria-label':copyName,disabled:true,ref:gap},h('span',{className:'discovery-word',ref:word},'ぶつける')),
      h(Side,{extra:'discovery-peer',refs:second})),
    h('output',{className:'discovery-status','aria-live':'polite',ref:status}),
    h('div',{className:'discovery-manual',hidden:true,ref:manual},
      h('p',null,'自動でコピーできませんでした。下の文を選んでコピーしてください。'),
      h('textarea',{readOnly:true,'aria-label':'手動コピー用の文',ref:manualText})),
    h('div',{className:'discovery-nav'},
      h(Arrow,{label:'前の組',d:'m15 5-7 7 7 7',onClick:()=>scene.current.move(-1),button:back}),
      h(Arrow,{label:'次の組',d:'m9 5 7 7-7 7',onClick:()=>scene.current.move(1)})));
}

export function mount(panel, model, signal,lifecycle) {
  const {body,setSummary} = frame(panel, '発見', discoveryCss);
  {const host=panel.firstElementChild,root=host.shadowRoot;withInfo('discovery',attachFullscreen({scene:host,head:root.querySelector('.view-heading'),root,signal,lifecycle,label:'発見',pad:false,sheet:true}),signal);}
  setSummary('まだ、出会っていない二つ。');
  // The pair to open with is decided before anything is drawn: a pair kept from before, or a new one.
  const byId=new Set(model.pages.map(page=>page.id));
  let history=restoreHistory(readState('discovery'),id=>byId.has(id));
  const restored=history.pairs.length>0;
  if(!restored)history=stepHistory(history,1,drawFrom(model.pages));
  const start=history.pairs.length?{history,restored}:null;
  const scene={current:null},root=createRoot(body);
  flushSync(()=>root.render(h(Discovery,{model,start,remember:state=>saveState('discovery',state),signal,lifecycle,scene})));
  signal.addEventListener('abort', () => {scene.current?.dispose();root.unmount()}, {once:true});
}
