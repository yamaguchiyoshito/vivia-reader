import {createElement as h,useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {bindFullscreen} from '../../runtime/fullscreen/index.js';
import {attachInfo} from '../../ui/info.js';
import {skyScene} from './scene.js';
// The outer parts of 星空 are React: the hint and its tools, the field with its layers and the two
// turning controls, the dock, the notes. They are drawn once for a visit and carry no handlers;
// sky/scene.js keeps the sky, the lines, the passages and everything that is pressed.
const turnIcon=path=>h('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},h('path',{d:path}));
function Sky({panel,active,begin,drawn}){
  useLayoutEffect(()=>{
    drawn([...panel.childNodes]);
    if(active.aborted)return;
    const parts={};
    for(const [name,selector] of Object.entries(PARTS))parts[name]=panel.querySelector(selector);
    // Here, not after the render: coming back to the tab, the frame is drawn late (see mountSky).
    attachInfo({id:'sky',by:parts.full,at:panel.querySelector('.sky-header'),signal:active});
    begin(parts);
  },[]);
  return [
    h('div',{key:'scene',className:'sky-scene'},
      h('div',{className:'sky-header'},
        h('p',{className:'sky-hint'},'星に触れて一節を読み、もう一度触れて線をつなぐ。'),
        h('div',{className:'sky-tools'},
          h('button',{className:'sky-action',type:'button'},'線をほどく'),
          h('button',{className:'sky-action',type:'button'},'今夜の空'),
          h('button',{className:'sky-action sky-fullscreen',type:'button'}))),
      h('div',{className:'sky-field',role:'group','aria-label':'星空','aria-describedby':'sky-lines-described'},
        h('div',{className:'sky-dust','aria-hidden':'true'},
          h('canvas',{className:'sky-firmament'}),h('canvas',{className:'sky-flicker'})),
        h('div',{className:'sky-haze','aria-hidden':'true'}),
        h('svg',{'aria-hidden':'true',className:'sky-meteor'}),
        h('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':'true',className:'sky-lines'}),
        h('button',{type:'button',className:'sky-turn sky-turn-left','aria-label':'左を見る',title:'左を見る'},turnIcon('M14.5 5 8 12l6.5 7')),
        h('div',{className:'sky-stars'}),
        h('div',{className:'sky-hollow',hidden:true,'aria-hidden':'true'}),
        h('button',{type:'button',className:'sky-turn sky-turn-right','aria-label':'右を見る',title:'右を見る'},turnIcon('M9.5 5 16 12l-6.5 7'))),
      // The drawn lines are a picture; the same relations are always available as text.
      h('p',{className:'sky-described',id:'sky-lines-described'}),
      h('p',{className:'sky-read-note',id:'sky-read-described'},'一節を読んだ星'),
      h('div',{className:'sky-dock'},
        h('div',{className:'sky-detail'},
          h('p',{className:'sky-title'}),
          h('div',{className:'sky-detail-actions'},
            h('button',{className:'sky-action',type:'button',hidden:true}),
            h('a',{className:'sky-action sky-read',hidden:true},'試読する'))),
        h('div',{className:'sky-next'},
          h('div',{className:'sky-candidate-note',role:'status'},
            h('p',{className:'sky-candidate-text'}),
            h('ul',{className:'sky-evidence'})),
          h('button',{className:'sky-action',type:'button',hidden:true},'第三の星を選ぶ'),
          h('button',{className:'sky-action',type:'button',hidden:true},'余白に星を置く'),
          h('p',{className:'sky-hollow-text',hidden:true},'まだ名前のない認識'),
          // Past lines open on request; they are not a permanent panel.
          h('details',{className:'sky-drawn',hidden:true},
            h('summary',{className:'sky-action'},'結んだ線を見る'),
            h('ol',{className:'sky-drawn-list'})),
          h('button',{className:'sky-action',type:'button',hidden:true},'分析用プロンプトをコピー'),
          h('p',{className:'sky-copy-status',role:'status'}),
          h('textarea',{className:'sky-prompt',readOnly:true,hidden:true,'aria-label':'分析用プロンプト'})),
        h('div',{className:'sky-reading','aria-live':'polite'},
          h('p',{className:'sky-pair-note',hidden:true}),
          // What 銀河 knows of the two joined stars, in words, and the way over to see it there.
          h('p',{className:'sky-galaxy-note',hidden:true},
            h('span'),
            h('a',{className:'sky-action',href:'#galaxy'},'銀河で見る')),
          h('div',{className:'sky-passages'}))),
      h('p',{className:'sky-caption'})),
    h('dialog',{key:'expanded',className:'sky-expanded','aria-label':'星空の全画面表示'}),
  ];
}
const PARTS={scene:'.sky-scene',expanded:'.sky-expanded',field:'.sky-field',meteorLayer:'.sky-meteor',connections:'.sky-lines',
  starLayer:'.sky-stars',hollow:'.sky-hollow',described:'.sky-described',readNote:'.sky-read-note',detailTitle:'.sky-title',
  connectButton:'.sky-detail-actions>button',read:'.sky-read',candidateText:'.sky-candidate-text',candidateEvidence:'.sky-evidence',
  candidateButton:'.sky-next>button:nth-of-type(1)',hollowButton:'.sky-next>button:nth-of-type(2)',hollowText:'.sky-hollow-text',drawn:'.sky-drawn',drawnList:'.sky-drawn-list',
  copyButton:'.sky-next>button:nth-of-type(3)',copyStatus:'.sky-copy-status',manual:'.sky-prompt',pairNote:'.sky-pair-note',galaxyLine:'.sky-galaxy-note',
  galaxyText:'.sky-galaxy-note span',galaxyLink:'.sky-galaxy-note a',passages:'.sky-passages',caption:'.sky-caption',
  firmament:'.sky-firmament',flicker:'.sky-flicker',turnLeft:'.sky-turn-left',turnRight:'.sky-turn-right',
  unravel:'.sky-tools>button:nth-of-type(1)',tonightButton:'.sky-tools>button:nth-of-type(2)',full:'.sky-fullscreen'};
// Leaving takes the frame away and empties the panel, as before. The lifecycle empties the panel
// itself when a visit is discarded (a reload, a page closed); React must still find its nodes to
// take them away, so they are put back for that moment and whatever else was there is restored.
function takeDown(root,panel,nodes){
  if(nodes.every(node=>node.parentNode===panel)){root.unmount();panel.replaceChildren();return}
  const others=[...panel.childNodes].filter(node=>!nodes.includes(node));
  panel.replaceChildren(...nodes);root.unmount();panel.replaceChildren(...others);
}
export function mountSky(panel,pages,context){
  // One root for each visit: leaving the tab clears the panel, coming back draws the frame again.
  const frame=(active,begin)=>{
    panel.replaceChildren();
    const root=createRoot(panel);
    let nodes=[];
    // The leaving signal can arrive while the shell is rendering, where a root cannot be taken down
    // at once, so it goes in a microtask. Registered here, so that it holds even when the visit ends
    // before the scene has begun.
    active.addEventListener('abort',()=>queueMicrotask(()=>takeDown(root,panel,nodes)),{once:true});
    flushSync(()=>root.render(h(Sky,{panel,active,begin,drawn:made=>{nodes=made}})));
  };
  return skyScene(panel,pages,context,{frame,fullscreen:options=>bindFullscreen({...options,root:panel})});
}
