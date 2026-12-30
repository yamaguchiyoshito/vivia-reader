// 各刻 (#kakkoku): what stands around the picture, drawn by React with the shared parts of
// ../../ui/parts.js. The picture, the clock and what the hand did are in ./scene.js; the numbers
// are in ./model.js. The scene reports one value and this file draws it.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { sourceURL } from '../../data/articles.js?v=r04c1';
import { attachFullscreen } from '../../runtime/fullscreen/view.js?v=full1';
import { kakkokuModel, headline } from './model.js';
import { kakkokuScene } from './scene.js';
import { ViewHead, IconButton, Sheet, Legend, PARTS_CSS } from '../../ui/parts.js';

const KAKKOKU_CSS=`
:host{display:block}
.kakkoku{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.kakkoku *{box-sizing:border-box}
.kakkoku-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#0e1713}
.kakkoku.narrow .kakkoku-stage{aspect-ratio:5/8}
.kakkoku-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .6s ease;touch-action:pan-y;cursor:pointer}
.kakkoku.ready .kakkoku-stage canvas{opacity:1}
.kakkoku-marks{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.kakkoku-marks button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.kakkoku-marks button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:-10px}
.kakkoku-card{left:12px;bottom:12px}
.kakkoku.narrow .kakkoku-card{right:12px;width:auto;max-width:none}
/* Enlarged, the picture is the whole screen: no frame, no margin. The head lies on it. */
.kakkoku.big{position:relative;background:#0e1713}
.kakkoku.big .kakkoku-stage{border-radius:0}
.kakkoku.big .kakkoku-head{position:absolute;z-index:5;top:0;left:0;right:0;margin:0;padding:max(8px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) 0 max(18px,env(safe-area-inset-left));--vv-head-ink:#e9ecdf;--vv-field:rgba(233,236,223,.12);color:#e9ecdf;opacity:.78;pointer-events:none}
.kakkoku.big .kakkoku-head :is(button,a){pointer-events:auto}
.kakkoku.big .kakkoku-legend{top:calc(56px + env(safe-area-inset-top))}
.kakkoku.big .kakkoku-card{left:max(12px,env(safe-area-inset-left));bottom:max(12px,env(safe-area-inset-bottom))}
@media(forced-colors:active){.kakkoku-marks button:focus-visible{outline-color:Highlight}}
@media(prefers-reduced-motion:reduce){.kakkoku-stage canvas{transition:none}}
`;
const LEGEND=[
  ['欠片','ページです。二回以上動いたページだけが見えます。動くとは、あとの日に書き直した、あとのページからリンクされた、開かれた、のどれかです。'],
  ['速さ','転がる速さと明るくなる間合いは、そのページが動いてきた間隔です。1日を1.6秒に縮めています。'],
  ['明るさ','自分の周期のどこにいるか。動いた直後がいちばん明るく、周期を二回ぶん過ぎると消えます。'],
  ['手前と奥','周期のいちばん長いページが手前で大きくゆっくり、短いページが奥で小さく速く動きます。'],
  ['闇','書いたきり動いていないページと、眠ったページ。闇を押すと、そこにいるページが出ます。'],
  ['景色','いちばん奥の細かな塵はページではありません。欠片の形、回る向き、さまよう道すじも景色です。'],
  ['押す','その欠片がゆっくりになり、周期と、最後に動いた日が出ます。'],
  ['開かれた','だれが開いたかは分かりません。記録は12月13日からです。']
];

function Kakkoku({book,railway,history,signal,lifecycle,shadow,host}){
  const model=useMemo(()=>kakkokuModel({book,railway,history}),[book,railway,history]);
  // One button for every lit page, in the order the pages were made: the order never changes.
  const lit=useMemo(()=>[...model.lit].sort((a,b)=>a.i-b.i),[model]);
  const [view,setView]=useState(null),[legend,setLegend]=useState(false);
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),marks=useRef(null),info=useRef(null),scene=useRef(null),first=useRef(true);
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,bleed:true,root:shadow,signal,lifecycle,label:'各刻',doc});
    // The scene reports from outside React (a press, a resize), so it is drawn at once.
    scene.current=kakkokuScene({wrap:wrap.current,stage:stage.current,canvas:canvas.current,marks:marks.current},model,{signal,lifecycle,doc,
      onView:next=>{if(first.current)setView(next);else flushSync(()=>setView(next))}});
    first.current=false;
    host.advance=seconds=>scene.current.advance(seconds);
  },[]);
  const chosen=view?.chosen;
  const openLegend=open=>{setLegend(open);if(open)scene.current?.choose(-1)};
  const close=()=>{const i=chosen?.i;scene.current.choose(-1);marks.current?.querySelector('button[data-i="'+i+'"]')?.focus({preventScroll:true})};
  const tabStop=chosen?.lit?chosen.i:lit[0]?.i;
  const keys=event=>{
    if(event.key==='Escape'){if(legend){setLegend(false);info.current.focus()}else if(chosen)close();return}
    const button=event.target.closest?.('button[data-i]'),step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
    if(!button||!step)return;
    event.preventDefault();
    const all=[...marks.current.querySelectorAll('button')],to=all[(all.indexOf(button)+step+all.length)%all.length];
    all.forEach(b=>{b.tabIndex=b===to?0:-1});to.focus({preventScroll:true});
  };
  return h(Fragment,null,
    h('style',null,PARTS_CSS+KAKKOKU_CSS),
    h('section',{className:'kakkoku',ref:wrap,onKeyDown:keys},
      h(ViewHead,{name:'各刻',className:'kakkoku-head',ref:head,
        actions:h(Fragment,null,
          view?.still?null:h(IconButton,{icon:view?.running===false?'play':'pause',label:view?.running===false?'動かす':'止める',className:'kakkoku-run',
            'aria-pressed':String(view?.running===false),onClick:()=>scene.current.toggle()}),
          h(IconButton,{icon:'info',label:'凡例',className:'kakkoku-info',expanded:legend,ref:info,onClick:()=>openLegend(!legend)}))},
        lit.length?headline(model):'二回以上動いたページが、まだありません。'),
      h('div',{className:'kakkoku-stage',ref:stage},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        // While a button has the keyboard its fragment goes slowly, so that the ring can be followed.
        h('ul',{className:'kakkoku-marks',ref:marks,onFocus:event=>scene.current?.point(Number(event.target.dataset?.i??-1)),onBlur:()=>scene.current?.point(-1)},
          lit.map(page=>h('li',{key:page.id},
            h('button',{type:'button','data-id':page.id,'data-i':page.i,tabIndex:page.i===tabStop?0:-1,'aria-pressed':String(page.i===chosen?.i),
              onClick:()=>scene.current.choose(page.i===chosen?.i?-1:page.i)},page.title)))),
        chosen&&!legend?h(Sheet,{className:'kakkoku-card',title:chosen.title,line:chosen.line,href:sourceURL(chosen.title),onClose:close}):null,
        h(Legend,{open:legend,items:LEGEND,className:'kakkoku-legend'}))));
}

export function mountKakkoku(panel,{book,railway,history},{signal,lifecycle}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-kakkoku';host.setAttribute('aria-label','各刻');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  flushSync(()=>root.render(h(Kakkoku,{book,railway,history,signal,lifecycle,shadow,host})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
