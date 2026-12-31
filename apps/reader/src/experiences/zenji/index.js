// 全字 (#zenji): every character written, one pixel each, in the order the pages were made
// (DESIGN.md, 全字). The surface, the play and the sound are ./scene.js. The frame around them
// (head line, icons, plate, the band of time, the note) and the sheet of a page are React. The
// scene writes the figures and the marks of the controls itself, at every frame of a play.
import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {surfaceModel,dayLabel} from './model.js';
import {STYLE} from './style.js';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {zenjiScene,NAME} from './scene.js';

const icon=(...paths)=>h('svg',{viewBox:'0 0 18 18','aria-hidden':'true'},paths.map((p,i)=>h('path',{key:i,...p})));
const note=model=>`書いた字を、ページを作った順に一字一画素で並べています。明るい字は題名、白い字はあとの日に足した行です。白い字がページのどこにあるかは記録に無いので、ページの終わりに置いています。再生すると、ページを作るたびに書いている縁がうねり、丸い音が一つ鳴ります。長いページほど低い音です。ページが続くと一打は小さくなり、低い音が続きます。色と音の高さの並びそのものに意味はありません。面を押すと、そこを書いたページを開けます。数えたのは ${dayLabel(model.asOf)} 時点の本文です。`;

function Zenji({model,catalog,signal,lifecycle,shadow}){
  const [view,setView]=useState({sheet:null});
  const wrap=useRef(null),head=useRef(null),scene=useRef(null),starting=useRef(false);
  // The scene is started once, with the elements React made for it. What it tells afterwards
  // comes from outside React (a press on the surface, a new size), and is drawn before it goes on.
  useLayoutEffect(()=>{
    // The surface is laid again when the view is made large or small.
    withInfo('zenji',attachFullscreen({scene:wrap.current,head:head.current,root:shadow,signal,lifecycle,label:NAME,sheet:false,bleed:true,ink:'light',onChange:()=>scene.current?.schedule()}),signal);
    starting.current=true;
    scene.current=zenjiScene(wrap.current,{model,catalog},{signal,lifecycle,doc:wrap.current.ownerDocument,onView:next=>{if(starting.current)setView(next);else flushSync(()=>setView(next))}});
    starting.current=false;
  },[]);
  const {sheet}=view;
  return h(Fragment,null,
    h('style',null,STYLE),
    h('section',{className:'zenji',ref:wrap},
      h('header',{className:'zenji-head',ref:head},h('h2',null,NAME),h('p',{'data-sum':''}),
        h('button',{className:'zenji-icon zenji-pace',type:'button','data-pace':'','aria-pressed':'false'},icon({'data-all':'',d:'M4 5l4 4-4 4M10 5l4 4-4 4'},{'data-day':'',d:'M7 5l4 4-4 4'})),
        h('button',{className:'zenji-icon zenji-sound',type:'button','data-sound':'','aria-pressed':'true'},icon({d:'M3 7.2h2.6L9 4.4v9.2L5.6 10.8H3z'},{'data-on':'',d:'M11.6 6.6a3.4 3.4 0 010 4.8M13.6 4.8a6 6 0 010 8.4'},{'data-off':'',d:'M12 7l3.4 4M15.4 7L12 11'}))),
      h('div',{className:'zenji-stage'},
        h('canvas',{'data-ready':'false',tabIndex:0,role:'img'}),
        // A sheet is made anew each time it is shown, as it was before.
        h('div',{className:'zenji-sheet',role:'status',hidden:!sheet},sheet?h(Fragment,{key:sheet.n},
          h('button',{className:'zenji-icon zenji-close',type:'button','aria-label':'閉じる',title:'閉じる',onClick:()=>scene.current.close()},icon({d:'M5 5l8 8M13 5l-8 8'})),
          h('p',{className:'zenji-title'},h('a',{href:sheet.link.href,target:sheet.link.target,rel:sheet.link.rel},sheet.link.text)),
          h('p',null,sheet.line),
          sheet.later?h('p',null,'あとの日に足した行があります。'):null):null)),
      h('p',{className:'zenji-plate'},h('b',null,NAME),h('span',null,'一字が一画素、一ページが一打。'),h('span',{'data-plate':''})),
      h('div',{className:'zenji-time'},
        h('button',{className:'zenji-icon zenji-play',type:'button','data-play':'','aria-label':'再生',title:'再生','aria-pressed':'false'},icon({'data-go':'',d:'M6 4l8 5-8 5z'},{'data-halt':'',d:'M6 4v10M12 4v10'})),
        h('span',{'data-first':''}),
        h('div',{className:'zenji-band'},h('canvas',{'aria-hidden':'true'}),h('input',{type:'range',min:'0',step:'1','aria-label':'ここまで書いたところ'})),
        h('span',{'data-last':''})),
      h('p',{className:'zenji-note'},note(model))));
}

export function mountZenji(panel,{book,catalog},{signal,lifecycle}){
  const host=panel.ownerDocument.createElement('div'),shadow=host.attachShadow({mode:'open'}),model=surfaceModel(book);
  panel.replaceChildren(host);
  const root=createRoot(shadow);
  // Drawn before this returns, as the screen was before.
  flushSync(()=>root.render(h(Zenji,{model,catalog,signal,lifecycle,shadow})));
  signal?.addEventListener('abort',()=>root.unmount(),{once:true});
}
