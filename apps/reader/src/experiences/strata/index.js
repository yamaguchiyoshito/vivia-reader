// 堆層, the frame: the sentence above, the three distances, the way to read it, the section
// and the list beside it. React draws it once; what lies in it is the scene's (scene.js).
import { createElement as h, Fragment, useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {bindFullscreen} from '../../runtime/fullscreen/index.js';
import {SECTION,groupStrata} from './model.js';
import {strataScene,scales} from './scene.js';

const css=`
:host{display:block}
.strata{box-sizing:border-box;width:100%;max-width:1180px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 20px;background:var(--vv-paper);color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui);overflow-anchor:none;font-variant-numeric:tabular-nums}
.strata *{box-sizing:border-box}
.strata a{color:inherit}
.strata button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--vv-rule);background:none;border-radius:5px}
.strata :is(a,button):focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
/* View head: the tab names the view; the view shows one quiet row. */
.strata-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.strata-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.strata-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.strata .strata-full{width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;color:var(--vv-subtle);align-self:center}
.strata .strata-full:hover{background:var(--vv-field)}
.strata-full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.strata-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--vv-paper);overflow:hidden;overscroll-behavior:contain}
.strata-expanded::backdrop{background:var(--vv-paper)}
.strata.big{display:flex;flex-direction:column;width:100%;max-width:none;height:100dvh;margin:0;overflow:hidden;padding:max(12px,env(safe-area-inset-top)) max(var(--vv-padding,clamp(12px,2vw,26px)),env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(var(--vv-padding,clamp(12px,2vw,26px)),env(safe-area-inset-left))}
.strata.big .strata-grid{flex:1;height:auto;min-height:0}
.strata-meta{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap}
.strata small,.strata-gap,.strata-day,.strata-meta,.strata-note{font-size:12px;color:var(--vv-subtle)}
.strata-note{margin:10px 0 0;line-height:1.7;max-width:76ch}
/* The scale is stepped with two icons, as in 銀河: nearer and further. Which scale it is stands in the heading line. */
.strata-zoom{margin-left:auto;display:flex;align-self:center;gap:0}
.strata .strata-zoom button{position:relative;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:4px;background:none;color:var(--vv-rule)}
.strata .strata-zoom button:hover{color:var(--vv-subtle)}
.strata .strata-zoom button[aria-pressed=true]{color:var(--vv-ink)}
/* Not darkness alone: the place the view stands at also carries a short foot, which survives forced colours. */
.strata .strata-zoom button[aria-pressed=true]::after{content:'';position:absolute;left:50%;bottom:7px;width:14px;margin-left:-7px;border-top:2px solid currentColor}
.strata-zoom svg{width:44px;height:16px;fill:currentColor;display:block}
@media(forced-colors:active){.strata .strata-zoom button{color:GrayText}.strata .strata-zoom button[aria-pressed=true]{color:CanvasText}}
.strata .strata-info{display:none;width:44px;min-width:44px;height:44px;padding:0;place-items:center;border:0;border-radius:50%;color:var(--vv-subtle);background:none}
.strata-info svg{width:19px;height:19px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.strata.big .strata-info{display:grid}
.strata.big .strata-note{display:none}
/* Where the note is closed it opens as one small sheet right under the ⓘ, over the section. */
.strata.big.noted .strata-note{display:block;position:absolute;z-index:8;right:max(12px,env(safe-area-inset-right));top:calc(max(12px,env(safe-area-inset-top)) + 52px);width:min(34ch,calc(100% - 24px));margin:0;padding:12px 14px;border-radius:10px;background:var(--vv-paper);box-shadow:0 0 0 1px var(--vv-rule),0 8px 24px color-mix(in srgb,var(--vv-ink) 14%,transparent);color:var(--vv-ink)}
.strata.big{position:relative}
.strata-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(14px,2.5vw,32px);height:clamp(300px,62svh,880px)}
.strata-grid.wide{grid-template-columns:minmax(0,1.75fr) minmax(0,1fr)}
.strata-port{min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;scrollbar-gutter:stable;scroll-behavior:auto;overflow-anchor:none}
.strata-content{position:relative;display:flow-root;isolation:isolate;margin:0;padding:0;list-style:none}
.strata-detail{display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--vv-rule);padding-left:18px}
.strata-detail .strata-port{flex:1}
.strata-detail header{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 12px;padding-bottom:7px;border-bottom:1px solid var(--vv-rule)}
.strata h3{font:600 17px/1.6 var(--vv-serif,serif);margin:0}
.strata-bed{position:relative;display:flex;flex-direction:column;justify-content:center;padding:9px 13px;min-height:var(--thickness)}
.strata-stripes{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none}
.strata-stripe{flex-basis:0;min-height:0;transform-origin:top;position:relative;z-index:-1;background:color-mix(in srgb,var(--vv-rule) var(--tone,4%),var(--vv-paper))}
.strata .strata-select{position:absolute;inset:0;border:0;background:none;border-radius:0;width:100%}
.strata .strata-select:hover{background:color-mix(in srgb,var(--vv-accent) 7%,transparent)}
.strata-select[aria-pressed=true]{box-shadow:inset 4px 0 var(--vv-accent)}
.strata-meta{justify-content:space-between;gap:0 8px}
.strata-name{display:flex;align-items:baseline;gap:6px;margin-top:3px;font:500 16px/1.45 var(--vv-serif,serif)}
.strata-name a,.strata-row a{position:relative;overflow-wrap:anywhere;min-width:0}
.strata .strata-pin{position:relative;padding:2px 0;border:0;background:none;font:13px/1.55 var(--vv-sans,system-ui);color:var(--vv-accent);flex:none;width:24px}
.strata .strata-pin:hover{background:var(--vv-field)}
.strata .strata-row .strata-pin{width:70px;text-align:left;padding:7px 2px;font-variant-numeric:tabular-nums}
.strata-pin[aria-pressed=true]::before{content:'◆ '}
.strata-pin[aria-pressed=false]::before{content:'◇ '}
/* The dashed thread runs the whole height of the gap, so a long silence is seen before its figure is read. */
.strata-gap{display:flex;align-items:flex-start;padding-left:13px;gap:8px;margin:2px 0;line-height:1.3}
.strata-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.strata-gap::before{content:'';align-self:stretch;border-left:1px dashed var(--vv-subtle)}
.strata-row{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;gap:4px;border-top:1px solid var(--vv-rule);padding:3px 6px}
.strata-row:has([aria-pressed=true]){background:var(--vv-field);box-shadow:inset 3px 0 var(--vv-accent)}
.strata-day{padding:6px}
.strata{--axis:76px}
.strata-stack{position:relative;margin-left:var(--axis)}
.strata-grid.wide .strata-stack{padding-bottom:9px}
.strata-axis-mark{position:absolute;left:calc(0px - var(--axis));width:var(--axis);pointer-events:none;display:flex;justify-content:flex-end;align-items:flex-start;gap:5px;padding-right:2px;color:var(--vv-subtle);z-index:2}
.strata-axis-mark::after{content:'';width:7px;flex:none;border-top:1px solid var(--vv-rule)}
.strata-axis-mark time{font:12px/1.2 var(--vv-sans,system-ui);font-variant-numeric:tabular-nums;text-align:right;transform:translateY(-1px);white-space:nowrap}
.strata-axis-mark small{display:block;font:10px/1.25 var(--vv-sans,system-ui);color:var(--vv-subtle)}
.strata-axis-mark.skip time{visibility:hidden}
.strata .strata-section-bed{padding:0;display:block;min-height:0;height:var(--height)}
.strata-section-bed .strata-select{z-index:1}
.strata-section-bed .strata-meta{position:absolute;right:7px;top:50%;transform:translateY(-50%);pointer-events:none;z-index:4;color:var(--vv-ink);font-size:11px;visibility:hidden}
.strata-section-bed:is(:hover,:focus-within) .strata-meta{visibility:visible}
.strata-section-bed .strata-labels{position:absolute;z-index:5;left:13px;right:28%;top:clamp(14px,var(--pos,50%),calc(100% - 14px));transform:translateY(-50%);pointer-events:none}
.strata-section-bed .strata-name{margin:0;white-space:nowrap;align-items:center}
.strata-section-bed .strata-name a{display:block;pointer-events:auto;overflow:hidden;text-overflow:ellipsis;background:color-mix(in srgb,var(--vv-paper) 86%,transparent);border-radius:2px;padding:0 4px}
.strata-section-bed .strata-name .strata-pin{pointer-events:auto}
.strata-labels{padding-inline-start:clamp(8px,1.5vw,22px)}
.strata-section-bed .strata-select[aria-pressed=true]{box-shadow:none}
.strata-section-bed:has(.strata-select[aria-pressed=true]) .strata-labels:before{content:'';position:absolute;left:-13px;top:50%;transform:translateY(-50%);width:2px;height:14px;background:var(--vv-ink)}
.strata{--lane-gap:24%;--lane-first:4%;--lane-width:22%}
.strata .strata-section-bed a.strata-thought{position:absolute;z-index:3;left:calc(var(--lane-first) + var(--lane) * var(--lane-gap));max-width:var(--lane-width);top:var(--depth,50%);transform:translateY(-50%);display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:400 12px/1.5 var(--vv-serif,serif);color:color-mix(in srgb,var(--vv-ink) var(--near,100%),var(--vv-subtle));text-decoration:none;padding:0;margin:0}
.strata .strata-section-bed a.strata-thought.origin{font-weight:600;font-size:15px;color:var(--vv-ink);top:min(var(--depth,50%),calc(100% - 3px))}
.strata .strata-thought:is(:hover,:focus-visible){text-decoration:underline;text-underline-offset:3px}
.strata-axis-mark.word{align-items:center;transform:translateY(-50%);font:11px/1.2 var(--vv-sans,system-ui);white-space:nowrap}
.strata-axis-mark.edge{font:13px/1.2 var(--vv-serif,serif)}.strata-axis-mark.edge::after{display:none}
.strata-axis-mark.edge.end{top:auto;bottom:0;align-items:flex-end}
.strata-seam{height:var(--seam);background:linear-gradient(color-mix(in srgb,var(--vv-rule) var(--above),var(--vv-paper)),color-mix(in srgb,var(--vv-rule) var(--below),var(--vv-paper)));position:relative}
@media(max-width:700px){
  .strata{--axis:64px;--lane-gap:32%;--lane-first:3%;--lane-width:29%}.strata-axis-mark{gap:2px}.strata-axis-mark time{font-size:11px}.strata-axis-mark.word{font-size:10px}
  .strata .strata-section-bed a.strata-thought[data-lane='3']{display:none}
  .strata-grid,.strata-grid.wide{grid-template-columns:1fr;grid-template-rows:1fr 1fr;gap:12px;height:max(340px,61svh)}
  /* The section takes what is left of the first screen under the heading, so that it is seen whole without scrolling. */
  .strata-grid.wide{grid-template-rows:clamp(280px,calc(100svh - 300px),560px) minmax(260px,44svh);height:auto}
  .strata-detail{padding:0;border:0}
  .strata .strata-info{display:grid}.strata-note{display:none}.strata-count{display:none}.strata-head{column-gap:4px}
  .strata{position:relative}
  .strata.noted .strata-note{display:block;position:absolute;z-index:8;right:var(--vv-padding,12px);top:calc(var(--vv-head-inset,8px) + 48px);width:min(34ch,calc(100% - 24px));margin:0;padding:12px 14px;border-radius:10px;background:var(--vv-paper);box-shadow:0 0 0 1px var(--vv-rule),0 8px 24px color-mix(in srgb,var(--vv-ink) 14%,transparent);color:var(--vv-ink)}
  .strata.big .strata-grid,.strata.big .strata-grid.wide{grid-template-rows:minmax(0,1.5fr) minmax(0,1fr);height:auto}
}
@media(pointer:coarse){
  .strata .strata-pin{min-height:44px}.strata .strata-name .strata-pin{width:44px}
}
@media(forced-colors:active){
  .strata .strata-section-bed a.strata-thought{color:LinkText}
  .strata-bed{border-top:1px solid CanvasText}.strata-axis-mark::after{border-color:CanvasText}
  .strata [aria-pressed=true]{outline:2px solid Highlight;outline-offset:-2px}
}
`;


// Three pictures of the section itself say how near the view stands, and pressing one goes there:
// one unbroken face, the sittings apart, each sitting opened. The filled one is where the view is.
// One core drawn from the section, lying on its side. Along it the record goes from one unbroken face,
// to sittings apart, to the thin layers inside a sitting. Each part is the button for that distance.
const bar=(x,y,width,height,opacity=1)=>h('rect',{key:x,x,y,width,height,opacity});
const art=new Map([
  [SECTION,[bar(0,3,40,10,.5),h('rect',{key:'b',x:0,y:3,width:13,height:10,opacity:.35}),bar(22,3,8,10,.5)]],
  [90,[bar(1,3,10,10),bar(15,3,13,10,.7),bar(32,3,7,10)]],
  [15,[2,7,11,17,21,26,31,35].map((x,k)=>bar(x,3,k%3===1?3:2,10,k%2?.7:1))],
]);
const says=new Map([[SECTION,'離れて全体を見る（断面）'],[90,'回ごとに分けて見る（90分あくと次の層）'],[15,'回の中まで見る（15分あくと次の層）']]);

function Strata({root,records,grouped,signal,lifecycle,reviewed,doc}){
  const r=useRef({}).current,at=name=>node=>{if(node)r[name]=node};
  const empty=!grouped.pages.length;
  useLayoutEffect(()=>{
    // Full screen moves the mounted view (native Fullscreen API first, viewport dialog otherwise).
    strataScene(r,records,grouped,{root,signal,lifecycle,reviewed,doc,
      fullscreen:onChange=>bindFullscreen({scene:r.wrap,root,expanded:r.expanded,button:r.full,signal,lifecycle,doc,onChange})});
  },[]);
  return h(Fragment,null,h('style',null,css),h('section',{className:'strata',ref:at('wrap')},
    h('header',{className:'strata-head'},h('h2',null,'堆層'),h('p',{'aria-live':'polite',ref:at('total')}),
      h('div',{className:'strata-zoom',role:'group','aria-label':'堆層の表示スケール',ref:at('zooms')},
        empty?null:scales.map(([m])=>h('button',{key:m,className:'',type:'button',title:says.get(m),'aria-label':says.get(m)},
          h('svg',{viewBox:'0 0 40 16','aria-hidden':'true',preserveAspectRatio:'none'},art.get(m))))),
      empty?null:h('button',{className:'strata-info',type:'button','aria-expanded':'false','aria-label':'この画面の読み方',title:'この画面の読み方',ref:at('info')},
        h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('circle',{cx:'12',cy:'12',r:'8.5'}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:'12',cy:'7.8',r:'.6',fill:'currentColor'}))),
      h('button',{className:'strata-full',type:'button',ref:at('full')})),
    empty?h('p',null,'作成日時のあるページがありません。'):h(Fragment,null,
      h('div',{className:'strata-grid',ref:at('grid')},
        h('div',{className:'strata-port',ref:at('left')},h('div',{className:'strata-content',ref:at('beds')})),
        h('section',{className:'strata-detail',id:'vivia-strata-selection',ref:at('detail')},
          h('header',null,h('h3',{'aria-live':'polite',ref:at('heading')}),h('small',null,'◇ 時刻で記事を選択')),
          h('div',{className:'strata-port',ref:at('right')},h('ol',{className:'strata-content',ref:at('rows')})))),
      // What the marks say, in words (VDS-ROL-003): shown with the section, where the marks are.
      h('p',{className:'strata-note',ref:at('note')}))),
    h('dialog',{className:'strata-expanded','aria-label':'堆層の全画面表示',ref:at('expanded')}));
}

// records: [{id,title,created,links,facts}] (see strataRecords). reviewed: ids with a published trial-reading body.
export function mountStrata(panel,records,{signal,lifecycle,reviewed=new Set()}={}){
  const doc=panel.ownerDocument;
  const host=doc.createElement('section');host.id='vivia-strata';host.setAttribute('aria-label','堆層');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Strata,{root:shadow,records,grouped:groupStrata(records),signal,lifecycle,reviewed,doc})));
  signal?.addEventListener('abort',()=>{
    // The enlarged view may still be inside its dialog: put it back where React drew it first.
    const wrap=shadow.querySelector('.strata');if(wrap&&wrap.parentNode!==shadow)shadow.insertBefore(wrap,shadow.querySelector('.strata-expanded'));
    root.unmount();
  },{once:true});
}
