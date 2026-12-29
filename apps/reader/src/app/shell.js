// The shell, drawn by React: wordmark, packs and their shelf, day and night, the tabs, and the
// empty frame of each screen. It draws what ./index.js decided and reports what the reader did;
// it decides nothing itself. Plain createElement calls, so the file is ordinary JavaScript for
// every tool that reads the public sources.
import { createElement as h, Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { EXPERIENCES, PACKS, TOOL_PACK, packScreens, packCounts, packSwitchCollapsed } from './experiences.js?v=r04e2b-diurnal2-sky13-situated2-rail3-read2-full1-cutup1-strata9-zukan1-garden5-galaxy10-rain1-discovery2-town2-branches1-towers3-section1-cities2-platform2-weight2-wall1-airships2-offing6-sprawl1-corner1-dive2-names2-fog4-ripple4-pack1-traces11-seams1-zenji1-maze3';

const NARROW='(max-width:680px)';
function useNarrow(){
  const [narrow,setNarrow]=useState(()=>window.matchMedia(NARROW).matches);
  useEffect(()=>{
    const query=window.matchMedia(NARROW),change=()=>setNarrow(query.matches);
    query.addEventListener('change',change);change();
    return()=>query.removeEventListener('change',change);
  },[]);
  return narrow;
}

// A cover that failed to load is left out, here and the next time the shelf opens.
const missingCovers=new Set();
function Cover({id}){
  const [,redraw]=useState(0);
  if(missingCovers.has(id))return null;
  return h('img',{width:360,height:207,alt:'',decoding:'async',src:'./assets/packs/'+id+'.webp',onError:()=>{missingCovers.add(id);redraw(n=>n+1)}});
}
function PackRow({entry,route,actions}){
  const has=route.owned.includes(entry.id),counts=packCounts(entry.id),screens=packScreens(entry.id);
  const body=[
    h('span',{key:'name',className:'pack-name'},entry.label,h('small',null,'昼 '+counts.day+' · 夜 '+counts.night)),
    h('span',{key:'question',className:'pack-question'},entry.question),
    h('span',{key:'strip',className:'pack-strip'},(has?entry.covers:screens.map(screen=>screen.id)).map(id=>h(Cover,{key:id,id})))
  ];
  // A pack that is here is entered by its row; one that is not shows every screen and is added.
  if(has)return h('button',{type:'button',className:'pack-row','data-pack-open':entry.id,'aria-current':entry.id===route.pack?'true':undefined,
    onClick:()=>{actions.closeShelf();actions.changePack(entry.id)}},body);
  return h('div',{className:'pack-row'},body,
    h('span',{key:'screens',className:'pack-screens'},screens.map(screen=>screen.label).join('　')),
    h('button',{key:'take',type:'button',className:'pack-take','data-pack-add':entry.id,onClick:()=>actions.addPack(entry.id)},'追加する'));
}

function Bar({view,actions}){
  const {route,shelf}=view;
  const narrow=useNarrow(),collapsed=packSwitchCollapsed(route.owned.length,narrow);
  const packSwitch=useRef(null),packShelf=useRef(null),shelfToggle=useRef(null);
  // The shelf closes when the reader presses anywhere outside it and the switch.
  useEffect(()=>{
    if(!shelf)return;
    const down=event=>{if(!packShelf.current.contains(event.target)&&!packSwitch.current.contains(event.target))actions.closeShelf()};
    document.addEventListener('pointerdown',down);
    return()=>document.removeEventListener('pointerdown',down);
  },[shelf,actions]);
  // Where the keyboard goes after an action that removed or replaced what had it.
  useLayoutEffect(()=>{
    if(view.focus==='shelf')shelfToggle.current.focus();
    else if(view.focus?.startsWith('pack:'))packSwitch.current.querySelector('[data-pack-choice="'+view.focus.slice(5)+'"]')?.focus();
  },[view]);
  const visited=PACKS.find(entry=>entry.id===route.pack);
  return h('div',{className:'bar'},
    h('a',{className:'wordmark',href:'#shidoku','aria-label':'vivia. 試読'},
      h('img',{src:route.appearance==='dark'?'./assets/logo-icon-ivory.svg':'./assets/logo-icon-light.svg',alt:'',width:36,height:36}),h('span',null,'vivia.')),
    h('div',{className:'environment-tools',onKeyDown:event=>{if(event.key==='Escape'&&shelf){event.stopPropagation();actions.closeShelf(true)}}},
      h('div',{ref:packSwitch,className:'pack-switch'+(collapsed?' is-collapsed':''),role:'group','aria-label':'パック'},
        PACKS.map(entry=>h('button',{key:entry.id,type:'button','data-pack-choice':entry.id,
          hidden:!route.owned.includes(entry.id)||(collapsed&&entry.id!==route.pack),
          'aria-pressed':String(entry.id===route.pack&&route.owned.includes(entry.id)),
          'aria-expanded':collapsed?String(shelf):undefined,
          onClick:()=>{if(collapsed)actions.toggleShelf();else actions.changePack(entry.id)}},entry.label)),
        h('button',{ref:shelfToggle,type:'button',className:'pack-add','aria-label':'パックの棚','aria-controls':'pack-shelf','aria-expanded':String(shelf),
          onClick:()=>actions.toggleShelf()},'＋')),
      h('div',{ref:packShelf,id:'pack-shelf',className:'pack-shelf',role:'region','aria-label':'パックの棚',hidden:!shelf},
        shelf?PACKS.map(entry=>h(PackRow,{key:entry.id,entry,route,actions})):null),
      h('div',{className:'environment-switch',role:'group','aria-label':'探索環境'},
        [['day','昼'],['night','夜']].map(([id,label])=>h('button',{key:id,type:'button','data-environment-choice':id,
          'aria-pressed':String(id===route.environment),onClick:()=>actions.changeEnvironment(id)},label)))),
    h('nav',{className:'tabs','aria-label':'知識の探索方法'},
      EXPERIENCES.map(({id,label,environment,pack})=>h('a',{key:id,href:'#'+id,id:'link-'+id,
        'aria-current':id===route.entry.id?'page':undefined,'data-environment':environment,'data-pack':pack,
        hidden:(environment!=='shared'&&environment!==route.environment)||(pack!==TOOL_PACK&&pack!==route.pack),
        'aria-controls':id},label))),
    h('p',{id:'pack-visit',className:'pack-visit',hidden:!route.visiting,'data-pack':route.visiting?route.pack:undefined},
      h('span',null,route.visiting?visited.label+'のパックの画面です · '+visited.question+' · '+packScreens(route.pack).length+'画面':''),
      h('button',{type:'button',onClick:()=>actions.addPack(route.pack)},'追加する')),
    h('a',{className:'original',href:'https://scrapbox.io/vivia/',target:'_blank',rel:'noopener noreferrer'},'vivia. 本体 ',h('span',{'aria-hidden':'true'},'↗')));
}

// One frame per screen, always in the page; only the selected one is shown. React never draws
// inside a frame: what is there belongs to the screen that was mounted into it.
function Frames({route}){
  return EXPERIENCES.map(({id})=>h('section',{key:id,id,'aria-labelledby':'link-'+id,hidden:id!==route.entry.id}));
}

export function Shell({subscribe,current,actions,main}){
  const view=useSyncExternalStore(subscribe,current);
  // After the header and frames show a route, the screen is selected into its frame.
  useLayoutEffect(()=>{actions.settle(view.route)},[view.route,actions]);
  return h(Fragment,null,h(Bar,{view,actions}),createPortal(h(Frames,{route:view.route}),main));
}
