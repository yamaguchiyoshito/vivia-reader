// 雲居 (prototype, once 沖合): built-up towns on rocks afloat in the air (DESIGN.md, 沖合). The islands
// are those of the map; each lies off at the distance that the time since its own last page
// gives. The picture, the reader's hand and the days are ./scene.js. The frame around them (the
// head line, the stage with its card and band of time) and the legend are React; the scene
// writes the sentence, the card and the band itself, as the picture moves.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {offingIslands,FAR_HOURS} from './model.js?v=offing11';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {offingScene} from './scene.js';

const css=`
:host{display:block}
.offing{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.offing *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.offing-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.offing-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.offing-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.offing-info{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.offing-info svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.offing-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.offing-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#DCE4D4;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none}
.offing-stage.held{cursor:grabbing}
.offing-stage:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.offing.narrow .offing-stage{aspect-ratio:3/4}
.offing-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.offing-legend[hidden],.offing-card[hidden],.offing-time[hidden]{display:none}
.offing-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(400px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(38,61,48,.94);color:#F1EEE5;font:12px/1.6 system-ui,sans-serif;cursor:auto}
.offing-legend dt{font-weight:600;white-space:nowrap}
.offing-legend dd{margin:0;color:#B9C8AE}
/* A room's small card: the title, when it was written, and the way out to the page. */
.offing-card{position:absolute;z-index:2;left:0;top:0;width:max-content;max-width:min(300px,calc(100% - 24px));padding:12px 14px 4px;border-radius:8px;background:rgba(38,61,48,.94);color:#F1EEE5;font:12px/1.6 system-ui,sans-serif;cursor:auto}
.offing-card b{display:block;font:500 15px/1.45 "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;overflow-wrap:anywhere}
.offing-card span{display:block;color:#B9C8AE;font-variant-numeric:tabular-nums}
.offing-card a{display:inline-flex;align-items:center;min-height:44px;color:#F1EEE5;text-underline-offset:3px}
.offing.narrow .offing-card{width:calc(100% - 24px);max-width:none}
.offing-card a:focus-visible{outline:2px solid #F1EEE5;outline-offset:2px;border-radius:2px}
/* Time is a band of light, brighter where more pages were written. The native range lies over it unseen. */
.offing-time{position:absolute;z-index:1;left:12px;right:12px;bottom:10px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 12px;align-items:center;min-height:44px;padding:0 18px 0 0;border-radius:22px;background:rgba(38,61,48,.5);color:#F1EEE5;font:12px/1.5 system-ui,sans-serif;cursor:auto}
.offing-time output{min-width:4.5em;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
/* Playing the days through is the reader's to start: an icon, no words. */
.offing-play{display:grid;place-items:center;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:none;color:#F1EEE5;cursor:pointer}
.offing-play svg{width:22px;height:22px;fill:currentColor;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.offing-play .halt,.offing-play[aria-pressed="true"] .go{display:none}
.offing-play[aria-pressed="true"] .halt{display:inline}
.offing-play:focus-visible{outline:2px solid #F1EEE5;outline-offset:-4px}
.offing-track{position:relative;height:44px}
.offing-track:has(input:focus-visible){outline:2px solid #F1EEE5;outline-offset:2px;border-radius:4px}
.offing-track input{position:absolute;top:0;left:-8px;width:calc(100% + 16px);height:44px;margin:0;opacity:0;cursor:pointer}
.offing-band,.offing-thumb{position:absolute;pointer-events:none}
.offing-band{left:0;right:0;top:21px;height:2px;border-radius:1px;background:var(--band)}
.offing-band+.offing-band{top:18px;height:8px;border-radius:4px;filter:blur(3px);opacity:.7;clip-path:inset(-12px calc(100% - var(--at)) -12px -12px)}
.offing-thumb{left:var(--at);top:9px;width:1.5px;height:26px;translate:-50% 0;background:#F1EEE5}
@media(forced-colors:active){.offing-info:focus-visible,.offing-stage:focus-visible{outline-color:Highlight}.offing-band{background:CanvasText}.offing-thumb{background:Highlight}}
`;

// What the legend says: the islands of the map, or one town when there is no map.
function legendOf(islands,single){
  const mapCount=islands.filter(x=>x.kind==='map').length;
  return single?[
    ['遠さ','最後にページを書いてからの時間です。書くと近づき、書かないと小さく霞んで遠ざかります。'+FAR_HOURS/24+'日でいちばん霞み、その先も日がたつほど遠くなります。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。部屋を押すと、題名と原文への出口が出ます。'],
    ['外階段','リンクでつながる二つのページのあいだに掛かります。'],
    ['時間','下の帯で、過去の日の終わりへ戻れます。日が進むと、その日に書いた部屋が書いた順に建ちます。帯の明るさは、その日に書いたページの数です。左の印を押すと、日を順に送ります。自分からは始まりません。'],
    ['景色','浮いた岩、雲の海、雲に落ちる影、屋根、窓、色は景色で、データではありません。']
  ]:[
    ['島','地図の '+mapCount+' つの島が、空に浮いています。島ごとに、その島で最後にページを書いてからの時間だけ遠くにあります。書くと近づき、書かないと小さく霞んで遠ざかります。'+FAR_HOURS/24+'日でいちばん霞み、その先も日がたつほど遠くなります。ほぼ同じ時刻に書いた島は、前後にずらして置いています（ずれの大きさは景色です）。'],
    ['小島','地図の島に入っていないページを、書いた日ごとに載せた岩です。'],
    ['並び','ページを多く共有する島ほど、隣に近く置いています。小島の左右の位置と、島の浮く高さと、ゆっくりした上下は景色です。'],
    ['浮き石','隣りあう二つの島が同じページを持つとき、そのあいだに浮く小さな岩です。同じページが多いほど増えます（七つまで）。同じページで近づく島は、連なって動きます。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。外階段は、リンクでつながる二つのページのあいだに掛かります。'],
    ['寄る','横に引くと見回せます。島を押すと、その島へ寄ります。寄っても霞は晴れません。霞は時間で、大きさはあなたのいる場所です。寄った島の部屋を押すと、題名と原文への出口が出ます。空を押すと離れます。'],
    ['時間','下の帯で、過去の日の終わりへ戻れます。島はその日の遠さへ動き、その日までに書いた部屋だけが建っています。日が進むと、その日に書いた部屋が書いた順に建ち、建ったばかりの部屋はしばらく明るく見えます。帯の明るさは、その日に書いたページの数です。左の印を押すと、日を順に送ります。もう一度押すと止まります。自分からは始まりません。'],
    ['景色','浮いた岩、雲の海、雲に落ちる影、屋根、窓、色は景色で、データではありません。']
  ];
}

function Offing({host,shadow,data,islands,single,signal,lifecycle,now}){
  const [open,setOpen]=useState(false);
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),info=useRef(null),isOpen=useRef(false);
  isOpen.current=open;
  // The scene is started once, with the elements React made for it.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,root:shadow,signal,lifecycle,label:'雲居',doc});
    offingScene({host,wrap:wrap.current,stage:stage.current},{...data,islands,single},{signal,lifecycle,now,doc});
    // Escape puts the legend away and gives the icon the focus back, unless the stage took the key.
    wrap.current.addEventListener('keydown',event=>{if(event.key==='Escape'&&isOpen.current){flushSync(()=>setOpen(false));info.current.focus()}},{signal});
  },[]);
  return h(Fragment,null,
    h('style',null,css),
    h('section',{className:'offing',ref:wrap},
      h('header',{className:'offing-head',ref:head},h('h2',null,'雲居'),h('p',{'aria-live':'polite'}),
        h('button',{className:'offing-info',type:'button','aria-label':'凡例','aria-expanded':String(open),ref:info,onClick:()=>setOpen(!open)},
          h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('circle',{cx:'12',cy:'12',r:'8.5'}),h('path',{d:'M12 11v5.5'}),h('circle',{cx:'12',cy:'7.8',r:'.6',fill:'currentColor'})))),
      h('div',{className:'offing-stage',ref:stage,tabIndex:0,role:'group','aria-label':single?'空に浮く街。Enter で部屋を選び、上下の矢印で部屋を移ります。':'空に浮く島々。左右の矢印で島へ寄り、Enter で部屋を選び、上下の矢印で部屋を移ります。Escape で離れます。'},
        h('canvas',{'aria-hidden':'true'}),
        // The scene shows and fills these two; React draws them once and leaves them alone.
        h('div',{className:'offing-card',hidden:true,role:'group','aria-label':'選んだ部屋'},h('b'),h('span'),h('a',{target:'_blank',rel:'noopener'},'原文をひらく')),
        h('div',{className:'offing-time',hidden:true},
          h('button',{className:'offing-play',type:'button','aria-pressed':'false','aria-label':'最初の日から再生'},
            h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{className:'go',d:'M9 6.5v11l9-5.5z'}),h('path',{className:'halt',d:'M9 7v10M15 7v10'}))),
          h('div',{className:'offing-track'},h('span',{className:'offing-band'}),h('span',{className:'offing-band'}),h('span',{className:'offing-thumb'}),h('input',{type:'range',min:'0',step:'1','aria-label':'日付'})),
          h('output')),
        h('dl',{className:'offing-legend',hidden:!open,'aria-label':'凡例'},legendOf(islands,single).map(([mark,says],i)=>h(Fragment,{key:i},h('dt',null,mark),h('dd',null,says)))))));
}

// {books,rail,landscape}: the shelf, and the link index and the map when they could be read.
export function mountOffing(panel,{books,rail,landscape},{signal,lifecycle,now=()=>Date.now()}={}){
  const doc=panel.ownerDocument,host=doc.createElement('section');host.id='vivia-offing';host.setAttribute('aria-label','雲居');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const islands=offingIslands(books,landscape),single=islands.length===1&&islands[0].kind==='all';
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Offing,{host,shadow,data:{books,rail,landscape},islands,single,signal,lifecycle,now})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
