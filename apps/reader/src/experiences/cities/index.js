// 街: every cluster of pages that link to each other is one city, and the shape of its links
// is the shape of the city (model.js). A city is cut paper: sheets laid over each other, whose
// edges are seen only by the shadows they cast. Nothing is outlined.
// One city is reached at a time and the next is not chosen. Leaving, the sheets are drawn out
// one by one and the plain shows: the base paper, into which the pages of no city are pressed.
// The picture is ./scene.js. What stands around it (head line, icons, the pages that can be
// pressed, sheet, legend) is React and the shared parts of ../../ui/parts.js, as in 灯火.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js';
import {cityModel,journey,cityPrompt} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {citiesScene} from './scene.js';
import {ViewHead,IconButton,Sheet,Legend,PARTS_CSS} from '../../ui/parts.js';

const GO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l6.5 6.5-6.5 6.5"/></svg>';
const TURN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13M8 5.5l8 3.5v13l-8-3.5"/></svg>';

// The copy icon in the head: what it is called, and what the head says after a press.
const COPY={label:'この街のページと、まだ書かれていない言葉を、ChatGPT 用の文にしてコピーする',done:'コピーしました。ChatGPT に貼ってください。',
  failed:'自動でコピーできませんでした。下の文を選んでコピーしてください。'};
// What only this screen has: the stage, the pages, the words of a city, and the way on.
const CITIES_CSS=`
:host{display:block}
.cities{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.cities *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.cities-body{position:relative}
.cities-stage{position:relative;width:100%;aspect-ratio:1440/900;border-radius:6px;overflow:hidden;background:#ECF0E6}
.cities.narrow .cities-stage{aspect-ratio:390/520}
/* Enlarged, the street's own ground is the whole screen: no frame, no margin, no rounded corner.
   The picture keeps the proportion it is drawn in and stands in the middle of that ground. */
.cities.big{background:#ECF0E6}
.cities.big .cities-body{display:grid;align-content:center;min-height:100dvh}
.cities.big.narrow .cities-words:not([data-middle]){margin-inline:max(18px,env(safe-area-inset-left)) max(18px,env(safe-area-inset-right))}
.cities-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.cities-pages{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.cities-pages button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-50%)}
.cities-pages button:focus-visible,.cities-line:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
/* The words of a city: one sentence from one of its pages, in the reading face. */
.cities-words{position:absolute;margin:0;color:#263D30;transition:opacity .5s}
.cities-words[data-ink=cream]{color:#F1EEE5}
.cities-words[data-middle]{transform:translate(-50%,-50%);text-align:center}
.cities-words[hidden]{display:none}
.cities-hub{margin:0 0 .35em;font:500 clamp(15px,2.05vw,30px)/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.cities-line{display:block;font:500 clamp(14px,1.8vw,26px)/1.62 var(--vv-serif,serif);color:inherit;text-decoration:none;overflow-wrap:anywhere}
.cities-words[data-middle] .cities-line{font-size:clamp(12px,1.3vw,19px);opacity:.82}
.cities-words[data-kind=line] .cities-line{font-size:clamp(13px,1.5vw,22px)}
.cities.narrow .cities-words:not([data-middle]){position:static;margin:12px 2px 0;color:var(--vv-ink)}
.cities.narrow .cities-words:not([data-middle]) .cities-line{font-size:17px}
.cities-back,.cities-turn,.cities-copy,.cities-prev,.cities-next{margin-right:0}
.cities-icon[hidden]{display:none}
/* Where the clipboard is refused: the same text, to be copied by hand. */
.cities-hand{top:12px;right:12px;width:min(340px,calc(100% - 24px))}
.cities-hand textarea{display:block;width:100%;height:120px;margin-top:6px;padding:6px;border:1px solid rgba(70,97,76,.4);border-radius:4px;background:#fff;color:#192822;font:12px/1.5 var(--vv-sans,sans-serif);resize:none}
.cities.narrow .cities-hand textarea{height:64px}
.cities-hand button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.cities-hand svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.cities-hand textarea:focus-visible,.cities-hand button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.cities-legend{width:min(380px,calc(100% - 24px))}
.cities-icon:disabled{opacity:.32;cursor:default}
.cities-back svg,.cities-prev svg{transform:scaleX(-1)}
/* Leaving is at the two edges of the stage, at the height of the hand: a mark on a little of the base paper,
   which is nothing on bare paper and a pale round on a dark sheet. */
.cities-prev,.cities-next{position:absolute;z-index:1;top:50%;margin-top:-22px;color:#263D30;background:rgba(236,240,230,.72)}
.cities-prev{left:8px}.cities-next{right:8px}
.cities-prev svg,.cities-next svg{width:24px;height:24px;stroke-width:1.5}
.cities-stage[data-moving] .cities-prev,.cities-stage[data-moving] .cities-next{opacity:.4}
@media(forced-colors:active){.cities-pages button:focus-visible{outline-color:Highlight}}
`;

const Mark=({name,label,svg,...rest})=>h('button',{type:'button',className:'vv-icon cities-icon cities-'+name,'aria-label':label,dangerouslySetInnerHTML:{__html:svg},...rest});

function Cities({railway,shelf,random,signal,lifecycle,host,shadow}){
  // The journey: the cities in the order drawn for this visit, and the plain as a place to stop
  // after every fourth city (when there are pages of no city).
  const {model,stops,legendItems}=useMemo(()=>{
    const model=cityModel(railway,shelf),order=journey(model.cities,random),stops=[];
    order.forEach((index,i)=>{stops.push({city:model.cities[index]});if(model.lone.length&&i%4===3)stops.push({plain:true})});
    if(!stops.length&&model.lone.length)stops.push({plain:true});
    return {model,stops,legendItems:[
      ['街','リンクでつながったページのまとまりです。つながり方の形が、そのまま街の形です。'],
      ['紙','一枚、一軒、一つの塔が、一つのページです。色の濃さは手前と奥で、データではありません。'],
      ['押し跡','紙が貼られていない形は、リンクされているのに、まだ書かれていない言葉です。'],
      ['野','街と街のあいだ。どの街にも入らない'+model.lone.length+'ページが、台紙に押されています。置かれているのは一部です。'],
      ['一文','その街のページの書き出しから、一文だけ。押すと原文を開きます。'],
      ['順番','次に着く街は選べません。開くたびに順番が変わります。来た道は、左の端から戻れます。'],
      ['持ち出す','上のコピーの印を押すと、いまいる街のページと、まだ書かれていない言葉が、ChatGPT に渡す文としてコピーされます。端の見えない街は、いまいる折りのページだけです。どこにも送りません。']
    ]};
  },[railway,shelf]);
  const [view,setView]=useState({empty:true,says:'',anchors:[],words:null,chosen:null,moving:false}),[legend,setLegend]=useState(false);
  const [copied,setCopied]=useState(null);
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),list=useRef(null),card=useRef(null),info=useRef(null),copyIcon=useRef(null),area=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. What it tells afterwards
  // comes from outside React (a frame, a resize), and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,bleed:true,root:shadow,signal,lifecycle,label:'群街',doc});
    starting.current=true;
    scene.current=citiesScene({host,wrap:wrap.current,stage:stage.current,canvas:canvas.current},{model,stops},
      {signal,lifecycle,doc,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {chosen}=view,anchor=chosen===null?null:view.anchors[chosen]??null;
  // The sheet is beside the page it speaks for: under it when there is room, otherwise over it.
  useLayoutEffect(()=>{
    const el=card.current;if(!anchor||!el)return;
    el.style.cssText='left:0;top:0;visibility:hidden';
    const box=stage.current.getBoundingClientRect(),x=anchor.x/view.W*box.width,y=anchor.y/view.H*box.height,cw=el.offsetWidth,ch=el.offsetHeight;
    const left=Math.max(12,Math.min(box.width-cw-12,x-cw/2)),top=y+26+ch<=box.height-12?y+26:Math.max(12,y-26-ch);
    el.style.cssText='left:'+left+'px;top:'+top+'px';
  },[view]);
  // Only one of the legend and the sheet is shown, so that neither covers the other.
  const choose=index=>{if(index!==null){setLegend(false);setCopied(null)}scene.current.choose(index)};
  const openLegend=open=>{setLegend(open);if(open){setCopied(null);if(chosen!==null)scene.current.choose(null)}};
  const close=()=>{const was=chosen;choose(null);list.current.querySelector('button[data-at="'+was+'"]')?.focus({preventScroll:true})};
  const depart=step=>{setCopied(null);scene.current.depart(step)};
  // The city leaves only by the reader's hand: on this press its pages go to the clipboard and
  // nowhere else. Where the clipboard is refused the same text is shown to be copied by hand.
  // What was said belongs to the place it was said in, and goes when the traveller moves.
  const here=view.empty?null:stops[view.stop]?.city??null,city=view.moving?null:here,spot=city?view.stop+':'+(view.fold??0):null;
  const said=spot!==null&&copied?.spot===spot?copied:null;
  async function copyCity(){
    const text=city?cityPrompt(city,page=>sourceURL(page.title),view.fold):'';if(!text)return;
    const at=spot;let done=true;
    try{await wrap.current.ownerDocument.defaultView.navigator.clipboard.writeText(text)}catch{done=false}
    if(signal?.aborted)return;
    if(!done){setLegend(false);if(chosen!==null)scene.current.choose(null)}
    setCopied({spot:at,done,text});
  }
  useLayoutEffect(()=>{if(said&&!said.done&&area.current){area.current.focus();area.current.select()}},[copied]);
  const words=view.words;
  return h(Fragment,null,
    h('style',null,PARTS_CSS+CITIES_CSS),
    h('section',{className:'cities',ref:wrap,onKeyDown:event=>{
      if((event.key==='ArrowRight'||event.key==='ArrowLeft')&&!event.target.closest?.('a,input')){event.preventDefault();depart(event.key==='ArrowRight'?1:-1);return}
      if(event.key!=='Escape')return;
      if(legend){setLegend(false);info.current.focus()}else if(said&&!said.done){setCopied(null);copyIcon.current.focus()}else if(chosen!==null)choose(null);else return;
      event.stopPropagation();   // what was open closes first; nothing outside the view answers the same key
    }},
      h(ViewHead,{name:'群街',className:'cities-head',ref:head,live:true,actions:h(Fragment,null,
        h(Mark,{name:'back',label:'一折り戻る',svg:TURN,hidden:!view.vast,disabled:!!view.backOff,onClick:()=>{setCopied(null);scene.current.turnFold(-1)}}),
        h(Mark,{name:'turn',label:'一折り進む',svg:TURN,hidden:!view.vast,disabled:!!view.turnOff,onClick:()=>{setCopied(null);scene.current.turnFold(1)}}),
        h(IconButton,{icon:'copy',label:COPY.label,title:COPY.label,className:'cities-icon cities-copy',hidden:!here,ref:copyIcon,onClick:copyCity}),
        h(IconButton,{icon:'info',label:'この画面の読み方',className:'cities-icon cities-info',expanded:legend,ref:info,onClick:()=>openLegend(!legend)}))},said?(said.done?COPY.done:COPY.failed):view.says),
      h('div',{className:'cities-body'},
        h('div',{className:'cities-stage',ref:stage,'data-kind':view.kind,'data-stop':view.empty?undefined:String(view.stop),'data-moving':view.moving?'true':undefined},
          h('canvas',{'aria-hidden':'true',ref:canvas}),
          h('ul',{className:'cities-pages',ref:list},view.anchors.map((one,i)=>h('li',{key:view.stop+':'+view.narrow+':'+i},
            h('button',{type:'button','data-at':String(i),title:one.word??one.title,'aria-pressed':String(chosen===i),
              style:{left:(one.x/view.W*100)+'%',top:(one.y/view.H*100)+'%'},onClick:()=>choose(chosen===i?null:i)},
              one.word?one.word+'、まだ書かれていない言葉':one.title)))),
          h(Mark,{name:'prev',label:'前の場所へ戻る',svg:GO,hidden:!view.prev,onClick:()=>depart(-1)}),
          h(Mark,{name:'next',label:'次の街へ発つ',svg:GO,hidden:!view.next,onClick:()=>depart(1)}),
          anchor?(anchor.word
            ?h(Sheet,{ref:card,className:'cities-card',title:anchor.word,line:'まだ書かれていません · '+anchor.pages+'ページが指しています',onClose:close})
            :h(Sheet,{ref:card,className:'cities-card',title:anchor.title,href:sourceURL(anchor.title),onClose:close})):null,
          said&&!said.done?h('div',{className:'vv-sheet-day cities-hand'},
            h('textarea',{readOnly:true,value:said.text,'aria-label':'手動コピー用の文',ref:area}),
            h(IconButton,{icon:'close',label:'閉じる',bare:true,onClick:()=>{setCopied(null);copyIcon.current.focus()}})):null,
          h(Legend,{open:legend,items:legendItems,className:'cities-legend'})),
        h('div',{className:'cities-words',hidden:!words,'data-ink':words?.ink,'data-kind':words?.kind,'data-middle':words?.middle?'':undefined,
          style:{...(words?.place??{}),opacity:view.moving?0:undefined}},
          h('p',{className:'cities-hub','aria-hidden':'true',hidden:!words?.hub},words?.hub??''),
          h('a',{className:'cities-line',target:'_blank',rel:'noopener',hidden:!words?.line,href:words?.line?.href,'aria-label':words?.line?.label},words?.line?.text??'')))));
}

// data: {railway,shelf}. shelf may be null: the cities are still drawn, and say no sentence.
export function mountCities(panel,{railway,shelf},{signal,lifecycle,random=Math.random}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-cities';host.setAttribute('aria-label','群街');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Cities,{railway,shelf,random,signal,lifecycle,host,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
