import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {attachFullscreen,FULLSCREEN_CSS} from '../../runtime/fullscreen/view.js';
import {withInfo} from '../../ui/info.js';
import {mapScene} from './scene.js';
// The frame of 地図 is React: the stylesheet, the head row (the heading kept for assistive
// technology and the count) and the section for the record of changes. map/scene.js builds the
// islands anew for every view and sets them between the head row and that section.
const panelStyle=`
:host{display:block;margin:auto;width:100%;box-sizing:border-box;color:var(--vv-ink);background:var(--vv-paper);font:15px/1.6 var(--vv-sans);padding:var(--vv-head-inset,8px) var(--vv-padding) 30px}
*{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
:host>header{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
:host>header>h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
:host>header>small{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
small{color:var(--vv-subtle);font-size:13px}
button,select,summary{font:inherit;cursor:pointer;color:inherit}
button:focus-visible,a:focus-visible,select:focus-visible,summary:focus-visible{outline:2px solid var(--vv-accent);outline-offset:2px}
select{border-radius:var(--vds-interface-radius-input,8px);padding:2px 8px;border:1px solid var(--vv-rule);background:var(--vv-paper);min-height:44px}
a{display:block;color:var(--vv-ink);text-decoration:none;overflow-wrap:anywhere}
[hidden]{display:none!important}
/* Fullscreen: the islands take the height of the screen; the record of changes follows below. */
:host(.big) #coastzoom div.view{height:max(330px,calc(100dvh - 150px));max-width:none}
`;
function MapFrame({count}){
  return [
    h('style',{key:'css'},panelStyle+FULLSCREEN_CSS),
    h('header',{key:'head'},h('h2',null,'地図'),h('small',null,count)),
    h('section',{key:'history'}),
  ];
}
export function mountMap(panel,record,signal,lifecycle){
  const host=panel.ownerDocument.createElement('div');host.id='vivia-project-topic-map';panel.replaceChildren(host);
  const root=host.attachShadow({mode:'open'}),frame=createRoot(root);
  flushSync(()=>frame.render(h(MapFrame,{count:record.pages.length+'記事のうち '+record.mappedCount+'記事'})));
  const [css,header,history]=root.children;
  signal.addEventListener('abort',()=>frame.unmount(),{once:true});
  try{
    return mapScene({root,css,header,history},record,signal,lifecycle,
      ()=>withInfo('map',attachFullscreen({scene:host,head:header,root,signal,lifecycle,label:'地図',pad:false,sheet:true,styles:'outer'}),signal));
  }catch(error){
    frame.unmount();
    throw error;
  }
}
