// 継目, the frame: the row above, the strip, the bar of orders, the place where a pair is
// read, the dialog. React draws it once; what stands in it is the scene's (scene.js).
import { createElement as h, Fragment, useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {seamsScene, paths} from './scene.js';
import {sheet} from './style.js';

const css = sheet + `
.head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
`;


const icon = name => h('svg', {viewBox: '0 0 24 24', 'aria-hidden': 'true'}, h('path', {d: paths[name]}));

function Seams({root, data, signal, lifecycle, seamHistory, sourceURL, doc}) {
  const scene = useRef(null), head = useRef(null), dialog = useRef(null);
  useLayoutEffect(() => {
    attachFullscreen({scene: scene.current, head: head.current, root, signal, lifecycle, sheet: true,
      label: '継目', blocked: () => dialog.current.open, doc});
    seamsScene({root, scene: scene.current, dialog: dialog.current}, data, {signal, lifecycle, seamHistory, sourceURL, doc});
  }, []);
  return h(Fragment, null, h('style', null, css), h('div', {className: 'seams', ref: scene},
    h('header', {className: 'head', ref: head},
      h('h2', null, '継目'), h('p', {id: 'help'}),
      h('button', {id: 'info', className: 'icon', 'aria-label': 'この画面の読み方', title: 'この画面の読み方'}, icon('info'))),
    h('div', {id: 'scroll'},
      h('div', {id: 'strip', role: 'group', 'aria-label': '左から順に並ぶ紙片と継ぎ目'},
        h('canvas', {id: 'land', 'aria-hidden': 'true'}),
        h('div', {id: 'hands'}),
        h('div', {id: 'meet', 'aria-hidden': 'true'}, h('p', {className: 'meet tail', id: 'tail'}), h('p', {className: 'meet lead', id: 'lead'})),
        h('div', {id: 'mist', hidden: true},
          h('p', null, 'まだ、紙片がありません。'),
          h('button', {id: 'begin', className: 'cta'}, '最初の一節を選ぶ')))),
    h('div', {id: 'bar'},
      h('div', {className: 'ctl'},
        h('div', {role: 'group', 'aria-label': '紙片の並び', className: 'segment'},
          h('button', {'data-mode': 'a'}, '見本 A'), h('button', {'data-mode': 'b'}, '見本 B'), h('button', {'data-mode': 'c'}, '見本 C'),
          h('button', {'data-mode': 'random', id: 'shuffle', className: 'icon', 'aria-label': 'ランダムな並び', title: 'ランダムな並び'}, icon('shuffle')),
          h('button', {'data-mode': 'self'}, '自分の順')),
        h('span', {className: 'caption', id: 'guide'})),
      h('div', {className: 'actions'},
        h('button', {id: 'undo', className: 'icon', title: '最後の一枚を外す', 'aria-label': '最後の一枚を外す', hidden: true}, icon('undo')),
        h('button', {id: 'pick', className: 'cta'}))),
    h('div', {id: 'read'},
      h('div', {className: 'pairhead'},
        h('button', {className: 'icon', id: 'prev'}, icon('prev')), h('div', {id: 'kind'}), h('button', {className: 'icon', id: 'next'}, icon('next'))),
      h('div', {id: 'lines', 'aria-live': 'polite', 'aria-atomic': 'true'}),
      h('p', {id: 'said', className: 'caption', role: 'status'})),
    h('div', {className: 'foot'},
      h('span', {id: 'note', className: 'caption'}),
      h('button', {id: 'erase', hidden: true}, '自分の並びを消す')),
    h('dialog', {'aria-labelledby': 'dtitle', id: 'dialog', ref: dialog},
      h('div', {className: 'dialogbar'},
        h('h2', {id: 'dtitle'}), h('button', {className: 'icon', id: 'close', 'aria-label': '閉じる'}, icon('close'))),
      h('div', {className: 'modalbody', id: 'dbody'}))));
}

export function mountSeams(panel, data, {signal, lifecycle, seamHistory, sourceURL}) {
  const doc = panel.ownerDocument;
  const host = doc.createElement('section'), shadow = host.attachShadow({mode: 'open'});
  panel.replaceChildren(host);
  const root = createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(() => root.render(h(Seams, {root: shadow, data, signal, lifecycle, seamHistory, sourceURL, doc})));
  signal?.addEventListener('abort', () => root.unmount(), {once: true});
}
