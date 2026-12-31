// 雨景, the frame: the controls above, the three canvases, the place for the falling titles,
// the preview and the settings sheet. React draws it once; the rain is the scene's (scene.js).
import {attachInfo} from '../../ui/info.js';
import { createElement as h, Fragment, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {frameScheduler} from '../../runtime/animation/frames.js';
import {rainScene} from './scene.js';

const css=`
:host{--ink:#192822;--green:#354c3d;--muted:#46614c;--sage:#dce4d4;--rule:#ccdad1;--paper:#fcfdfb;--serif:"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif;color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP",sans-serif}
*{box-sizing:border-box}.wrap,h1,h2,p{margin:0}.wrap{display:grid;grid-template-rows:auto minmax(0,1fr);height:100vh;height:100dvh;background:var(--paper)}
button{font:inherit;color:inherit}button,a{touch-action:manipulation}button{cursor:pointer;border:none;background:none;padding:0;color:inherit}a{color:inherit}button:focus-visible,a:focus-visible{outline:3px solid #006952;outline-offset:2px}button:disabled{opacity:.5;cursor:default}
[hidden]{display:none!important}
header,.row,.action,nav{display:flex;align-items:center}
header{position:relative;justify-content:space-between;background:var(--paper);z-index:5;border-bottom:1px solid var(--rule)}
.drop{text-decoration:none;cursor:pointer}
nav{position:absolute;left:50%;transform:translateX(-50%);gap:2px}nav button{position:relative;color:#46614c;font-size:14px;min-width:65px;min-height:40px;letter-spacing:.08em}
nav button[aria-pressed=true]{color:var(--ink);font-weight:600}nav button[aria-pressed=true]:after{content:'';position:absolute;height:2px;width:25px;bottom:0;left:50%;transform:translateX(-50%);background:var(--green)}
i{display:inline-flex}i svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}.row{gap:9px}.action,.button{justify-content:center;gap:8px;min-height:42px;padding:0 12px;border-radius:8px;color:var(--green);font-size:14px}.action.icon{width:42px;padding:0}.button{background:var(--green);color:white}.action:hover,nav button:hover,.action[aria-expanded=true]{background:#e9eee3}.button:hover{background:var(--ink)}
main{position:relative;isolation:isolate;overflow:hidden;background:#f5f7f3}canvas,#drops{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#drops{overflow:clip}.lane{position:absolute;top:0;overflow:clip;mask-image:linear-gradient(transparent,#000 4%,#000 94%,transparent);-webkit-mask-image:linear-gradient(transparent,#000 4%,#000 94%,transparent)}
.drop{pointer-events:auto;position:absolute;left:50%;top:0;background:transparent;writing-mode:vertical-rl;white-space:nowrap;letter-spacing:.12em;line-height:1.5;text-align:start;display:flex;align-items:center;flex-direction:column;align-items:flex-start;justify-content:center;min-width:40px;min-height:40px;color:#19352d;text-shadow:0 0 5px white,0 0 2px white,0 1px 3px white;font-family:var(--serif);font-weight:500;will-change:transform;transition:opacity .36s,color .24s}
.drop span{display:block}.drop:before{position:absolute;content:'';bottom:calc(100% + 7px);left:50%;width:1px;height:var(--tail);background:linear-gradient(transparent,currentColor);opacity:.53}
.drop:after{content:'';position:absolute;top:calc(100% + 9px);left:50%;margin-left:-.13em;width:.26em;height:.31em;border:1px solid currentColor;background:linear-gradient(145deg,transparent 10%, #fff7 28%, currentColor 100%);border-radius:62% 62% 50% 50%;opacity:.82}
.lane[data-d="2"] .drop{color:#426554}.lane[data-d="3"] .drop{color:#4e695d}
#drops .sharp .drop{color:#18382b}.lane.soft .drop{opacity:.14;filter:blur(1.3px);pointer-events:none}
#drops .over .drop{color:#124731;background:linear-gradient(90deg,transparent,#ffffffe0,transparent);outline:none}#drops .over .drop:after{outline:1px solid currentColor;outline-offset:4px}#drops .over{z-index:2;mask-image:none}
.drop:focus-visible span{outline:2px solid #167052}
#toggle{width:42px;height:42px;color:white;background:var(--green);border-radius:50%;margin-right:6px}#toggle:hover{background:var(--ink)}
#preview{z-index:4;position:absolute;bottom:24px;left:50%;transform:translateX(-50%);padding:14px 23px;pointer-events:none;text-align:center;width:max-content;max-width:min(90%,620px);background:#fffffff2;border:1px solid #ffffff;border-radius:5px;box-shadow:0 5px 26px #243d2d13;font:500 17px/1.65 var(--serif)}#preview small{display:block;font:12px/1.5 sans-serif;color:var(--muted);margin-top:4px}
dialog{border:1px solid var(--rule);background:var(--paper);width:min(470px,93vw);max-height:85vh;max-height:85dvh;border-radius:13px;padding:22px;color:inherit;box-shadow:0 16px 65px #18373222}dialog::backdrop{background:#253f302a;backdrop-filter:blur(2px)}.sheet{display:flex;flex-direction:column;gap:16px}.sheet h2{font:500 22px var(--serif)}.sheet p{font-size:14px;line-height:1.85;color:var(--muted)}.between{justify-content:space-between}.sheetHeader{position:sticky;top:-22px;background:var(--paper);z-index:2}
.picker{display:flex;gap:6px;flex-wrap:wrap}.picker button{color:var(--muted);border:1px solid var(--rule);padding:7px 11px;font-size:14px;border-radius:6px}.picker button[aria-pressed=true]{color:white;background:var(--green);text-decoration:underline;text-underline-offset:4px}
.options{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.options strong{font-weight:500;font-size:15px}
.sr{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
:host{display:block;font-size:14px;line-height:1.55;color-scheme:light}
.wrap{height:clamp(398px,calc(100dvh - var(--offset,224px)),1100px);border:1px solid var(--rule);border-radius:14px;overflow:clip}
header{min-height:56px;padding:2px 14px}#toggle{width:38px;height:38px;min-height:38px;margin:0}
.drop{font-family:var(--serif)}
#preview{max-height:58%;overflow:hidden;overflow-wrap:anywhere}
#preview img{float:left;max-width:min(22vw,120px);height:76px;object-fit:cover;margin-right:12px;border-radius:3px}
#preview small{line-height:1.65}
#expanded{inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;margin:0;border:0;border-radius:0;overscroll-behavior:contain}
.wrap.big{width:100%;height:100%;border:0;border-radius:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}
@media(max-width:700px){nav{position:static;transform:none;gap:0;flex:1;justify-content:center}nav button{min-width:0;max-width:50px;flex:1;font-size:13px;letter-spacing:0}.action.icon,#toggle{width:clamp(30px,9.8vw,40px)}#toggle{height:clamp(30px,9.8vw,40px);min-height:0}.row{gap:0}header{min-height:50px;padding:0 5px}#preview{font-size:15px;padding:8px 12px}dialog{padding:14px}}
/* Quiet Instruments — contemplative content, instrumental controls */
:host{--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif);font-family:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif)}
.wrap{border:0;border-radius:var(--vds-interface-radius-panel,16px)}
.wrap.big{border-radius:0}
/* Enlarged, the rain is the whole screen, edge to edge, and the controls lie on it. */
.wrap.big{padding:0}
.wrap.big header{position:absolute;top:0;left:0;right:0;padding-top:max(8px,env(safe-area-inset-top));padding-left:max(12px,env(safe-area-inset-left));padding-right:max(12px,env(safe-area-inset-right));border:0;background:none}
.wrap.big main{position:absolute;inset:0}
header{border-bottom:0;min-height:60px;padding:8px 12px}
nav{gap:4px}
nav button{border-radius:var(--vds-interface-radius-tab,999px);min-height:44px;letter-spacing:0}
nav button[aria-pressed=true]{background:var(--sage);font-weight:500;text-decoration:underline;text-underline-offset:4px}
nav button[aria-pressed=true]:after{display:none}
.action.icon,#toggle{width:44px;height:44px;min-width:44px;min-height:44px;border-radius:50%}
.action.icon{background:#e9eee3}
#toggle{background:var(--green);color:white}
.action.icon:hover{background:var(--sage)}
#toggle:hover{background:var(--ink)}
.action,.button{border-radius:var(--vds-interface-radius-tab,999px);min-height:44px}
.drop{font-family:var(--serif);font-weight:400}
#preview{border:0;border-radius:var(--vds-interface-radius-panel,16px);font:400 17px/1.8 var(--serif)}
#preview small{font-family:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif)}
dialog{border-radius:var(--vds-interface-radius-floating,24px)}
.sheet h2{font:500 20px/1.4 var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif)}
.picker button{min-height:44px;border-radius:var(--vds-interface-radius-tab,999px);border-color:var(--muted)}
@media(max-width:700px){header{padding:4px 8px}.row{gap:4px}nav button{min-width:44px;max-width:none}}
@media(max-width:440px){header{display:grid;grid-template-columns:1fr 1fr;gap:4px}header>.row:last-child{justify-self:end}nav{grid-row:2;grid-column:1/-1;justify-content:center}nav button{flex:1;max-width:80px}#preview{font-size:16px}}
:host-context([data-appearance=dark]){--ink:var(--vv-ink);--green:var(--vv-action);--muted:var(--vv-muted);--sage:var(--vv-sage);--rule:var(--vv-rule);--paper:var(--vv-paper);color-scheme:dark}
:host-context([data-appearance=dark]) main{background:#192822}
:host-context([data-appearance=dark]) nav button{color:var(--vv-muted)}
:host-context([data-appearance=dark]) .action.icon,
:host-context([data-appearance=dark]) .action:hover,
:host-context([data-appearance=dark]) nav button:hover{background:var(--vv-sage)}
:host-context([data-appearance=dark]) .button{color:var(--vv-on-active);background:var(--vv-action)}
:host-context([data-appearance=dark]) .drop,
:host-context([data-appearance=dark]) .lane .drop,
:host-context([data-appearance=dark]) #drops .sharp .drop{color:var(--vv-ink);text-shadow:0 0 4px #101C16,0 1px 3px #101C16}
:host-context([data-appearance=dark]) #drops .over .drop{color:var(--vv-ink);background:var(--vv-paper)}
:host-context([data-appearance=dark]) #preview{background:var(--vv-paper);border-color:var(--vv-rule);color:var(--vv-ink)}
:host-context([data-appearance=dark]) button:focus-visible,
:host-context([data-appearance=dark]) a:focus-visible{outline-color:var(--vv-focus)}

 
:host-context([data-appearance=dark]) #toggle,
:host-context([data-appearance=dark]) .picker button[aria-pressed=true]{color:var(--vv-on-active);background:var(--vv-action)}
:host-context([data-appearance=dark]) #toggle:hover,
:host-context([data-appearance=dark]) .button:hover{background:var(--vv-muted)}
:host-context([data-appearance=dark]) nav button[aria-pressed=true]{color:var(--vv-ink);background:var(--vv-sage)}
:host-context([data-appearance=dark]) .action[aria-expanded=true]{background:var(--vv-sage)}
:host-context([data-appearance=dark]) .drop:focus-visible span{outline-color:var(--vv-focus)}

`;

function Rain({box,doc,frames,pages,signal,lifecycle}){
 useLayoutEffect(()=>{rainScene({box,doc,frames},pages,signal,lifecycle)},[]);
 const hidden={'aria-hidden':'true'};
 return h(Fragment,null,h('style',null,css),h('dialog',{id:'expanded','aria-label':'雨景'}),h('div',{className:'wrap'},
  h('header',null,
   h('div',{className:'row'},h('button',{className:'action icon',id:'toggle'}),
    h('button',{className:'action icon',id:'shuffle',title:'記事を入れ替える','aria-label':'記事を入れ替える'},h('i',{'data-i':'shuffle'}))),
   h('nav',{'aria-label':'ピントを合わせる距離'},h('button',{'aria-pressed':'true'},'全景'),h('button',{'aria-pressed':'false'},'前景'),
    h('button',{'aria-pressed':'false'},'中景'),h('button',{'aria-pressed':'false'},'背景')),
   h('div',{className:'row'},h('button',{id:'settings',title:'雨の設定','aria-label':'雨の設定',className:'action icon'},h('i',{'data-i':'settings'})),
    h('button',{id:'full',className:'action icon'},h('i')))),
  h('main',{'aria-label':'降ってくる記事名'},h('canvas',{id:'view',...hidden}),h('canvas',{id:'atmosphere',...hidden}),h('canvas',{id:'rain',...hidden}),
   h('div',{id:'drops'}),h('div',{id:'preview',hidden:true})),
  h('div',{id:'announce',className:'sr',role:'status'}),
  h('dialog',{id:'panel','aria-labelledby':'pTitle'},h('div',{className:'sheet'},
   h('div',{className:'row between sheetHeader'},h('h2',{id:'pTitle'},'雨の設定'),
    // The attribute itself, so the sheet puts focus here when it opens (React would focus it now instead).
    h('button',{className:'action icon',id:'close','aria-label':'閉じる',ref:node=>{node?.setAttribute('autofocus','')}},h('i',{'data-i':'x'}))),
   h('div',{id:'content',className:'sheet'})))));
}

export function mountRain(container,pages,signal,lifecycle){
 const frames=frameScheduler.client('rain',signal,()=>lifecycle?.active!==false);
 const box=document.createElement('section');box.className='ukei';box.setAttribute('aria-label','雨景');
 container.replaceChildren(box);
 const doc=box.attachShadow({mode:'open'});
 const root=createRoot(doc);
 // Drawn before this returns, as the screen was before.
 flushSync(()=>root.render(h(Rain,{box,doc,frames,pages,signal,lifecycle})));
 attachInfo({id:'rain',by:doc.getElementById('full'),className:'action icon',signal});
 signal.addEventListener('abort',()=>{
  // The enlarged rain may still be inside its dialog: put it back where React drew it first.
  const wrap=doc.querySelector('.wrap');if(wrap&&wrap.parentNode!==doc)doc.append(wrap);
  root.unmount();
 },{once:true});
}
