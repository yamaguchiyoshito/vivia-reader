import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {bindFullscreen} from '../../runtime/fullscreen/index.js';
import {attachInfo} from '../../ui/info.js';
import {rippleScene} from './scene.js';
// The frame of 波紋 is React: the pond's layers, the three controls, the hint, the card for a chosen
// word, and the dialog for 余韻. It is drawn once and carries no handlers; ripple/scene.js keeps the
// water, the words and everything that is pressed, and finds the elements by id.
const styles=`
:host{display:block;--paper:#F5F5ED;--bg:#E9EEE3;--ink:#263D30;--muted:#46614C;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:var(--ink);font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.pond{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--pond-offset,152px)),1000px);background:#DBE6DB;cursor:crosshair;touch-action:manipulation}
#scene{display:block;min-width:0}
#expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:#DBE6DB;overflow:hidden;overscroll-behavior:contain}
#expanded::backdrop{background:#DBE6DB}
#scene.big{width:100%;height:100%;min-height:0;margin:0;box-sizing:border-box;background:#DBE6DB;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
#scene.big .pond{height:100%;min-height:0;max-height:none;border-radius:0}
#scene.big .surface:focus-visible{border-radius:0}
.surface{position:absolute;inset:0;width:100%;height:100%;border:0;background:none;cursor:crosshair;z-index:1}
.surface:focus-visible{outline:2px solid var(--muted);outline-offset:-5px;border-radius:16px}
.pond canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .water{z-index:0}.disturbance-water{z-index:1}.rings{z-index:2}.disturbance-air{z-index:2}.words{position:absolute;inset:0;z-index:3;pointer-events:none}
.word{position:absolute;transform:translate(-50%,-50%);width:max-content;max-width:min(340px,56%);min-width:44px;min-height:44px;display:grid;place-items:center;text-align:center;padding:8px 10px;border:0;background:none;color:var(--ink);font:400 var(--size,16px)/1.7 var(--serif);letter-spacing:.025em;overflow-wrap:anywhere;cursor:pointer;pointer-events:auto;opacity:0;visibility:hidden}
.word span{display:block;line-break:strict;overflow-wrap:anywhere;text-wrap:pretty}
.word:hover,.word:focus-visible,.word.pinned{color:#192822;text-decoration:underline;text-decoration-color:#46614C88;text-decoration-thickness:1px;text-underline-offset:6px}
.word:focus-visible{outline:2px solid var(--muted);border-radius:12px;outline-offset:2px}
.word:disabled{pointer-events:none;cursor:default}
.controls{position:absolute;right:16px;top:16px;z-index:6;display:flex;gap:6px}
.icon{width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:50%;color:var(--muted);background:#F5F5ED9C;cursor:pointer}
.icon:hover:not(:disabled){background:var(--paper)}.icon:disabled{opacity:.6;cursor:default}
.icon svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--muted);outline-offset:3px}
.hint{position:absolute;top:18px;left:max(22px, var(--pond-word-inset, 22px));max-width:calc(100% - 184px);color:var(--muted);font:400 12px/1.6 var(--sans);opacity:.85;z-index:5;pointer-events:none;transition:opacity 1.4s}
.hint.dismissed{opacity:0}
.near{position:absolute;z-index:5;max-width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;width:max-content;border-radius:12px;background:#F5F5EDF2;padding:8px 12px;box-shadow:0 2px 12px #263D3008;color:var(--ink);font:12px/1.6 var(--sans);cursor:default}
.near a{color:var(--muted);display:inline-flex;min-height:44px;align-items:center;text-underline-offset:3px}
.near details{max-width:260px}.near summary{cursor:pointer;color:var(--muted);min-height:44px;display:flex;align-items:center;text-decoration:underline;text-underline-offset:3px}
.near p{margin:4px 0;overflow-wrap:anywhere}
.near button{border:0;background:none;color:var(--muted);font:inherit;cursor:pointer;min-height:44px;padding:0 8px}
.near .actions{display:flex;align-items:center;gap:10px;justify-content:space-between}
.full-title{font:400 13px/1.6 var(--serif);max-width:260px;overflow-wrap:anywhere}
.dialog{box-sizing:border-box;width:min(440px,calc(100% - 30px));max-height:75dvh;overflow:auto;border:0;border-radius:20px;padding:24px;background:var(--paper);color:var(--ink);font:14px/1.7 var(--sans)}
.dialog::backdrop{background:#263D3033}.dialog h2{font:400 22px/1.4 var(--serif);margin:0}
.dialog header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}
.dialog p{font-size:13px;color:var(--muted)}
.trace{display:grid;gap:6px}
.trace button{border:0;border-radius:8px;text-align:left;background:var(--bg);min-height:44px;font:400 15px/1.6 var(--serif);padding:8px 12px;color:var(--ink);cursor:pointer;overflow-wrap:anywhere}
.trace button:hover{background:#DCE4D4}.trace small{display:block;color:var(--muted);font:12px/1.5 var(--sans)}
.dialog .clear{margin-top:12px;font:13px var(--sans);color:var(--muted);background:none;border:0;min-height:44px;cursor:pointer;text-decoration:underline}.dialog .clear:disabled{opacity:.45}
.dialog a{color:var(--muted);text-underline-offset:3px}
.dialog #cutup-status{margin:0}.dialog #cutup-status:empty{display:none}
.dialog textarea{display:block;box-sizing:border-box;width:100%;height:160px;margin-top:8px;padding:8px;border:1px solid var(--muted);border-radius:8px;background:var(--bg);color:var(--ink);font:13px/1.6 var(--sans)}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:540px){.controls{top:10px;right:10px}.hint{left:12px;top:21px;font-size:11px}.word{max-width:min(340px,calc(78% - 14px));padding:6px 8px}.near{font-size:12px}.dialog{padding:18px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}


:host-context([data-appearance=dark]){--paper:var(--vv-paper);--bg:var(--vv-bg);--ink:var(--vv-ink);--muted:var(--vv-muted);color-scheme:dark}
:host-context([data-appearance=dark]) .pond,
:host-context([data-appearance=dark]) #expanded,
:host-context([data-appearance=dark]) #expanded::backdrop,
:host-context([data-appearance=dark]) #scene.big{background:var(--vv-bg)}
:host-context([data-appearance=dark]) .word:hover,
:host-context([data-appearance=dark]) .word:focus-visible,
:host-context([data-appearance=dark]) .word.pinned{color:var(--vv-ink);background:var(--vv-paper);text-decoration-color:var(--vv-focus)}
:host-context([data-appearance=dark]) .icon,
:host-context([data-appearance=dark]) .near{background:var(--vv-paper);color:var(--vv-ink)}
:host-context([data-appearance=dark]) .trace button:hover{background:var(--vv-sage)}
:host-context([data-appearance=dark]) :focus-visible{outline-color:var(--vv-focus)}

`;
const icon=(...paths)=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},...paths);
function Ripple(){
  return [
    h('style',{key:'css'},styles),
    h('dialog',{key:'expanded',id:'expanded','aria-label':'波紋の全画面表示'}),
    h('div',{key:'scene',id:'scene'},
      h('div',{className:'pond',id:'pond','aria-label':'池の水面'},
        h('canvas',{className:'water',id:'water','aria-hidden':'true'}),
        h('canvas',{className:'disturbance-water',id:'disturbance-water','aria-hidden':'true'}),
        h('button',{className:'surface',id:'surface','aria-label':'水面に触れて新しい波紋を起こす'}),
        h('canvas',{className:'rings',id:'rings','aria-hidden':'true'}),
        h('canvas',{className:'disturbance-air',id:'disturbance-air','aria-hidden':'true'}),
        h('div',{className:'words',id:'words'}),
        h('div',{className:'controls'},
          h('button',{className:'icon',id:'pause','aria-label':'一時停止',title:'一時停止'}),
          h('button',{className:'icon',id:'memory','aria-label':'余韻をたどる',title:'余韻をたどる'},
            icon(h('path',{key:'p',d:'M4 7h16M6 12h12M9 17h6'}),h('circle',{key:'c',cx:'12',cy:'21',r:'.7'}))),
          h('button',{className:'icon',id:'full','aria-label':'全画面表示',title:'全画面表示'})),
        h('div',{className:'hint',id:'hint'},'水面に、触れる。'),
        h('div',{className:'near',id:'near',hidden:true},
          h('p',{className:'full-title',id:'full-title',hidden:true}),
          h('div',{className:'actions'},
            h('a',{id:'source',target:'_blank',rel:'noopener noreferrer'},'記事を読む ↗'),
            h('button',{id:'release','aria-label':'選んだ言葉を離す'},'閉じる')),
          h('details',{id:'reason'},h('summary',null,'出典・つながり'),h('div',{id:'why'}))),
        h('span',{className:'sr',role:'status',id:'announce'})),
      h('dialog',{id:'dialog',className:'dialog','aria-labelledby':'dialog-title'},
        h('header',null,h('h2',{id:'dialog-title'},'余韻'),
          h('button',{id:'close',className:'icon','aria-label':'閉じる'},icon(h('path',{d:'m6 6 12 12M18 6 6 18'})))),
        h('p',null,'消えた言葉にも、もう一度触れられます。このページ内だけで最大42文保持します。未表示の候補も含みます。'),
        h('div',{className:'trace',id:'trace'}),
        h('button',{className:'clear',id:'cutup'},'カットアップ用プロンプトをコピー'),
        h('p',{id:'cutup-status',role:'status'}),
        h('textarea',{id:'cutup-manual',readOnly:true,hidden:true,'aria-label':'カットアップ用プロンプト'}),
        h('button',{className:'clear',id:'clear'},'余韻を消去'),
        h('p',{id:'scope'}),
        h('a',{href:'https://github.com/yamaguchiyoshito/vivia-reader/blob/main/editorial/README.md',target:'_blank',rel:'noopener noreferrer'},'種子の収集規則 ↗'))),
  ];
}
export function mountRipple(panel,index,signal,lifecycle){
  const host=panel.ownerDocument.createElement('div'),root=host.attachShadow({mode:'open'});
  const frame=createRoot(root);
  flushSync(()=>frame.render(h(Ripple)));
  panel.replaceChildren(host);
  const scene=root.getElementById('scene');
  try{
    rippleScene({host,root,panel},index,signal,lifecycle,bindFullscreen);
    attachInfo({id:'ripple',by:root.getElementById('full'),className:'icon',signal});
  }catch(error){
    frame.unmount();
    throw error;
  }
  // The whole screen moves #scene into the dialog. It is put back before React takes the frame away.
  signal.addEventListener('abort',()=>{if(scene.parentNode!==root)root.append(scene);frame.unmount()},{once:true});
}
