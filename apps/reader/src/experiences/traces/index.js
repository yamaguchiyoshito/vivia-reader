// 覆字: the parts around the surface, in React: the head and its icons, the sheet for one write, the
// list of words, the settings, the band of days. The surface, playing and what is chosen are
// scene.js, which writes the things that change with every frame straight into their elements.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {writingModel,dayLabel} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {STYLE} from './style.js';
import {NAME,SIZES,SPEEDS,tracesScene} from './scene.js';

const svg=(...paths)=>h('svg',{viewBox:'0 0 18 18','aria-hidden':'true'},...paths);
const PageLink=({page})=>page.out?h('a',{href:page.href,target:'_blank',rel:'noopener noreferrer'},page.text):h('a',{href:page.href},page.text);

// One write: its word, how the word is going, and the page that wrote it.
function Sheet({sheet,scene}){
  const d=sheet.data;
  return h('div',{className:'traces-sheet',role:'status',hidden:!sheet.shown},d&&h(Fragment,{key:sheet.n},
    h('button',{className:'traces-icon traces-close',type:'button','aria-label':'閉じる',title:'閉じる',onClick:()=>scene.current.showWrite(-1)},svg(h('path',{d:'M5 5l8 8M13 5l-8 8'}))),
    h('h3',null,d.word),h('p',null,d.trend),h('p',null,d.weekly),
    h('div',{className:'traces-page'},h('p',{className:'traces-title'},h(PageLink,{page:d.page})),h('p',null,d.where))));
}
// The same writing as a list: every word, and the pages that write the one picked out.
function Words({list,scene}){
  const d=list.data;
  return h('div',{className:'traces-list',hidden:!list.shown},
    h('ul',null,d&&d.rows.map((row,w)=>h('li',{key:list.n+':'+w},
      h('button',{type:'button','aria-pressed':String(d.only===w),onClick:()=>scene.current.only(w)},h('b',null,row.word),h('span',null,row.trend),h('small',null,row.total))))),
    h('div',{className:'traces-pages',hidden:!d||d.only<0},d&&h(Fragment,{key:list.n},
      d.pages.map((page,i)=>h(PageLink,{key:i,page})),d.more?h('p',null,'ほか '+d.more+'ページ'):null)));
}
function Settings({setup,scene,box}){
  const d=setup.data;
  const line=(label,choices,current)=>h('div',{className:'traces-option'},h('strong',null,label),
    h('div',{className:'traces-picker',role:'group','aria-label':label},choices.map(([text],i)=>
      h('button',{key:i,type:'button','aria-pressed':String(i===current),onClick:()=>scene.current.option(label,i)},text))));
  return h('div',{className:'traces-settings',role:'group','aria-label':'覆字の設定',hidden:!setup.shown,ref:box},d&&h(Fragment,{key:setup.n},
    line('文字',SIZES,d.size),line('速さ',SPEEDS,d.speed),
    h('p',null,'文字を変えると、同じ回数で面を覆う回数が変わります。速さは再生の速さです。')));
}

function Traces({model,root,signal,lifecycle,doc}){
  const [view,setView]=useState({sheet:{n:0,shown:false,data:null},list:{n:0,shown:false,data:null},setup:{n:0,shown:false,data:null}});
  const scene=useRef(null),starting=useRef(true),r=useRef({}).current;
  const at=name=>node=>{r[name]=node};
  useLayoutEffect(()=>{
    // Each part is told on its own; what is not told stays as it was.
    const merge=patch=>setView(was=>{const next={...was};for(const key in patch)next[key]={...was[key],...patch[key]};return next});
    const tell=patch=>{if(starting.current)merge(patch);else flushSync(()=>merge(patch))};
    const fullscreen=onChange=>withInfo('traces',attachFullscreen({scene:r.scene,head:r.head,root,signal,lifecycle,label:NAME,sheet:false,bleed:true,onChange}),signal);
    scene.current=tracesScene(r,model,{signal,lifecycle,doc,tell,fullscreen});
    starting.current=false;
  },[]);
  return h(Fragment,null,h('style',null,STYLE),h('section',{className:'traces',ref:at('scene')},
    h('header',{className:'traces-head',ref:at('head')},h('h2',null,NAME),h('p',{'data-sum':'',ref:at('sum')}),
      h('button',{className:'traces-icon traces-tone',type:'button','data-tone':'',ref:at('toneButton')},h('span',{'aria-hidden':'true'},h('i'),h('i'),h('i'))),
      h('button',{className:'traces-icon',type:'button','data-settings':'','aria-label':'覆字の設定',title:'覆字の設定','aria-expanded':String(view.setup.shown),ref:at('gear'),onClick:()=>scene.current.toggleSettings()},
        svg(h('path',{d:'M3 5.5h5M12 5.5h3M3 12.5h2M9 12.5h6'}),h('circle',{cx:'10',cy:'5.5',r:'1.8'}),h('circle',{cx:'7',cy:'12.5',r:'1.8'}))),
      h('button',{className:'traces-icon',type:'button','data-words':'','aria-label':'言葉の一覧',title:'言葉の一覧','aria-expanded':String(view.list.shown),onClick:()=>scene.current.toggleList()},
        svg(h('path',{d:'M3 5h12M3 9h12M3 13h7'})))),
    '\n ',
    h('div',{className:'traces-stage',ref:at('stage')},h('canvas',{'data-ready':'false',tabIndex:0,role:'img',ref:at('canvas')}),
      h(Words,{list:view.list,scene}),h(Sheet,{sheet:view.sheet,scene}),h(Settings,{setup:view.setup,scene,box:at('setup')})),
    '\n ',
    h('div',{className:'traces-time'},
      h('button',{className:'traces-icon traces-play',type:'button','data-play':'','aria-label':'再生',title:'再生','aria-pressed':'false',ref:at('playButton')},
        svg(h('path',{'data-go':'',d:'M6 4l8 5-8 5z'}),h('path',{'data-halt':'',d:'M6 4v10M12 4v10'}))),
      h('button',{className:'traces-icon traces-repeat',type:'button','data-repeat':'','aria-label':'くり返し再生',title:'くり返し再生','aria-pressed':'false',ref:at('repeatButton')},
        svg(h('path',{d:'M4 8V7a2 2 0 0 1 2-2h7.5M11.5 2.8 13.7 5l-2.2 2.2M14 10v1a2 2 0 0 1-2 2H4.5M6.5 15.2 4.3 13l2.2-2.2'}))),
      h('span',{'data-first':'',ref:at('first')}),
      h('div',{className:'traces-band'},h('canvas',{'aria-hidden':'true',ref:at('band')}),h('input',{type:'range',min:'0',step:'1','aria-label':'この日まで書いたところ',ref:at('time')})),
      h('span',{'data-last':'',ref:at('last')})),
    '\n ',
    h('p',{className:'traces-note'},`よく書く${model.words.length}の言葉を、書いた回数ぶん、ページを作った順に並べています。面の下まで書くと上へ戻り、前の字の上に書きます。はっきり見える字ほど、いま書いているところに近い字です。濃淡は三つで、増えている言葉、変わらず書いている言葉、減っている言葉。重ねでは、面を一周するたびに色が替わります。色味そのものに意味はありません。字の位置と傾きに意味はありません。数えたのは ${dayLabel(Math.floor((model.asOf+9*3600)/86400))} 時点の本文です。`)));
}

export function mountTraces(panel,{writes,shelf,catalog},{signal,lifecycle}){
  const doc=panel.ownerDocument,model=writingModel(writes,shelf,catalog??[]);
  const host=doc.createElement('div'),shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Traces,{model,root:shadow,signal,lifecycle,doc})));
  signal.addEventListener('abort',()=>root.unmount(),{once:true});
}
