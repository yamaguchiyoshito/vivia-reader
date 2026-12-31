// The outer parts a screen repeats, written once (VDS-UIX-006, 007): the head line, an icon
// button, the small sheet for one chosen thing, and the legend. A screen draws its own scene;
// these are what stands around it. Plain createElement calls, like the shell.
import { createElement as h } from 'react';

const ICONS={
  info:()=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('circle',{cx:12,cy:12,r:8.5}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:12,cy:7.8,r:.6,fill:'currentColor'})),
  close:()=>h('svg',{viewBox:'0 0 14 14','aria-hidden':'true'},h('path',{d:'M2 2l10 10M12 2L2 12'})),
  copy:()=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('rect',{x:8.5,y:8.5,width:11,height:11,rx:2}),h('path',{d:'M15.5 5.5v-.5a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5'})),
  pause:()=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{d:'M9 6.5v11M15 6.5v11'})),
  play:()=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{d:'M9 6.5l9 5.5-9 5.5z'}))
};
const classes=(...names)=>names.filter(Boolean).join(' ');

export function IconButton({icon,label,expanded,className,bare=false,...rest}){
  return h('button',{type:'button',className:classes(!bare&&'vv-icon',className),'aria-label':label,
    'aria-expanded':expanded===undefined?undefined:String(expanded),...rest},ICONS[icon]());
}
// The tab names the screen, so the name stays for assistive technology only.
export function ViewHead({name,children,actions,className,live=false,ref}){
  return h('header',{className:classes('vv-head',className),ref},h('h2',null,name),h('p',live?{'aria-live':'polite'}:null,children),actions);
}
// 札: a title, one line of numbers, and where the source is.
export function Sheet({title,line,href,linkText='原文を開く',onClose,className,style,ref}){
  return h('div',{className:classes('vv-sheet',className),role:'status',style,ref},
    h('b',null,title),line?h('span',null,line):null,
    href?h('a',{href,target:'_blank',rel:'noopener'},linkText):null,
    h(IconButton,{icon:'close',label:'閉じる',bare:true,onClick:onClose}));
}
export function Legend({open,items,className}){
  return h('dl',{className:classes('vv-legend',className),'aria-label':'凡例',hidden:!open},
    items.flatMap(([mark,says])=>[h('dt',{key:mark},mark),h('dd',{key:mark+':'},says)]));
}
export { PARTS_CSS } from './style.js';
