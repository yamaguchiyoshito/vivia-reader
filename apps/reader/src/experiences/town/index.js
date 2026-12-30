// 灯火: the town across the water at night (DESIGN.md, 町). The scene is ./scene.js; what stands
// around it (head line, sheet, legend) is React and the shared parts of ../../ui/parts.js.
// The registry still mounts a screen into its frame: a screen that has moved starts its own small
// root inside its shadow root, so screens can move one at a time.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { sourceURL } from '../../data/articles.js?v=r04c1';
import { townLamps, townLayout, litHouses, lampWhen, waterStreaks, LIGHT_HOURS } from './model.js?v=town2';
import { attachFullscreen } from '../../runtime/fullscreen/view.js?v=full1';
import { townScene } from './scene.js';
import { ViewHead, IconButton, Sheet, Legend, PARTS_CSS } from '../../ui/parts.js';

// What only this screen has: the stage and the lights.
const TOWN_CSS=`
:host{display:block}
.town{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.town *{box-sizing:border-box}
.town-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#0d1612}
.town-scroll{position:absolute;inset:0;overflow:hidden}
.town-plate{position:relative;height:100%;aspect-ratio:1440/680}
.town-plate canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.town-plate canvas.town-water{top:var(--water-top,74%);height:auto;bottom:0}
.town.narrow .town-stage{aspect-ratio:3/4}
.town.narrow .town-scroll{overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none}
.town.narrow .town-scroll::-webkit-scrollbar{display:none}
.town-lamps{position:absolute;inset:0;margin:0;padding:0;list-style:none;overflow:clip}
.town-lamps button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-50%)}
.town-lamps button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
@media(forced-colors:active){.town-lamps button:focus-visible{outline-color:Highlight}}
`;
const days=LIGHT_HOURS/24;
const LEGEND=[
  ['家','ページです。家のまとまりは、地図の話題です。'],
  ['灯り','この'+days+'日に閲覧数が増えたページ。日がたつと暗くなり、'+days+'日で消えます。だれが開いたかは分かりません。'],
  ['水面の灯り','灯りの映り込みです。ゆれは景色で、データではありません。'],
  ['景色','山、空、水、木は景色で、データではありません。']
];

function Town({landscape,history,now,signal,lifecycle,host,shadow}){
  const {L,lit,dashes,ordered}=useMemo(()=>{
    const L=townLayout(landscape),lit=litHouses(L,townLamps(history,now));
    // Brightest first for reading order; each button names the page and when it was opened.
    return {L,lit,dashes:waterStreaks(L,lit),ordered:[...lit].sort((a,b)=>b.power-a.power)};
  },[landscape,history,now]);
  const {W,H}=L.frame;
  const [chosen,setChosen]=useState(null),[legend,setLegend]=useState(false),[layout,setLayout]=useState({narrow:null,width:0});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),scroll=useRef(null),plate=useRef(null),canvas=useRef(null),water=useRef(null);
  const lamps=useRef(null),card=useRef(null),info=useRef(null),scene=useRef(null);
  const one=lit.find(l=>l.house.id===chosen);
  // The scene is started once, with the elements React made for it.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,root:shadow,signal,lifecycle,label:'灯火',doc});
    scene.current=townScene({wrap:wrap.current,stage:stage.current,scroll:scroll.current,plate:plate.current,canvas:canvas.current,waterCanvas:water.current,host},
      {L,lit,dashes},{signal,lifecycle,doc,onCompose:setLayout});
  },[]);
  useLayoutEffect(()=>{scene.current.choose(chosen)},[chosen]);
  // The sheet stays off the town. Narrow: on the water. Wide: in the sky over the light when the
  // ridge leaves room there, otherwise on the water under it.
  useLayoutEffect(()=>{
    const el=card.current;if(!one||!el)return;
    if(layout.narrow){el.style.cssText='left:12px;right:12px;bottom:12px;width:auto;max-width:none';return}
    el.style.cssText='left:0;top:0;visibility:hidden';
    const box=stage.current.getBoundingClientRect(),k=box.width/W,cw=el.offsetWidth,ch=el.offsetHeight;
    const left=Math.max(12,Math.min(box.width-cw-12,one.x*k-cw/2));
    let ridge=Infinity;
    for(let i=Math.max(0,Math.floor(left/k/L.frame.step)),end=Math.min(L.near.length-1,Math.ceil((left+cw)/k/L.frame.step));i<=end;i++)ridge=Math.min(ridge,L.near[i]);
    el.style.cssText='left:'+left+'px;'+(12+ch+10<=ridge*k?'top:12px':'bottom:12px');
  },[one,layout]);
  // Only one of the legend and the sheet is shown, so that neither covers the other.
  const choose=id=>{setChosen(id);if(id)setLegend(false)};
  const openLegend=open=>{setLegend(open);if(open)setChosen(null)};
  const close=()=>{const id=chosen;setChosen(null);lamps.current.querySelector('button[data-id="'+id+'"]')?.focus({preventScroll:true})};
  const total=!L.houses.length?'地図のページがありません。':history?lit.length+'の部屋に灯り · この'+days+'日に、だれかが開いたページ':'閲覧の記録を読めないため、灯りは描いていません';
  return h(Fragment,null,
    h('style',null,PARTS_CSS+TOWN_CSS),
    h('section',{className:'town',ref:wrap,onKeyDown:event=>{
      if(event.key!=='Escape')return;
      if(legend){setLegend(false);info.current.focus()}else if(chosen)setChosen(null);
    }},
      h(ViewHead,{name:'灯火',className:'town-head',ref:head,
        actions:h(IconButton,{icon:'info',label:'凡例',className:'town-info',expanded:legend,ref:info,onClick:()=>openLegend(!legend)})},total),
      h('div',{className:'town-stage',ref:stage},
        h('div',{className:'town-scroll',ref:scroll},h('div',{className:'town-plate',ref:plate},
          h('canvas',{'aria-hidden':'true',ref:canvas}),h('canvas',{className:'town-water','aria-hidden':'true',ref:water}),
          h('ul',{className:'town-lamps',ref:lamps},ordered.map(l=>h('li',{key:l.house.id},
            h('button',{type:'button','data-id':l.house.id,title:l.house.title,'aria-pressed':String(l.house.id===chosen),
              style:{left:(l.x/W*100)+'%',top:(l.y/H*100)+'%'},onClick:()=>choose(chosen===l.house.id?null:l.house.id)},
              l.house.title+'、'+lampWhen(l.lamp)+'開かれました')))))),
        one?h(Sheet,{ref:card,className:'town-card',title:one.house.title,line:lampWhen(one.lamp)+'開かれました · この'+days+'日で'+one.lamp.count+'回',href:sourceURL(one.house.title),onClose:close}):null,
        h(Legend,{open:legend,items:LEGEND,className:'town-legend'}))));
}

export function mountTown(panel,{landscape,history},{signal,lifecycle,now=Date.now()}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-town';host.setAttribute('aria-label','灯火');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before: its lights are there when it is shown.
  flushSync(()=>root.render(h(Town,{landscape,history,now,signal,lifecycle,host,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
