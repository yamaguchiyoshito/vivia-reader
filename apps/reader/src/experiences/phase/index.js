// 相転 (#phase): what stands around the picture, drawn by React with the shared parts of
// ../../ui/parts.js. The picture, the clock and what the hand did are in ./scene.js; the numbers
// are in ./model.js. The scene reports one value and this file draws it.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { sourceURL } from '../../data/articles.js?v=r04c1';
import { attachFullscreen } from '../../runtime/fullscreen/view.js?v=full1';
import { phaseIndex, phaseDays, dayLabel } from './model.js';
import { phaseScene } from './scene.js';
import { ViewHead, IconButton, Sheet, Legend, PARTS_CSS } from '../../ui/parts.js';

const PHASE_CSS=`
:host{display:block}
.phase{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.phase *{box-sizing:border-box}
.phase-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#0d1712}
.phase.narrow .phase-stage{aspect-ratio:5/8}
.phase-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .6s ease;touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;cursor:pointer}
.phase.ready .phase-stage canvas{opacity:1}
.phase-says{position:absolute;z-index:1;left:16px;top:12px;right:16px;margin:0;font:400 15px/1.7 var(--vv-serif,serif);color:#D6DECD;pointer-events:none;opacity:0;transition:opacity .6s ease}
.phase.ready .phase-says{opacity:1}
.phase.big .phase-says{top:calc(52px + env(safe-area-inset-top))}
.phase.big.narrow .phase-says{top:calc(68px + env(safe-area-inset-top))}
.phase-says b{display:block;font-weight:500;color:#F1EEE5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.phase-marks{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.phase-marks button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.phase-marks button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:-10px}
.phase-card{left:12px;bottom:12px}
.phase.narrow .phase-card{right:12px;width:auto;max-width:none}
/* The days are a band of light: each day is as bright as its largest island is large. */
.phase-days{position:relative;display:block;height:44px;margin-top:6px}
.phase-days i{position:absolute;left:0;right:0;top:19px;height:6px;border-radius:3px;pointer-events:none}
.phase-days input{position:absolute;inset:0;width:100%;height:44px;margin:0;background:none;-webkit-appearance:none;appearance:none;cursor:pointer}
.phase-days input::-webkit-slider-runnable-track{height:44px;background:none}
.phase-days input::-moz-range-track{height:44px;background:none}
.phase-days input::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:22px;margin-top:11px;border:0;border-radius:2px;background:var(--vv-ink,#1d2a24);box-shadow:0 0 0 2px var(--vv-bg,#fff)}
.phase-days input::-moz-range-thumb{width:10px;height:22px;border:0;border-radius:2px;background:var(--vv-ink,#1d2a24);box-shadow:0 0 0 2px var(--vv-bg,#fff)}
.phase-days input:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:-6px}
@media(forced-colors:active){.phase-marks button:focus-visible,.phase-days input:focus-visible{outline-color:Highlight}}
@media(prefers-reduced-motion:reduce){.phase-stage canvas,.phase-says{transition:none}}
`;
const LEGEND=[
  ['薄片','ページです。リンクのあるページだけを置いています。向きと形は景色で、データではありません。'],
  ['島','リンクでつながったページの集まり。5ページより小さい集まりには光を入れていません。'],
  ['光','島のいちばん古いページから出て、リンクを伝い、通じるところまで届いて消えます。'],
  ['輪','どの一枚を抜いても通じたままの集まり。その中だけ、光が消えずにめぐります。'],
  ['押す','その一枚から光を入れます。届いたところまでが、そのページから通じる範囲です。'],
  ['押さえる','押さえているあいだ、光はその一枚を通れません。キーボードではスペースキー。'],
  ['帯','日付です。明るさは、その日のいちばん大きい島の大きさ。']
];

function Phase({railway,shelf,signal,lifecycle,shadow,host}){
  const {index,found}=useMemo(()=>{const index=phaseIndex(railway,shelf);return {index,found:phaseDays(index)}},[railway,shelf]);
  const [view,setView]=useState(null),[legend,setLegend]=useState(false);
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),marks=useRef(null),info=useRef(null),scene=useRef(null),first=useRef(true);
  const empty=!index.links.length;
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,ink:'light',root:shadow,signal,lifecycle,label:'相転',doc});
    if(empty)return;
    // The scene reports from outside React (a frame, a resize, a finger), so it is drawn at once.
    scene.current=phaseScene({wrap:wrap.current,stage:stage.current,canvas:canvas.current},{index,found},{signal,lifecycle,doc,
      onView:next=>{if(first.current)setView(next);else flushSync(()=>setView(next))}});
    first.current=false;
    host.advance=seconds=>scene.current.advance(seconds);
  },[]);
  const days=found.days,most=Math.max(1,...days.map(day=>day.largest));
  const band=useMemo(()=>'linear-gradient(to right,'+days.map((day,i)=>{
    const tone='color-mix(in srgb,var(--vv-ink,#1d2a24) '+Math.round(10+70*day.largest/most)+'%,transparent)';
    return tone+' '+(i/days.length*100).toFixed(2)+'% '+((i+1)/days.length*100).toFixed(2)+'%';
  }).join(',')+')',[days]);
  const chosen=view?.chosen,held=view?.held;
  const total=empty?'リンクのあるページがありません。':!view?.ready?'薄片を置いています':
    view.label+' · いちばん大きい島 '+view.largest+' ページ · いちばん大きい輪 '+view.ring+' ページ';
  const openLegend=open=>{setLegend(open);if(open)scene.current?.choose(-1)};
  const close=()=>{const id=chosen?.id;scene.current.choose(-1);marks.current?.querySelector('button[data-id="'+id+'"]')?.focus({preventScroll:true})};
  // One stop for the keyboard; the arrows go from page to page along the island.
  const tabStop=chosen?.i??view?.marks[0]?.i;
  const keys=event=>{
    const button=event.target.closest?.('button[data-i]');
    if(event.key==='Escape'){if(legend){setLegend(false);info.current.focus()}else if(chosen)close();return}
    if(!button)return;
    const i=Number(button.dataset.i);
    if(event.key===' '){event.preventDefault();if(!event.repeat)scene.current.hold(i);return}
    const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
    if(!step)return;
    event.preventDefault();
    const all=[...marks.current.querySelectorAll('button')],to=all[(all.indexOf(button)+step+all.length)%all.length];
    all.forEach(b=>{b.tabIndex=b===to?0:-1});to.focus({preventScroll:true});
  };
  return h(Fragment,null,
    h('style',null,PARTS_CSS+PHASE_CSS),
    h('section',{className:'phase',ref:wrap,onKeyDown:keys,onKeyUp:event=>{if(event.key===' '&&event.target.closest?.('button[data-i]')){event.preventDefault();scene.current.hold(-1)}}},
      h(ViewHead,{name:'相転',className:'phase-head',ref:head,live:true,
        actions:h(IconButton,{icon:'info',label:'凡例',className:'phase-info',expanded:legend,ref:info,onClick:()=>openLegend(!legend)})},total),
      h('div',{className:'phase-stage',ref:stage},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('p',{className:'phase-says','aria-live':'polite'},held?h(Fragment,null,h('b',null,held.title),
          held.lost?'この一枚を押さえると、'+held.lost+' ページに光が届かない。':'この一枚を押さえても、光はまわり道をして届く。'):view?.ready?view.says:''),
        h('ul',{className:'phase-marks',ref:marks,onBlur:event=>{if(event.target.matches?.('button[data-i]'))scene.current?.hold(-1)}},
          (view?.marks??[]).map(mark=>h('li',{key:mark.id},
            h('button',{type:'button','data-id':mark.id,'data-i':mark.i,tabIndex:mark.i===tabStop?0:-1,'aria-pressed':String(mark.i===chosen?.i),
              style:{left:mark.left+'%',top:mark.top+'%'},onClick:()=>scene.current.choose(mark.i===chosen?.i?-1:mark.i)},mark.title)))),
        chosen&&!legend?h(Sheet,{className:'phase-card',title:chosen.title,
          line:'ここから '+chosen.reached+' ページに通じる · いちばん遠くて '+chosen.most+' 歩'+(chosen.lost?' · 押さえると '+chosen.lost+' ページが切れる':''),
          href:sourceURL(chosen.title),onClose:close}):null,
        h(Legend,{open:legend,items:LEGEND,className:'phase-legend'})),
      empty?null:h('label',{className:'phase-days'},
        h('i',{style:{background:band},'aria-hidden':'true'}),
        h('input',{type:'range',min:0,max:days.length-1,step:1,value:view?.at??days.length-1,disabled:!view?.ready,
          'aria-label':'日付','aria-valuetext':dayLabel(days[view?.at??days.length-1].day),
          onChange:event=>scene.current.setDay(Number(event.target.value))}))));
}

export function mountPhase(panel,{railway,shelf},{signal,lifecycle}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-phase';host.setAttribute('aria-label','相転');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  flushSync(()=>root.render(h(Phase,{railway,shelf,signal,lifecycle,shadow,host})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
