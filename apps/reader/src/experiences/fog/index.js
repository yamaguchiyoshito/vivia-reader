// 霧中: the stage and the line that says what is happening, in React. The fog, the words and the
// held word are scene.js. The screen is built anew each time it becomes active, as before.
import { createElement as h, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {attachFullscreen} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {fogScene} from './scene.js';

function Fog({panel,pages,active,readPage,routeExcerpt,leave,stage}){
  // What is said stays in place while it is hidden, as it did.
  const [status,setStatus]=useState({shown:false,text:null,retry:false});
  const scene=useRef(null),canvas=useRef(null),fog=useRef(null),starting=useRef(true);
  useLayoutEffect(()=>{
    stage.current=scene.current;
    withInfo('fog',attachFullscreen({scene:scene.current,root:panel,signal:active,label:'霧中',bleed:true,over:true}),active);
    const say=next=>{const set=()=>setStatus(was=>next.shown?next:{...was,shown:false});if(starting.current)set();else flushSync(set)};
    fog.current=fogScene({scene:scene.current,canvas:canvas.current},pages,{active,readPage,routeExcerpt,say,leave});
    starting.current=false;
  },[]);
  return h('div',{className:'fog-scene',ref:scene},
    h('canvas',{className:'fog-canvas','aria-hidden':'true',ref:canvas}),
    h('div',{className:'fog-status',role:'status',hidden:!status.shown},
      status.text===null?null:h('p',{className:''},status.text),
      status.retry?h('button',{className:'fog-retry',type:'button',onClick:()=>fog.current.load()},'再試行'):null));
}

export function mountFog(panel,pages,ctx){
  const {signal,lifecycle,readPage,routeExcerpt}=ctx;
  function activate(active){
    panel.replaceChildren();
    const root=createRoot(panel),stage={current:null};
    // Leaving is told from inside the shell's own drawing, where a root cannot be taken down at once:
    // the stage goes as soon as that drawing is done, and then the panel is emptied as it was before.
    // When the visit is discarded (a reload, a page closed) the lifecycle has emptied the panel
    // already; React must still find its node to take it away, so it is put back for that moment.
    const leave=()=>queueMicrotask(()=>{
      const node=stage.current,others=[...panel.childNodes].filter(other=>other!==node);
      if(node&&node.parentNode!==panel){panel.replaceChildren(node);root.unmount();panel.replaceChildren(...others)}
      else{root.unmount();panel.replaceChildren()}
    });
    // Drawn before this returns, as the screen was before.
    flushSync(()=>root.render(h(Fog,{panel,pages,active,readPage,routeExcerpt,leave,stage})));
  }
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
