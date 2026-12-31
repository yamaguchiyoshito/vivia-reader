import { readPage, routeExcerpt, articlePreviewBody, sourceURL } from '../data/articles.js';

import { readerData } from '../data/resources.js';
import { createSeamHistory, seamStore } from '../data/seams.js';
import { savedPassage, passageChange } from '../data/passages.js';
import { EXPERIENCES, LOOK_COLORS, resolveRoute, createModelMemo, mountExperience, retryFor, ExperienceModuleError, normalizeEnvironment, appearanceFor, environmentFor, switchDestination, PACKS, TOOL_PACK, DEFAULT_PACK, normalizePack, ownedPacks, packFor, packScreens, packCounts, packDestination, packSwitchCollapsed } from './experiences.js';

import { createExperienceLifecycle } from './lifecycle.js';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Shell } from './shell.js';

// The shell (wordmark, packs, day and night, tabs, the frame of each screen) is drawn by React
// from one value, `view`. This module decides that value; ./shell.js draws it. What a screen
// draws inside its frame is not React's: it is mounted, rested and disposed by ./lifecycle.js.
const context={snapshot:readerData.snapshot,memo:createModelMemo(),readPage,routeExcerpt,articlePreviewBody,sourceURL,savedPassage,seamHistory:createSeamHistory(seamStore({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}))};

const root=document.documentElement;
const preferenceKey='vivia-reader:environment';
function readPreference(){
  try{return JSON.parse(localStorage.getItem(preferenceKey))??{}}catch{return {}}
}
const stored=readPreference();
let environment=normalizeEnvironment(stored.environment);
// The packs added on this device, and the pack the reader was last in. Kept apart from the
// environment preference, whose stored shape is unchanged.
const packKey='vivia-reader:packs';
function readPacks(){
  try{const value=JSON.parse(localStorage.getItem(packKey))??{};return {added:ownedPacks(value.added).filter(id=>!PACKS.find(p=>p.id===id).included),pack:value.pack}}
  catch{return {added:[],pack:null}}
}
const packState=readPacks();
const owned=()=>ownedPacks(packState.added);
let pack=owned().includes(packState.pack)?packState.pack:DEFAULT_PACK;
let homePack=pack;
function storePacks(){
  try{localStorage.setItem(packKey,JSON.stringify({added:packState.added,pack:homePack}))}catch{}
}
const last=Object.fromEntries(PACKS.map(entry=>[entry.id,{day:null,night:null}]));
// Two stars joined in 星空, carried to 銀河 when the observer asks to see them there. Kept in memory only.
context.galaxyFocus={pair:null};
function storePreference(){
  try{localStorage.setItem(preferenceKey,JSON.stringify({environment}))}catch{}
}

// What the shell shows. `route` is replaced by every show(), also when nothing in it differs:
// a retry after a failed mount selects the same screen again. Opening or closing the shelf
// keeps the route, so it never reaches a screen.
let view=null,shelf=false;
// What the screens of the packs not yet added can draw from these records: {id:{state,text}} for
// the ones that cannot, or only thinly. Asked once, the first time the shelf opens; a screen whose
// records cannot be read says nothing here and reports it when it is opened.
let fits=null,fitsAsked=false;
function askFits(){
  if(fitsAsked)return;
  fitsAsked=true;
  const asked=EXPERIENCES.filter(entry=>entry.amount&&!owned().includes(entry.pack));
  Promise.all(asked.map(entry=>entry.amount(context).catch(()=>null))).then(answers=>{
    const found=Object.fromEntries(asked.map((entry,n)=>[entry.id,answers[n]]).filter(([,answer])=>answer));
    if(!Object.keys(found).length)return;
    fits=Object.freeze(found);publish(view.route);
  });
}
const listeners=new Set();
const subscribe=listener=>{listeners.add(listener);return()=>listeners.delete(listener)};
function publish(route=view.route,focus=null){
  view={route,shelf,focus,fits};
  for(const listener of listeners)listener();
}
function show(focus=null) {
  const {entry,resumeId,alias}=resolveRoute(location.hash);
  const tab=entry.id;
  environment=environmentFor(entry,history.state?.viviaEnvironment??environment);
  // A screen of a pack that was not added can still be opened by its link: the reader is then
  // visiting, and a tool brings them back to the pack they were in.
  pack=packFor(entry,owned().includes(pack)?pack:homePack);
  const visiting=!owned().includes(pack);
  if(!visiting&&pack!==homePack){homePack=pack;storePacks()}
  if(entry.pack!==TOOL_PACK)last[pack][environment]=tab;
  if(alias||history.state?.viviaEnvironment!==environment){
    history.replaceState({...history.state,viviaEnvironment:environment},'',alias?'#'+alias:location.href);
  }
  storePreference();
  // Appearance always follows the environment: day is light, night is dark. An appearance
  // stored by an earlier version is ignored and dropped at the next save.
  // A pack's look is worn on its own screens only: a tool opened from the pack keeps the Reader's colours.
  const look=entry.pack===pack?PACKS.find(item=>item.id===pack).look:null;
  publish({entry,resumeId,environment,appearance:appearanceFor(environment,'auto'),look,pack,visiting,owned:owned(),focusBefore:document.activeElement},focus);
}
// Runs after the shell has drawn a route: the same steps, in the same order, as before.
function settle(route){
  const {entry,resumeId,appearance}=route,previous=root.dataset.appearance;
  root.dataset.environment=route.environment;
  root.dataset.appearance=appearance;
  // The colours around the picture: the pack's own where it names them, else the Reader's.
  const look=route.look;
  for(const name of LOOK_COLORS){
    if(look)root.style.setProperty('--vv-'+name,look.colors[name]);else root.style.removeProperty('--vv-'+name);
  }
  if(look){root.dataset.look=route.pack;root.style.setProperty('color-scheme',look.scheme)}
  else{delete root.dataset.look;root.style.removeProperty('color-scheme')}
  document.querySelector('meta[name="theme-color"]').content=look?look.colors.bg:appearance==='dark'?'#101C16':'#E9EEE3';
  if(previous!==appearance)window.dispatchEvent(new Event('vivia-appearance-change'));
  const activeLink=document.getElementById('link-'+entry.id);
  if(route.focusBefore?.matches?.('.tabs a[hidden]'))activeLink.focus({preventScroll:true});
  const strip=activeLink.parentElement;
  const a=activeLink.getBoundingClientRect(), n=strip.getBoundingClientRect();
  if(a.left<n.left)strip.scrollLeft-=n.left-a.left+4;
  else if(a.right>n.right)strip.scrollLeft+=a.right-n.right+4;
  measureMasthead();
  document.title=entry.title+' | vivia.';
  lifecycle.select(entry,document.getElementById(entry.id),resumeId);
}
function measureMasthead(){
  root.style.setProperty('--vv-viewport-offset',Math.ceil(document.querySelector('.masthead').getBoundingClientRect().height+24)+'px');
}
window.addEventListener('resize',measureMasthead);
function changeEnvironment(target){
  target=normalizeEnvironment(target);
  if(target===environment)return;
  const {entry}=resolveRoute(location.hash);
  const next=switchDestination(entry,target,last,pack);
  environment=target;
  history.pushState({viviaEnvironment:target},'',next===entry.id?location.href:'#'+next);
  show();
}
// Packs: the switch beside day and night, the shelf it opens, and the line shown while visiting.
function closeShelf(focus){
  if(!shelf)return;
  shelf=false;publish(view.route,focus?'shelf':null);
}
function toggleShelf(){
  shelf=!shelf;publish();
  if(shelf)askFits();
}
function changePack(target){
  target=normalizePack(target);
  if(target===pack)return;
  const next=packDestination(target,environment,last);
  history.pushState({viviaEnvironment:environment},'','#'+next);
  show();
}
function addPack(id){
  if(!owned().includes(id)){packState.added.push(id);storePacks()}
  shelf=false;
  // Adding a pack enters it; a reader already on one of its screens stays there.
  if(resolveRoute(location.hash).entry.pack!==id)history.pushState({viviaEnvironment:environment},'','#'+packDestination(id,environment,last));
  show('pack:'+id);
}
const actions={changeEnvironment,changePack,addPack,toggleShelf,closeShelf,settle};

function statusFor(panel,message){
  const status=document.createElement('p');
  status.className='status';
  status.setAttribute('role','status');
  status.textContent=message;
  panel.replaceChildren(status);
  return status;
}
const lifecycle=createExperienceLifecycle({
  mount(entry,panel,scope,resumeId){
    statusFor(panel,'記事を読み込み中…');
    return mountExperience(entry,panel,scope.signal,resumeId,{...context,lifecycle:scope});
  },
  onError(entry,panel,error){
    console.error('vivia-reader: '+entry.id+' mount failed',error);
    const status=statusFor(panel,entry.errorMessage);
    const retry=document.createElement('button');
    retry.textContent='再読み込み';
    const recovery=retryFor(entry,error);
    retry.onclick=recovery!=='remount'?()=>{
      // Failed ESM imports are cached for this document.
      if(recovery==='replace'){
        const retryURL=new URL(location.href);retryURL.searchParams.set('retry',Date.now().toString(36));location.replace(retryURL.href);
      }else location.reload();
    }:()=>show();
    status.append(retry);
    if(entry.errorDetails||error instanceof ExperienceModuleError){
      const details=document.createElement('details'),summary=document.createElement('summary'),message=document.createElement('small');
      summary.textContent='読み込みエラーの詳細';message.textContent=String(error?.message??error);details.append(summary,message);status.append(details);
    }
  }
});
window.addEventListener('pagehide',event=>{
  // Preserve the instance and listeners when the document enters the back-forward cache.
  if(!event.persisted)lifecycle.disposeAll();
});

// The discovery view can start from the article most recently read in this tab.
window.addEventListener(passageChange, event => {
  const opened=savedPassage(event.detail);
  if(opened)context.seamHistory.append(event.detail,opened.text);
  try { sessionStorage.setItem('vivia-reader:last-article', JSON.stringify({id:event.detail})); } catch {}
});
document.addEventListener('click', event => {
  if (event.defaultPrevented) return;
  const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
  if (!link || link.origin !== 'https://scrapbox.io' || !link.pathname.startsWith('/vivia/')) return;
  try {
    const title = decodeURIComponent(link.pathname.slice('/vivia/'.length)).replace(/_/g, ' ');
    if (title) sessionStorage.setItem('vivia-reader:last-article', JSON.stringify({title}));
  } catch {}
});
// The page arrives with the first visit's header and frames already written in it. React draws
// the same header in its place and the frames in <main>, in one step, so no empty frame is shown.
let shell=null;
function drawShell(){
  if(shell)return;
  const main=document.querySelector('main');
  shell=createRoot(document.querySelector('.masthead'));
  flushSync(()=>{
    for(const frame of [...main.querySelectorAll(':scope > section')])frame.remove();
    shell.render(createElement(Shell,{subscribe,current:()=>view,actions,main}));
  });
}

// The front page: the address with no #. It stands in place of the header and every screen, and
// is not one of them: it has no tab and belongs to no pack. A passage pressed there opens in 試読,
// by day from the first passage and by night from the second.
const frontHost=document.getElementById('front');
const atFront=()=>location.hash.length<2;
let front=null,frontScroll=0;
function enterFromFront(href,tone){
  history.pushState({viviaEnvironment:tone},'',href);
  route();
}
function showFront(){
  if(!frontHost.hidden&&front)return;
  lifecycle.rest();
  root.dataset.front='';frontHost.hidden=false;
  document.title='vivia.';
  if(front){front.then(page=>page?.resume(frontScroll));return}
  const abort=new AbortController();
  front=import('../front/index.js').then(module=>module.mountFront(frontHost,
    {snapshot:context.snapshot,readPage,routeExcerpt,signal:abort.signal,enter:enterFromFront}));
  // With nothing to show, the address with no # opens 試読, as it did before there was a front page.
  front.catch(error=>{console.error('vivia-reader: front page failed',error);return null}).then(page=>{
    if(page||!atFront())return;
    front=null;history.replaceState(history.state,'','#shidoku');route();
  });
}
function leaveFront(){
  if(!('front' in root.dataset))return;
  if(!frontHost.hidden)frontScroll=window.scrollY;
  delete root.dataset.front;frontHost.hidden=true;
  front?.then(page=>page?.rest(),()=>{});
  window.scrollTo(0,0);
}
function route(){
  if(atFront()){showFront();return}
  leaveFront();show();drawShell();
}
window.addEventListener('hashchange', route);
window.addEventListener('popstate', route);
route();
