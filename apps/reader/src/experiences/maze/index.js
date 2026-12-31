// 歩成: the maze that is dug by walking (DESIGN.md, 歩成). The picture, the walk and the rooms
// and doors over it are ./scene.js. What stands around them (head line, icons, sheet, the
// sentence for a screen reader, the note) is React.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {mazeIndex} from './model.js';
import {STYLE} from './style.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {mazeScene,NAME,dayOf} from './scene.js';

const icon=d=>h('svg',{viewBox:'0 0 18 18','aria-hidden':'true'},h('path',{d}));
const CARRY='歩いた道すじを ChatGPT に渡す文をコピーする',AGAIN='はじめの部屋を替える、歩き直す';
const note=(asOf,index)=>`歩く前には、迷宮はありません。部屋は一ページ、扉は一語です。扉になるのは、いまの部屋の言葉のうち、直前の三部屋で通ってきた言葉からです。扉を選ぶと、その先の部屋が掘り出されます。選ばなかった扉は閉じて言葉だけが壁に残り、その先は作られません。前の部屋へ戻ると、扉はいま携えている言葉で作り直されます。明るさは、その部屋に何歩前に居たかです。部屋の大きさは文字数で、扉の向きと部屋の並ぶ方角に意味はありません。はじめの部屋は、このタブの試読で最後に開いたページです。無ければ日ごとに一つ決まります。歩き直すアイコンか、部屋を選んだ札から、いつでも別の部屋に替えられます。歩いた迷宮は新しいものから六つまで、この端末にだけ残り、戻って続きを歩けます。写しのアイコンは、歩いた道すじ（部屋の題名、抜粋、扉の言葉、選ばなかった扉）を一つに統合するよう頼む文をクリップボードに写します。reader はどこにも送りません。貼るのは読む人です。言葉の索引は ${asOf} 時点で、${index.total.toLocaleString('ja-JP')} ページのうち言葉を持つ ${index.pages.size.toLocaleString('ja-JP')} ページが部屋になります。`;

function Maze({data,index,signal,lifecycle,shadow}){
  const asOf=dayOf(Math.max(data.unnamed?.asOf??0,data.named?.asOf??0)*1000);
  const [view,setView]=useState({sum:'',said:'',carryOff:false,sheet:null});
  const wrap=useRef(null),head=useRef(null),stage=useRef(null),canvas=useRef(null),layer=useRef(null),sheetEl=useRef(null),again=useRef(null),carry=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. What it tells afterwards
  // comes from outside React (a frame, a press on a room), and is drawn before it goes on.
  useLayoutEffect(()=>{
    // The picture is drawn again when the view is made large or small.
    withInfo('maze',attachFullscreen({scene:wrap.current,head:head.current,stage:stage.current,root:shadow,signal,lifecycle,label:NAME,fill:true,onChange:()=>scene.current?.schedule()}),signal);
    starting.current=true;
    scene.current=mazeScene({wrap:wrap.current,stage:stage.current,canvas:canvas.current,layer:layer.current,sheet:sheetEl.current,again:again.current,carry:carry.current},
      {index,books:data.books,catalog:data.catalog},{signal,lifecycle,doc:wrap.current.ownerDocument,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {sheet}=view;
  return h(Fragment,null,
    h('style',null,STYLE),
    h('section',{className:'maze',ref:wrap},
      h('header',{className:'maze-head',ref:head},h('h2',null,NAME),h('p',{'data-sum':''},view.sum),
        h('button',{className:'maze-icon',type:'button','data-carry':'','aria-label':CARRY,title:CARRY,disabled:view.carryOff,ref:carry,onClick:()=>scene.current.pressCarry()},icon('M6.5 6.5h7v8h-7zM4.5 11.5v-8h7')),
        h('button',{className:'maze-icon',type:'button','data-again':'','aria-label':AGAIN,title:AGAIN,'aria-expanded':String(!!sheet?.again),ref:again,onClick:()=>scene.current.pressAgain()},icon('M4.2 9a4.8 4.8 0 1 0 1.5-3.5M4 3.2v2.6h2.6'))),
      h('div',{className:'maze-stage',ref:stage},
        h('canvas',{'data-ready':'false',role:'img',ref:canvas}),
        h('div',{className:'maze-layer',ref:layer}),
        // A sheet is made anew each time it is shown, as it was before.
        h('div',{className:'maze-sheet',hidden:!sheet,ref:sheetEl},sheet?h(Fragment,{key:sheet.n},
          h('button',{className:'maze-icon maze-close',type:'button','aria-label':'閉じる',title:'閉じる',onClick:()=>scene.current.close()},icon('M5 5l8 8M13 5l-8 8')),
          h('p',{className:'maze-title'},sheet.link?h('a',{href:sheet.link.href,target:sheet.link.target,rel:sheet.link.rel},sheet.link.text):sheet.title),
          h('p',null,sheet.line),
          sheet.items.map((item,i)=>item.kept?h('p',{key:i,className:'maze-kept'},item.kept):h('button',{key:i,className:'maze-act',type:'button',onClick:item.run},item.text)),
          sheet.area?h('textarea',{className:'maze-hand',readOnly:true,'aria-label':'ChatGPT に渡す文'}):null):null)),
      h('p',{className:'maze-said',role:'status'},view.said),
      h('p',{className:'maze-note'},note(asOf,index))));
}

export function mountMaze(panel,data,{signal,lifecycle}){
  const host=panel.ownerDocument.createElement('div'),shadow=host.attachShadow({mode:'open'});
  const index=mazeIndex({unnamed:data.unnamed,named:data.named,books:data.books,book:data.book});
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Maze,{data,index,signal,lifecycle,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
