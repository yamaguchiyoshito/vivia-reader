// 船 (prototype): a sky that carries ships like a sea (DESIGN.md, 船). A ship is a page that was
// mended on a later day than it was written. The picture is ./scene.js. What stands around it
// (head line, icon, the ships as buttons, sheet, legend) is React and the shared parts of
// ../../ui/parts.js. The sheet is this screen's own.
import { createElement as h, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {sourceURL} from '../../data/articles.js';
import {headline,pagePrompt} from './model.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {airshipsScene,mendedSaying} from './scene.js';
import {ViewHead,IconButton,Legend,PARTS_CSS} from '../../ui/parts.js';

export {mendedSaying};
const builtOn=seconds=>{const d=new Date((seconds+9*3600)*1000);return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日に組んだ船'};

// The copy icon on a ship's sheet: what it is called, and what the sheet says after a press.
const COPY={label:'このページの全部の行を、あとの日の手の印を付けて、ChatGPT 用の文にしてコピーする',done:'コピーしました。ChatGPT に貼ってください。',
  failed:'自動でコピーできませんでした。下の文を選んでコピーしてください。'};
// What only this screen has: the stage, the ships as buttons, and its own light sheet.
const SHIPS_CSS=`
:host{display:block}
.ships{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.ships *{box-sizing:border-box}
.ships-stage:focus{outline:none}
.ships-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#d5ded2;touch-action:pan-y;cursor:default}
.ships.narrow .ships-stage{aspect-ratio:390/720}
.ships-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Every ship is a button for a keyboard and a screen reader. The stage itself takes the pointer. */
.ships-list{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.ships-list button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.ships-list button:focus-visible,.ships-card a:focus-visible,.ships-card button:focus-visible,.ships-card textarea:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.ships-card{left:24px;bottom:24px}
.ships.narrow .ships-card{left:12px;right:12px;bottom:12px;width:auto;max-height:60%}
.ships.narrow .ships-card q+q{display:none}
.ships-card[hidden],.ships-legend[hidden]{display:none}
.ships-card q{display:block;margin:6px 0 0;padding-left:9px;box-shadow:inset 3px 0 #B9C8AE;font:400 13px/1.7 var(--vv-serif,serif);color:#263D30;quotes:none;overflow-wrap:anywhere}
.ships-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.ships-card{min-height:88px}
.ships-card .ships-copy{display:grid;place-items:center;top:44px}
.ships-card .ships-copy svg{width:18px;height:18px;stroke-linejoin:round}
.ships-card textarea{display:block;width:100%;height:120px;margin-top:6px;padding:6px;border:1px solid rgba(70,97,76,.4);border-radius:4px;background:#fff;color:#192822;font:12px/1.5 var(--vv-sans,sans-serif);resize:none}
.ships.narrow .ships-card textarea{height:64px}
.ships-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.ships-legend{width:min(400px,calc(100% - 24px))}
@media(forced-colors:active){.ships-list button:focus-visible{outline-color:Highlight}}
`;

function Airships({model,signal,lifecycle,host,shadow}){
  const {ships}=model;
  const legendItems=useMemo(()=>{
    const asOf=model.asOf?new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(model.asOf*1000)):null;
    return [
      ['船','書いた日より、あとの日に手を入れたページです。手前の一隻は、張り替えた板が5枚以上ある船のうち、いちばん最近に直した船。航路は直した順に並びます。'],
      ['板','船体の板の一枚が、ページの一行です。板の長さは行の長さ。'],
      ['白い板','あとの日に書いたか、直した行です。新しいほど白く、古びると船体の色に近づきます。いつ書き足したかと、いつ直したかは区別できません。'],
      ['船の形','長さは文字の量、翼は一行の長さ、気嚢の房は見出し、発動機と丸窓は画像、支柱は字下げの深さ、張り線は指されている数、積荷は引用した行です。'],
      ['船の大作り','ページが主に何でできているかで、船の骨格が変わります。見出しが9以上なら、大きな気嚢に小さな船を吊った気嚢船。字下げの行が半分以上で二段より深ければ、段の数だけ家を積んだ船。画像も見出しもない長いページは、三本の帆柱の帆船。三行までのページは、帆一枚の小舟。引用が半分以上なら艀。そのほかは、翼のある飛行艇です。'],
      ['船の型','船首、艇尾、胴、船底、舵と尾、帆の型、船尾楼は、作った日ごとに違います。短い行が続くページは、短い翼を二枚か三枚重ねます。見出しが9以上あると気嚢は二本。字下げがなければ布の日よけ、深くなるほど船室、家、船橋と上へ重なります。'],
      ['小舟と艀','吊った小舟は、このページが指しているページの数（4まで）。艇尾の張り出し台は、末尾に書き足したページ。引用が行の半分以上のページは、幅が広く底の平らな艀です。'],
      ['帆の文字','選んだ船の帆には、あとの日に書いた行が染めてあります。帆一枚に一行、三つまで。'],
      ['帆と継いだ胴','画像のないページには発動機がなく、帆で進みます。二日にわたって直したページは、小さな胴を一つ横に継いでいます。三日なら両側に。'],
      ['持ち出す','船を選ぶと、札にコピーのアイコンが出ます。そのページの全部の行を、書いた日のまま、あとの日に直した、あとの日に足した、の印を付けて、ChatGPT に貼る文にして写します。直す前の文は残っていないので、入りません。押したときに手元へ写すだけで、どこにも送りません。'],
      ['灯りと人','今日か昨日に直した船には、灯りと人と洗濯物があります。'],
      ['町','書いた日のままのページです。'+model.town+'軒。きのう今日はじめて直したページは、開いたときに港から上がってきます。'],
      ['景色','空、雲、船の色、揺れ、町の並びと丘は景色で、データではありません。空が船を浮かべること以外は、ふつうの物理のままです。'],
      ...(asOf?[['時点',asOf+' に読んだ行です。同期では更新されません。']]:[])
    ];
  },[model]);
  const [view,setView]=useState({says:headline(model),chosen:null,legend:false,narrow:null,sheet:null});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),list=useRef(null),info=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. It lays each ship's button on
  // its ship as it paints; what it tells afterwards comes from outside React (a frame, a resize, a
  // tap on the stage), and is drawn before it goes on.
  useLayoutEffect(()=>{
    const doc=wrap.current.ownerDocument;
    attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,fill:true,root:shadow,signal,lifecycle,label:'空船',doc});
    starting.current=true;
    scene.current=airshipsScene({host,wrap:wrap.current,stage:stage.current,canvas:canvas.current,list:list.current},model,
      {signal,lifecycle,doc,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const ship=view.sheet===null?null:ships[view.sheet];
  // The chosen page leaves only by the reader's hand: on this press its lines go to the clipboard
  // and nowhere else. Where the clipboard is refused the same text is shown to be copied by hand.
  // What was said belongs to the ship it was said about, and goes when another ship is chosen.
  const [copied,setCopied]=useState(null),area=useRef(null);
  const said=ship&&copied?.id===ship.id?copied:null;
  async function copyPage(){
    const one=ship,text=pagePrompt(one,sourceURL(one.title));if(!text)return;
    let done=true;
    try{await wrap.current.ownerDocument.defaultView.navigator.clipboard.writeText(text)}catch{done=false}
    if(signal?.aborted)return;
    setCopied({id:one.id,done,text});
  }
  useLayoutEffect(()=>{if(said&&!said.done&&area.current){area.current.focus();area.current.select()}},[copied]);
  return h(Fragment,null,
    h('style',null,PARTS_CSS+SHIPS_CSS),
    h('section',{className:'ships',ref:wrap,onKeyDown:event=>{if(scene.current.key(event.key)==='legend')info.current.focus()}},
      h(ViewHead,{name:'空船',className:'ships-head',ref:head,
        actions:h(IconButton,{icon:'info',label:'この画面の読み方',className:'ships-info',expanded:view.legend,ref:info,onClick:()=>scene.current.showLegend(!view.legend)})},view.says),
      h('div',{className:'ships-stage',tabIndex:-1,ref:stage},
        h('canvas',{'aria-hidden':'true',ref:canvas}),
        h('ul',{className:'ships-list',ref:list},ships.map((one,i)=>h('li',{key:i},
          h('button',{type:'button','data-index':String(i),'aria-pressed':'false'},one.title+'、'+mendedSaying(one))))),
        ship?h('div',{className:'vv-sheet-day ships-card',role:'status'},
          h('time',null,builtOn(ship.created)),h('b',null,ship.title),h('p',null,mendedSaying(ship)),
          ship.lines.map((line,i)=>h('q',{key:i},line)),
          h('small',null,[['見出し',ship.heads],['画像',ship.pictures],['引用した行',ship.quotes],['指されている数',ship.pointed]].map(([k,n])=>k+' '+n).join(' · ')),
          h('a',{href:sourceURL(ship.title),target:'_blank',rel:'noopener'},'原文を開く'),
          said?h('p',{className:'ships-copied'},said.done?COPY.done:COPY.failed):null,
          said&&!said.done?h('textarea',{readOnly:true,value:said.text,'aria-label':'手動コピー用の文',ref:area}):null,
          h(IconButton,{icon:'close',label:'閉じる',bare:true,onClick:()=>scene.current.close()}),
          ship.page?h(IconButton,{icon:'copy',label:COPY.label,title:COPY.label,bare:true,className:'ships-copy',onClick:copyPage}):null):null,
        h(Legend,{open:view.legend,items:legendItems,className:'ships-legend'}))));
}

// model: fleetModel(stored planks, shelf, links, now). With no ship the town and the sky are drawn alone.
export function mountAirships(panel,model,{signal,lifecycle}={}){
  const host=panel.ownerDocument.createElement('section');host.id='vivia-ships';host.setAttribute('aria-label','空船');
  const shadow=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Airships,{model,signal,lifecycle,host,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
