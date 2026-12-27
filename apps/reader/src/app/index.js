import { readPage, routeExcerpt, articlePreviewBody, sourceURL } from '../data/articles.js?v=r04c1';

import { readerData } from '../data/resources.js?v=r04c3';
import { createSeamHistory } from '../data/seams.js?v=seams1';
import { savedPassage, passageChange } from '../data/passages.js';
import { EXPERIENCES, resolveRoute, createModelMemo, mountExperience, retryFor, ExperienceModuleError, normalizeEnvironment, appearanceFor, environmentFor, switchDestination, PACKS, TOOL_PACK, DEFAULT_PACK, normalizePack, ownedPacks, packFor, packScreens, packCounts, packDestination, packSwitchCollapsed } from './experiences.js?v=r05a2-r04e2b-diurnal2-sky13-situated2-rail3-read2-full1-cutup1-strata9-zukan1-garden5-galaxy10-rain1-discovery2-head1-sheet1-town2-branches1-towers3-section1-cities2-platform2-weight1-wall1-airships1-offing1-sprawl1-corner1-fullview1-packs2-seams1-traces1';

import { createExperienceLifecycle } from './lifecycle.js?v=r04d2a';

const panels = new Map();
const context={snapshot:readerData.snapshot,memo:createModelMemo(),readPage,routeExcerpt,articlePreviewBody,sourceURL,savedPassage,seamHistory:createSeamHistory()};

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
const controls=[...document.querySelectorAll('[data-environment-choice]')];
// The header menu holds one motion setting, for the fog or for the sky, and is shown on those tabs alone.
const appearanceSettings=document.getElementById('appearance-settings');
const fogMotionChoice=document.getElementById('fog-motion-choice');
const motionSubscribers=new Set();
const notifyMotion=()=>{for(const fn of motionSubscribers)fn()};
context.fogMotion={
  get state(){return {enabled:fogMotionChoice.checked,settingsOpen:appearanceSettings.open}},
  subscribe(fn){motionSubscribers.add(fn);return ()=>motionSubscribers.delete(fn)}
};
appearanceSettings.addEventListener('toggle',notifyMotion);
fogMotionChoice.addEventListener('change',notifyMotion);
const skyMotionChoice=document.getElementById('sky-motion-choice');
const skyMotionSubscribers=new Set();
context.skyMotion={
  get state(){return {enabled:skyMotionChoice.checked}},
  subscribe(fn){skyMotionSubscribers.add(fn);return ()=>skyMotionSubscribers.delete(fn)}
};
skyMotionChoice.addEventListener('change',()=>{for(const fn of skyMotionSubscribers)fn()});
// Two stars joined in 星空, carried to 銀河 when the observer asks to see them there. Kept in memory only.
context.galaxyFocus={pair:null};
appearanceSettings.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&appearanceSettings.open){appearanceSettings.open=false;appearanceSettings.querySelector('summary').focus();notifyMotion()}
});
document.addEventListener('pointerdown',event=>{
  if(appearanceSettings.open&&!appearanceSettings.contains(event.target)){appearanceSettings.open=false;notifyMotion()}
});
let previousTab=null;
function storePreference(){
  try{localStorage.setItem(preferenceKey,JSON.stringify({environment}))}catch{}
}
function applyAppearance(){
  // Appearance always follows the environment: day is light, night is dark. An appearance
  // stored by an earlier version is ignored and dropped at the next save.
  const resolved=appearanceFor(environment,'auto');
  const previous=root.dataset.appearance;
  root.dataset.environment=environment;
  root.dataset.appearance=resolved;
  document.querySelector('.wordmark img').src=resolved==='dark'?'./assets/logo-icon-ivory.svg':'./assets/logo-icon-light.svg';
  document.querySelector('meta[name="theme-color"]').content=resolved==='dark'?'#101C16':'#E9EEE3';
  for(const button of controls)button.setAttribute('aria-pressed',String(button.dataset.environmentChoice===environment));
  storePreference();
  if(previous!==resolved)window.dispatchEvent(new Event('vivia-appearance-change'));
}
function measureMasthead(){
  root.style.setProperty('--vv-viewport-offset',Math.ceil(document.querySelector('.masthead').getBoundingClientRect().height+24)+'px');
}
window.addEventListener('resize',measureMasthead);
function show() {
  const {entry,resumeId,alias}=resolveRoute(location.hash);
  const tab=entry.id;
  if(previousTab!==tab){appearanceSettings.open=false;notifyMotion();previousTab=tab}
  appearanceSettings.hidden=tab!=='fog'&&tab!=='sky';
  appearanceSettings.querySelector('summary').textContent=tab==='sky'?'星空の設定':'霧の設定';
  document.getElementById('fog-motion-setting').hidden=tab==='sky';
  document.getElementById('sky-motion-setting').hidden=tab!=='sky';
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
  applyAppearance();
  const previousFocus=document.activeElement;
  renderPacks(visiting);
  for(const {id:name,environment:scope,pack:place} of EXPERIENCES){
    const panel=document.getElementById(name);
    panels.set(name,panel);
    panel.hidden=name!==tab;
    const link=document.getElementById('link-'+name);
    link.hidden=(scope!=='shared'&&scope!==environment)||(place!==TOOL_PACK&&place!==pack);
    if(name===tab)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const activeLink=document.getElementById('link-'+tab);
  if(previousFocus?.matches?.('.tabs a[hidden]'))activeLink.focus({preventScroll:true});
  const strip=activeLink.parentElement;
  const a=activeLink.getBoundingClientRect(), n=strip.getBoundingClientRect();
  if(a.left<n.left)strip.scrollLeft-=n.left-a.left+4;
  else if(a.right>n.right)strip.scrollLeft+=a.right-n.right+4;
  measureMasthead();
  document.title=entry.title+' | vivia.';
  lifecycle.select(entry,panels.get(tab),resumeId);
}
function changeEnvironment(target){
  target=normalizeEnvironment(target);
  if(target===environment)return;
  const {entry}=resolveRoute(location.hash);
  const next=switchDestination(entry,target,last,pack);
  environment=target;
  history.pushState({viviaEnvironment:target},'',next===entry.id?location.href:'#'+next);
  show();
}
for(const button of controls)button.addEventListener('click',()=>changeEnvironment(button.dataset.environmentChoice));

// Packs: the switch beside day and night, the shelf it opens, and the line shown while visiting.
const packSwitch=document.querySelector('.pack-switch');
const packShelf=document.getElementById('pack-shelf');
const packVisit=document.getElementById('pack-visit');
const narrowHeader=window.matchMedia('(max-width:680px)');
const make=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!=null)node.textContent=text;return node};
const packButtons=new Map(PACKS.map(entry=>{
  const button=make('button',null,entry.label);
  button.type='button';button.dataset.packChoice=entry.id;
  button.addEventListener('click',()=>{if(packSwitch.classList.contains('is-collapsed'))toggleShelf();else changePack(entry.id)});
  packSwitch.append(button);
  return [entry.id,button];
}));
const shelfToggle=make('button','pack-add','＋');
shelfToggle.type='button';shelfToggle.setAttribute('aria-label','パックの棚');shelfToggle.setAttribute('aria-controls','pack-shelf');
shelfToggle.addEventListener('click',()=>toggleShelf());
packSwitch.append(shelfToggle);
function renderPacks(visiting){
  const have=owned(),collapsed=packSwitchCollapsed(have.length,narrowHeader.matches);
  packSwitch.classList.toggle('is-collapsed',collapsed);
  for(const [id,button] of packButtons){
    button.hidden=!have.includes(id)||(collapsed&&id!==pack);
    button.setAttribute('aria-pressed',String(id===pack&&have.includes(id)));
    if(collapsed)button.setAttribute('aria-expanded',String(!packShelf.hidden));else button.removeAttribute('aria-expanded');
  }
  shelfToggle.setAttribute('aria-expanded',String(!packShelf.hidden));
  packVisit.hidden=!visiting;
  if(visiting){
    const entry=PACKS.find(p=>p.id===pack);
    packVisit.firstElementChild.textContent=entry.label+'のパックの画面です · '+entry.question+' · '+packScreens(pack).length+'画面';
    packVisit.dataset.pack=pack;
  }
  if(!packShelf.hidden)fillShelf();
}
function fillShelf(){
  const have=owned();
  packShelf.replaceChildren(...PACKS.map(entry=>{
    const has=have.includes(entry.id),counts=packCounts(entry.id),screens=packScreens(entry.id);
    // A pack that is here is entered by its row; one that is not shows every screen and is added.
    const row=make(has?'button':'div','pack-row');
    if(has){row.type='button';row.dataset.packOpen=entry.id;if(entry.id===pack)row.setAttribute('aria-current','true')}
    const name=make('span','pack-name',entry.label);
    name.append(make('small',null,'昼 '+counts.day+' · 夜 '+counts.night));
    row.append(name,make('span','pack-question',entry.question));
    const strip=make('span','pack-strip');
    for(const id of has?entry.covers:screens.map(screen=>screen.id)){
      const picture=new Image(360,207);
      picture.alt='';picture.decoding='async';picture.src='./assets/packs/'+id+'.webp';
      picture.addEventListener('error',()=>picture.remove());
      strip.append(picture);
    }
    row.append(strip);
    if(has)row.addEventListener('click',()=>{closeShelf();changePack(entry.id)});
    else{
      row.append(make('span','pack-screens',screens.map(screen=>screen.label).join('　')));
      const add=make('button','pack-take','追加する');
      add.type='button';add.dataset.packAdd=entry.id;
      add.addEventListener('click',()=>addPack(entry.id));
      row.append(add);
    }
    return row;
  }));
}
function closeShelf(focus){
  if(packShelf.hidden)return;
  packShelf.hidden=true;renderPacks(!owned().includes(pack));
  if(focus)shelfToggle.focus();
}
function toggleShelf(){
  if(!packShelf.hidden)return closeShelf();
  packShelf.hidden=false;renderPacks(!owned().includes(pack));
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
  packShelf.hidden=true;
  // Adding a pack enters it; a reader already on one of its screens stays there.
  if(resolveRoute(location.hash).entry.pack===id)show();
  else{history.pushState({viviaEnvironment:environment},'','#'+packDestination(id,environment,last));show()}
  packButtons.get(id).focus();
}
packVisit.querySelector('button').addEventListener('click',()=>addPack(packVisit.dataset.pack));
packSwitch.parentElement.addEventListener('keydown',event=>{if(event.key==='Escape'&&!packShelf.hidden){event.stopPropagation();closeShelf(true)}});
document.addEventListener('pointerdown',event=>{
  if(!packShelf.hidden&&!packShelf.contains(event.target)&&!packSwitch.contains(event.target))closeShelf();
});
narrowHeader.addEventListener('change',()=>renderPacks(!owned().includes(pack)));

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
    }:show;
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
window.addEventListener('hashchange', show);
window.addEventListener('popstate', show);
show();
