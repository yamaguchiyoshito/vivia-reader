// The outer parts a screen repeats, written once (VDS-UIX-006, 007): the head line, an icon
// button, the small sheet for one chosen thing, and the legend. A screen draws its own scene;
// these are what stands around it. Plain createElement calls, like the shell.
import { createElement as h } from 'react';

const ICONS={
  info:()=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('circle',{cx:12,cy:12,r:8.5}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:12,cy:7.8,r:.6,fill:'currentColor'})),
  close:()=>h('svg',{viewBox:'0 0 14 14','aria-hidden':'true'},h('path',{d:'M2 2l10 10M12 2L2 12'}))
};
const classes=(...names)=>names.filter(Boolean).join(' ');

export function IconButton({icon,label,expanded,className,bare=false,...rest}){
  return h('button',{type:'button',className:classes(!bare&&'vv-icon',className),'aria-label':label,
    'aria-expanded':expanded===undefined?undefined:String(expanded),...rest},ICONS[icon]());
}
// The tab names the screen, so the name stays for assistive technology only.
export function ViewHead({name,children,actions,className,ref}){
  return h('header',{className:classes('vv-head',className),ref},h('h2',null,name),h('p',null,children),actions);
}
// 札: a title, one line of numbers, and where the source is.
export function Sheet({title,line,href,linkText='原文を開く',onClose,className,ref}){
  return h('div',{className:classes('vv-sheet',className),role:'status',ref},
    h('b',null,title),h('span',null,line),
    href?h('a',{href,target:'_blank',rel:'noopener'},linkText):null,
    h(IconButton,{icon:'close',label:'閉じる',bare:true,onClick:onClose}));
}
export function Legend({open,items,className}){
  return h('dl',{className:classes('vv-legend',className),'aria-label':'凡例',hidden:!open},
    items.flatMap(([mark,says])=>[h('dt',{key:mark},mark),h('dd',{key:mark+':'},says)]));
}
// Night tone. A day tone is the same shapes with other colours (the three --sheet-* variables).
export const PARTS_CSS=`
.vv-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.vv-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.vv-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.vv-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.vv-icon svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.vv-sheet a:focus-visible,.vv-sheet button:focus-visible,.vv-icon:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.vv-sheet,.vv-legend{--sheet-bg:rgba(25,40,34,.94);--sheet-ink:#F1EEE5;--sheet-quiet:#B9C8AE;border-radius:8px;background:var(--sheet-bg);color:var(--sheet-ink)}
.vv-sheet{position:absolute;z-index:2;width:max-content;max-width:min(320px,calc(100% - 24px));padding:12px 44px 12px 14px}
.vv-sheet[hidden],.vv-legend[hidden]{display:none}
.vv-sheet b{display:block;font:500 16px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.vv-sheet span{display:block;margin-top:2px;font-size:12px;line-height:1.5;color:var(--sheet-quiet);font-variant-numeric:tabular-nums}
.vv-sheet a{display:inline-block;margin-top:6px;min-height:24px;font-size:12px;line-height:24px;color:var(--sheet-quiet);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.vv-sheet button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--sheet-quiet);cursor:pointer}
.vv-sheet svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.vv-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(360px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;font-size:12px;line-height:1.6}
.vv-legend dt{font-weight:600;white-space:nowrap}
.vv-legend dd{margin:0;color:var(--sheet-quiet)}
@media(forced-colors:active){.vv-icon:focus-visible{outline-color:Highlight}}
`;
