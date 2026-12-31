// 海線 (#seatrain, prototype): a train over a shallow sea that does not come back (DESIGN.md, 海線).
// Outside, the train stays in the picture and the stations come to it; pressing the train goes
// into the car, where what was not joined passes the window. The ride is ./scene.js. The frame
// around it (the head line, the stage with its controls, card, tag and sheet) and the legend are
// React; the scene fills what changes as the train runs.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {STYLE} from './style.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {seatrainScene} from './scene.js';

const NAME='海線';
const svg=(...children)=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},...children);
const ICON={
 info:svg(h('circle',{cx:'12',cy:'12',r:'8.5'}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:'12',cy:'7.8',r:'.6',fill:'currentColor'})),
 play:svg(h('path',{className:'go',d:'M9 6.5v11l9-5.5z'}),h('path',{className:'halt',d:'M9 7v10M15 7v10'})),
 next:svg(h('path',{d:'M7 6.5v11l8-5.5zM17.5 7v10'})),
 copy:svg(h('rect',{x:'8.5',y:'8.5',width:'11',height:'11',rx:'2'}),h('path',{d:'M15.5 5.5v-.5a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5'})),
 car:svg(h('rect',{x:'4',y:'8',width:'16',height:'7.5',rx:'2'}),h('path',{d:'M2.5 18h19M9 8v7.5M15 8v7.5'}))};
const LEGEND=[
 ['駅','ページです。乗った駅から、そのページの最初のリンクを一つずつたどります。通った駅へは戻りません。六つ目で止まります。線路が先に尽きたら、そこが終点です。'],
 ['ホームの影','その駅を指している、ほかのページの数です。ホームの長さも同じ数で、二つ以上に指される駅には待合があります。'],
 ['車窓','電車を押すと、車内からの眺めに替わります。海に建つ家は、次の駅のページと同じ30分のうちに書いて、どこにもつながっていないページです。線路に近い家ほど、書いた時刻が近く、灯っている家には文があります。'],
 ['線路の外','分かれていく線路は、その駅のページから出ていて電車が選ばなかったリンクです。並んで走る暗い線路は、通ってきた駅へ戻るリンクです。水に立つ板は、まだ書かれていない言葉です。'],
 ['車内の影','次の駅で降りる影です。多くて三人で、だれもいない区間もあります。'],
 ['コピー','六つ目の駅に着くと、乗った駅からそこまでのページを、通った順に一つの連なりとして ChatGPT に渡す文にします。右上の印を押すとコピーします。'],
 ['景色','空、島、波、暮れていく色、家と人影の形、帽子は景色で、データではありません。']];

const iconButton=(cls,icon,label,more)=>h('button',{className:'sea-icon '+cls,type:'button','aria-label':label,title:label,...more},icon);

function Seatrain({host,shadow,data,signal,lifecycle,doc}){
 const [open,setOpen]=useState(false);
 const r={scene:useRef(null),head:useRef(null),line:useRef(null),copy:useRef(null),info:useRef(null),stage:useRef(null),canvas:useRef(null),train:useRef(null),toOutside:useRef(null),play:useRef(null),next:useRef(null),
  cn:useRef(null),ct:useRef(null),cs:useRef(null),acts:useRef(null),tag:useRef(null),sheet:useRef(null)},isOpen=useRef(false);
 isOpen.current=open;
 // The scene is started once, with the elements React made for it.
 useLayoutEffect(()=>{
  const at=Object.fromEntries(Object.entries(r).map(([name,ref])=>[name,ref.current]));
  let ride=null;
  attachFullscreen({scene:at.scene,head:at.head,stage:at.stage,fill:true,ink:'light',root:shadow,signal,lifecycle,label:NAME,doc,onChange:()=>ride?.go()});
  ride=seatrainScene({host,...at},data,{signal,lifecycle,doc});
  // Escape puts the legend away first and gives the icon the focus back; otherwise the scene closes what is open.
  at.scene.addEventListener('keydown',event=>{
   if(event.key!=='Escape')return;
   if(isOpen.current){flushSync(()=>setOpen(false));at.info.focus()}else ride.escape();
  },{signal});
 },[]);
 return h(Fragment,null,
  h('style',null,STYLE),
  h('section',{className:'sea',ref:r.scene},
   h('header',{className:'sea-head',ref:r.head},h('h2',null,NAME),h('p',{'aria-live':'polite',ref:r.line}),
    iconButton('sea-copy',ICON.copy,'六つ目の駅に着くと、連なりをコピーできます',{'aria-disabled':'true',ref:r.copy}),
    iconButton('sea-info',ICON.info,'この画面の読み方',{'aria-expanded':String(open),ref:r.info,onClick:()=>setOpen(!open)})),
   h('div',{className:'sea-stage',tabIndex:-1,ref:r.stage},
    h('canvas',{'aria-hidden':'true',ref:r.canvas}),
    // The scene places, fills and shows what follows; React draws it once and leaves it alone.
    h('button',{className:'sea-train',type:'button','aria-label':'車内からの眺めに替える',title:'車内からの眺めに替える',ref:r.train}),
    h('div',{className:'sea-card'},h('p',{className:'n',ref:r.cn}),h('p',{className:'t',ref:r.ct}),h('p',{className:'s',ref:r.cs}),h('div',{className:'sea-acts',ref:r.acts})),
    h('div',{className:'sea-tools'},
     iconButton('sea-view',ICON.car,'外の視点に戻る',{hidden:true,ref:r.toOutside}),iconButton('sea-next',ICON.next,'次の駅へ',{ref:r.next}),iconButton('sea-play',ICON.play,'止める',{ref:r.play})),
    h('div',{className:'sea-tag',role:'group','aria-label':'選んだ家',hidden:true,ref:r.tag}),
    h('div',{className:'sea-sheet',role:'group','aria-label':'通ってきた駅',hidden:true,ref:r.sheet}),
    h('dl',{className:'sea-legend','aria-label':'凡例',hidden:!open},LEGEND.map(([mark,says],i)=>h(Fragment,{key:i},h('dt',null,mark),h('dd',null,says)))))));
}

export function mountSeatrain(panel,data,{signal,lifecycle}={}){
 const doc=panel.ownerDocument,host=doc.createElement('section');host.id='vivia-seatrain';host.setAttribute('aria-label',NAME);
 const shadow=host.attachShadow({mode:'open'});
 panel.replaceChildren(host);
 const root=createRoot(shadow);
 // Drawn before this returns, as the screen was before.
 flushSync(()=>root.render(h(Seatrain,{host,shadow,data,signal,lifecycle,doc})));
 signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
