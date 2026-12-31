// 庭, the page round the picture: the one row above, the stones as buttons, the words about
// the chosen stone and the key below. React draws these; the picture, the composition and
// the sand are the scene's (scene.js).
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {bindFullscreen} from '../../runtime/fullscreen/index.js';
import {attachInfo} from '../../ui/info.js';
import {sourceURL} from '../../data/articles.js';
import {gardenTopics,returnedPages} from './model.js';
import {gardenScene,describe,drawGarden} from './scene.js';

export {drawGarden};

const css=`
:host{display:block}
.garden{box-sizing:border-box;width:100%;max-width:1184px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui)}
.garden *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.garden-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.garden-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.garden-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.garden .garden-full{margin-left:auto;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--vv-subtle);align-self:center;cursor:pointer}
.garden .garden-full:hover{background:var(--vv-field)}
.garden-full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.garden-stage{position:relative;width:100%;margin:0 auto;aspect-ratio:var(--aspect,1316/740);border-radius:6px;overflow:hidden;background:var(--vv-field)}
.garden-stage{background:var(--garden-ground,var(--vv-field))}
/* The picture is shown only when it is whole: it comes up once out of the colour of the sand. */
.garden-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .7s ease}
.garden-stage.laid canvas{opacity:1}
@media (prefers-reduced-motion:reduce){.garden-stage canvas{transition:none}}
.garden-stones{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.garden-stones button{position:absolute;min-width:24px;min-height:24px;padding:0;border:0;border-radius:6px;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-100%)}
.garden-stones button:focus-visible,.garden .garden-full:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.garden-note{margin:10px 0 0;min-height:1.6em;font-size:13px;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.garden-note b{margin-right:8px;color:var(--vv-ink);font-weight:600}
.garden-returned{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:2px}
.garden-returned li{display:flex;gap:14px;align-items:baseline;min-height:28px}
.garden-returned a{color:var(--vv-ink);font:15px/1.6 var(--vv-serif,serif);text-decoration:underline;text-decoration-color:var(--vv-rule,currentColor);text-decoration-thickness:1px;text-underline-offset:4px}
.garden-returned a:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.garden-returned span{white-space:nowrap;font-size:12px;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.garden-key{margin:4px 0 0;font-size:12px;color:var(--vv-subtle)}
.garden-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--vv-paper);overflow:hidden;overscroll-behavior:contain}
.garden-expanded::backdrop{background:var(--vv-paper)}
/* Enlarged, the garden is the whole screen, edge to edge: no paper round it, no rounded corner.
   The eave above carries the one sentence and the boards below carry the words about a stone.
   On a screen taller than the picture the eave and the boards run on; on a wider one the
   picture keeps its boards at the bottom and loses sky under the eave. */
.garden.big{position:relative;max-width:none;height:100dvh;margin:0;padding:0;overflow:hidden;background:var(--garden-ground,var(--vv-paper));--garden-eave:calc(52px + env(safe-area-inset-top))}
.garden.big .garden-head{position:absolute;z-index:2;top:0;left:0;right:0;box-sizing:border-box;display:flex;align-items:center;height:var(--garden-eave);margin:0;padding:env(safe-area-inset-top) max(8px,env(safe-area-inset-right)) 0 max(18px,env(safe-area-inset-left));background:var(--garden-room,#262C25);--vv-head-ink:#e6eadf;color:#e6eadf}
.garden.big .garden-head::after{content:"";position:absolute;left:0;right:0;top:100%;height:22px;background:linear-gradient(var(--garden-room,#262C25),transparent);pointer-events:none}
.garden.big .garden-full{color:#e6eadf}
.garden.big .garden-full:hover{background:rgba(230,234,223,.12)}
.garden.big .garden-stage{position:absolute;left:0;top:min(var(--garden-eave),calc(100dvh - 100vw / var(--ratio,1.778)));width:100%;border-radius:0}
.garden.big .garden-foot{position:absolute;z-index:2;left:0;right:0;bottom:0;box-sizing:border-box;min-height:calc(100dvh - var(--garden-eave) - 100vw / var(--ratio,1.778));max-height:60dvh;overflow:auto;padding:8px max(18px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:repeating-linear-gradient(transparent 0 calc(var(--garden-board,2.3vw) - 1px),var(--garden-seam,transparent) calc(var(--garden-board,2.3vw) - 1px) var(--garden-board,2.3vw)),linear-gradient(var(--garden-floor0,var(--vv-paper)),var(--garden-floor1,var(--vv-paper)))}
.garden.big .garden-note{margin-top:0}
@media(forced-colors:active){.garden-stones button:focus-visible{outline-color:Highlight}}
`;

const SHOWN=3;

// What is said about the chosen stone. Made anew each time the picture is painted, as before.
function Said({say,prompt}){
  if(!say.topic)return prompt;
  const {returned}=say.topic;
  return h(Fragment,null,h('b',null,say.topic.name),describe(say.topic),
    returned.length?h('ul',{className:'garden-returned'},
      returned.slice(0,SHOWN).map((page,k)=>h('li',{key:k},h('a',{href:sourceURL(page.title),target:'_blank',rel:'noopener'},page.title),h('span',null,'書いて'+page.after+'日後'))),
      returned.length>SHOWN?h('li',null,h('span',null,'ほか '+(returned.length-SHOWN))):null):null);
}

function Garden({root,topics,total,keyText,prompt,signal,lifecycle,doc}){
  const [view,setView]=useState({list:null,say:null});
  const starting=useRef(true),r=useRef({}).current,at=name=>node=>{r[name]=node};
  const empty=!topics.length;
  useLayoutEffect(()=>{
    if(empty)return;
    const merge=next=>setView(was=>({...was,...next}));
    const scene=gardenScene(r,topics,{signal,doc,tell:next=>{if(starting.current)merge(next);else flushSync(()=>merge(next))}});
    bindFullscreen({scene:r.wrap,root,expanded:r.expanded,button:r.full,signal,lifecycle,doc,onChange:scene.compose});
    attachInfo({id:'garden',by:r.full,signal});
    scene.compose();
    starting.current=false;
  },[]);
  const {list,say}=view;
  return h(Fragment,null,h('style',null,css),h('section',{className:'garden',ref:at('wrap')},
    h('header',{className:'garden-head'},h('h2',null,'石庭'),h('p',null,total),h('button',{className:'garden-full',type:'button',ref:at('full')})),
    empty?null:h('div',{className:'garden-stage',ref:at('stage')},h('canvas',{'aria-hidden':'true',ref:at('canvas')}),
      h('ul',{className:'garden-stones',ref:at('list')},list&&list.stones.map(s=>h('li',{key:list.n+':'+s.name},
        h('button',{type:'button','data-topic':s.name,title:s.name,style:{left:s.left,top:s.top,width:s.width,height:s.height,zIndex:s.zIndex},
          'aria-pressed':say&&say.list===list.n?String(s.name===say.chosen):undefined},s.label))))),
    h('div',{className:'garden-foot'},
      h('p',{className:'garden-note','aria-live':'polite'},empty?'地図のトピックがありません。':say&&h(Fragment,{key:say.n},h(Said,{say,prompt}))),
      h('p',{className:'garden-key'},keyText))),
    h('dialog',{className:'garden-expanded','aria-label':'庭の全画面表示',ref:at('expanded')}));
}

// landscape: the map snapshot (pages and topic tags). facts: update times by page id.
// created: creation times by page id. Either may be null when its snapshot could not be
// read — the stones are still drawn, on still sand.
export function mountGarden(panel,{landscape,facts,created},{signal,lifecycle,now=Date.now()}={}){
  const doc=panel.ownerDocument;
  const host=doc.createElement('section');host.id='vivia-garden';host.setAttribute('aria-label','石庭');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const topics=gardenTopics(landscape,facts,created,now),known=topics.some(topic=>topic.known>0);
  const total=topics.length+'の石 · '+(known?returnedPages(topics)+'ページに、書いたあとで手が戻っています':'書いた日時か更新日時を読めないため、戻った手は描いていません');
  const keyText=known?'石は地図の話題、大きさはページ数。砂が石の際で深く波立っているのは、書いたあとで、よく手が戻っている話題です。':'石は地図の話題、大きさはページ数。';
  const prompt=known?'石を選ぶと、手が戻ったページを表示します。':'石を選ぶと、話題とページ数を表示します。';
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Garden,{root:shadow,topics,total,keyText,prompt,signal,lifecycle,doc})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
