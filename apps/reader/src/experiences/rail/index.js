import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {network,railScene} from './scene.js';
// vivia-rail-module v3
// The frame of 路線 is React; the diagram, the selectors, the routes and the preview are rail/scene.js,
// which finds the elements below by their classes and fills them as before.
export {network};
const CSS=`
/* vivia. shared heading / rail controls */
:host(#vivia-project-rail) { width: min(1184px, calc(100vw - 32px), 100%); }
:host #vv-fullnet section {
--pad: var(--vv-padding, clamp(12px,2vw,26px));
padding: var(--vv-head-inset,8px) var(--pad) 22px;
border: 0; border-radius: 0;
}
/* View head: the tab names the view; the view shows one quiet row. */
:host #vv-fullnet header { display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none }
:host #vv-fullnet h2 { position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap }
:host #vv-fullnet .total { flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left }
:host #vv-fullnet .rail-tools {
display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
padding: 0 0 12px; border-bottom: 1px solid var(--rule);
}
:host #vv-fullnet .rail-tools nav:not(:empty) { display: flex; align-items: center; gap: 3px; }
:host #vv-fullnet .rail-tools button { border-radius: var(--vds-interface-radius-tab,999px); min-height: 44px; }
:host #vv-fullnet .rail-tools button[aria-pressed=true] { text-decoration: underline; text-underline-offset: .3em; }
:host #vv-fullnet .selectors { gap: 8px; }
:host #vv-fullnet .selectors:has(.source[hidden]) { flex: 1 1 120px; }
:host #vv-fullnet .selectors select { border: 1px solid var(--rule); border-radius: var(--vds-interface-radius-input,8px); }
:host #vv-fullnet .selectors .from { font-size: 13px; color: var(--muted); }
:host #vv-fullnet .rail-tools :is(button, select):focus-visible { outline: 2px solid var(--deep); outline-offset: 2px; }
:host #vv-fullnet .body > div { min-width: 0; }
@media(max-width:700px) {
:host #vv-fullnet .rail-tools { padding: 0 0 8px; }
}
@media(max-width:560px) {
:host #vv-fullnet .rail-tools { gap: 6px; }
:host #vv-fullnet .selectors { gap: 4px; }
}
@media(pointer:coarse) { :host #vv-fullnet .rail-tools button { min-height: 44px; } }
/* vivia. white rail */
:host(#vivia-project-rail) { color-scheme: inherit; }
:host #vv-fullnet {
color-scheme: inherit;
--paper:var(--vv-paper);
--ink:var(--vv-ink);
--muted:var(--vv-muted);
--deep:var(--vv-action);
--wash:var(--vv-bg);
--rule:var(--vv-rule);
}
:host #vv-fullnet .back[aria-pressed=true] { text-decoration: underline; text-underline-offset: .35em; }
#vv-fullnet{ --paper:light-dark(#fcfbf7,#202724);--ink:light-dark(#1d332c,#f2f6ed);--muted:light-dark(#53665e,#c3d0ca);--rule:light-dark(#d7ddd4,#46594e);--deep:light-dark(#255c44,#b0dfc1); --wash:light-dark(#e8f2e9,#2f463b);--single:light-dark(#7a7063,#d8c9af); --c0:light-dark(#315e91,#95beff);--c1:light-dark(#0b815e,#5dd5a4);--c2:light-dark(#cc5325,#ff9d61);--c3:light-dark(#9061a7,#d0a0ed);--c4:light-dark(#068593,#57cdcf);--c5:light-dark(#b34b69,#f893ae);--c6:light-dark(#357e77,#72c9b2); padding:clamp(4px,1vw,10px);font:14px/1.5 system-ui,sans-serif;color:var(--ink); } #vv-fullnet *{box-sizing:border-box}
#vv-fullnet section{background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:9px clamp(8px,2vw,16px) 12px} #vv-fullnet header,#vv-fullnet .focus,#vv-fullnet .ways{display:flex;align-items:center;gap:5px;flex-wrap:wrap} #vv-fullnet header{border-bottom:1px solid var(--rule);padding-bottom:7px;gap:4px 9px} #vv-fullnet h2{margin:0 3px 0 0;font:600 22px/1.5 "Yu Mincho",serif;color:var(--ink)} #vv-fullnet button,#vv-fullnet select{font:inherit;color:var(--ink);background:transparent;border:0;padding:6px 9px;min-height:38px} #vv-fullnet button:disabled{opacity:.45}
#vv-fullnet select{width:178px;margin-left:auto;max-width:100%;text-overflow:ellipsis;color:var(--ink);background:var(--paper)} #vv-fullnet .back{color:var(--deep);border-radius:5px} #vv-fullnet .back[aria-pressed=true]{color:var(--paper);background:var(--deep)} #vv-fullnet .ways button[aria-pressed=true]{color:var(--deep);font-weight:600;text-decoration:underline;text-underline-offset:4px} #vv-fullnet .focus{padding:8px 1px 0;min-height:46px} #vv-fullnet .ways{margin-left:auto;gap:2px} #vv-fullnet .ways button{font-size:13px;padding:4px 7px} #vv-fullnet .total,#vv-fullnet small,#vv-fullnet .ways span{font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}
#vv-fullnet .map{position:relative;isolation:isolate} #vv-fullnet canvas{display:block;width:100%;height:100%} #vv-fullnet .hits button{position:absolute;min-height:0;padding:0;border-radius:5px} #vv-fullnet footer{border-top:1px solid var(--rule);padding:10px 1px 0;min-height:84px;overflow-wrap:anywhere} #vv-fullnet small{display:inline-block;margin-right:9px} #vv-fullnet footer a{color:var(--ink);font:600 16px/1.45 "Yu Mincho",serif;text-decoration:underline;text-underline-offset:3px} #vv-fullnet p{margin:4px 0 0;color:var(--muted);display:block} #vv-fullnet [hidden]{display:none}
@media(max-width:550px){#vv-fullnet select{font-size:16px;min-width:120px;width:auto;flex:1}#vv-fullnet .total{margin-left:auto}#vv-fullnet .ways{justify-content:flex-end}} @media(max-width:435px){#vv-fullnet select{flex-basis:100%;min-width:0}} @media(pointer:coarse){#vv-fullnet header button,#vv-fullnet select,#vv-fullnet .ways button{min-height:44px}} :host{display:block;margin:auto;width:min(1184px,calc(100vw - 24px),100%);color-scheme:inherit} #vv-fullnet{padding:0} #vv-fullnet h2,#vv-fullnet footer a{font-family:var(--vv-serif,serif)} #vv-fullnet .map{overflow:hidden} #vv-fullnet .cursor-interaction,#vv-fullnet button{cursor:pointer} #vv-fullnet button:disabled{cursor:default}
#vv-fullnet header{gap:4px 6px} #vv-fullnet button:hover:not(.hits button):not([aria-pressed=true]):not(:disabled),#vv-fullnet select:hover{background:var(--wash)} #vv-fullnet .selectors{display:flex;align-items:center;min-width:0;flex:1 1 240px;justify-content:flex-end;gap:4px} #vv-fullnet .selectors select{flex:1 1 80px;min-width:0;max-width:238px;margin:0} #vv-fullnet nav button{padding-inline:8px;border-radius:5px} #vv-fullnet nav button[aria-pressed=true]{background:var(--deep);color:var(--paper)} #vv-fullnet .body{display:grid;grid-template-columns:minmax(0,1fr)} #vv-fullnet .focus{padding:0;min-height:44px;gap:2px} #vv-fullnet .zoom button{width:44px;font-size:18px}
#vv-fullnet .drag{color:var(--muted);font-size:13px} #vv-fullnet footer{align-self:start;background:var(--paper)} #vv-fullnet footer a{display:block} #vv-fullnet nav:empty{display:none} @media(max-width:800px){#vv-fullnet .selectors{flex-basis:100%}#vv-fullnet .selectors select{max-width:none}} @media(max-width:450px){#vv-fullnet nav button{padding-inline:5px;font-size:13px}#vv-fullnet header{gap:3px}#vv-fullnet .back{padding-inline:5px}} @media(min-width:1010px){ #vv-fullnet .body{grid-template-columns:minmax(0,1fr) 232px;gap:18px}
#vv-fullnet footer{align-self:stretch;position:static;padding:24px 0 12px 18px;border:0;border-left:1px solid var(--rule)} #vv-fullnet footer a{margin-top:7px} }
/* The diagram sets the desktop row height, even for very long articles. */
#vv-fullnet footer { min-width:0; min-height:0; overflow:auto; scrollbar-width:thin; }
#vv-fullnet footer:focus-visible { outline:2px solid var(--deep); outline-offset:-2px; }
#vv-fullnet footer p { margin:12px 0 0; white-space:pre-line; font:14px/1.75 var(--vv-sans,system-ui); }
#vv-fullnet footer img { display:block; width:100%; height:auto; max-height:185px;
  object-fit:contain; margin-top:13px; border-radius:4px; }
@media(min-width:1010px) {
  #vv-fullnet footer { contain:size; padding:18px 6px 8px 18px; }
}
@media(max-width:1009.98px) {
  #vv-fullnet footer { max-height:55vh; padding:14px 6px 12px; }
  #vv-fullnet footer img { max-height:24vh; }
}
`;
const n='\n';
function Rail({history}){
  return [
    h('div',{key:'net',id:'vv-fullnet',lang:'ja'},n,
      h('section',{'aria-label':'vivia 路線の全景'},n,
        h('header',null,h('h2',null,'路線'),h('span',{className:'total'})),n,
        h('div',{className:'rail-tools',role:'group','aria-label':'路線の表示と駅の選択'},n,
          h('button',{className:'back cursor-interaction',type:'button'},'全景'),h('nav',{'aria-label':'駅数'}),n,
          h('div',{className:'selectors'},
            h('select',{className:'source cursor-interaction','aria-label':'起点'}),
            h('span',{className:'from'},'から'),
            h('select',{className:'dest cursor-interaction','aria-label':'駅名から記事を選ぶ'})),n),n,
        h('div',{className:'body'},h('div',null,n,
          h('div',{className:'map',role:'group','aria-label':'記事の路線図'},n,
            h('canvas',{'aria-hidden':'true'}),h('div',{className:'hits'}),n),n,
          h('div',{className:'focus',hidden:true},h('strong'),
            h('div',{className:'zoom'},
              h('button',{'aria-label':'縮小',className:'minus',type:'button'},'−'),
              h('button',{'aria-label':'拡大',className:'plus',type:'button'},'＋')),
            h('span',{className:'drag'}),h('div',{className:'ways','aria-live':'polite'})),n),
          h('footer',{role:'region','aria-label':'駅の記事プレビュー',tabIndex:0},
            h('small'),h('a',{rel:'noopener noreferrer',target:'_blank'}),
            h('div',{className:'rail-content'},h('p')))),n),n),
    n,h('style',{key:'css'},CSS),n,
    // 路線の変遷 belongs to the overview: it sits below the diagram and is hidden inside a network.
    history?h('div',{key:'past',style:{padding:'0 var(--vv-padding, clamp(12px,2vw,26px)) 22px'}},
      h('section',{'aria-label':'路線の変遷'})):null,
  ];
}
export function mountWhole(shadow,all,signal,{readPage,articlePreviewBody,routeExcerpt,lifecycle,history}){
  if(!all.size){shadow.textContent='表示できる駅がありません。';return}
  const root=createRoot(shadow);
  flushSync(()=>root.render(h(Rail,{history:Boolean(history)})));
  signal.addEventListener('abort',()=>root.unmount(),{once:true});
  const past=shadow.querySelector('#vv-fullnet~div'),records=past?.firstElementChild;
  try{
    return railScene({shadow,past:past??shadow.ownerDocument.createElement('div'),records},all,signal,
      {readPage,articlePreviewBody,routeExcerpt,lifecycle,history,
        fullscreen:()=>withInfo('rail',attachFullscreen({scene:shadow.host,head:shadow.querySelector('#vv-fullnet header'),root:shadow,signal,lifecycle,label:'路線',pad:false,sheet:true}),signal)});
  }catch(error){
    root.unmount();
    throw error;
  }
}
