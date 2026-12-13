import { mountReader } from './apps/reader/src/experiences/reading/index.js?v=vds020';
import { mountWhole, network } from './apps/reader/src/experiences/rail/index.js?v=vds020';
import { readPage, routeExcerpt, articlePreviewBody, sourceURL } from './articles.js';

import { savedPassage, passageChange } from './passages.js';

const panels = new Map();
const loads = new Map();
const tabs = new Map([['shidoku','試読'], ['rail','最大路線図'], ['map','地図'], ['wandering','散策'], ['rain','雨景'], ['ripple','波紋'], ['shoreline','波際'], ['shoka','書架'], ['trail','道筋'], ['islands','浮島'], ['discovery','発見'], ['observe','観測']]);
const requests = new Map();

function snapshot(name) {
  if (!requests.has(name)) {
    const url=new URL('./data/' + name + '.json',import.meta.url);
    if(name==='fragments')url.searchParams.set('v','vds080-recovery1');
    if(name==='seeds'||name==='seeds-fallback')url.searchParams.set('v','vds0140');
    const request = fetch(url,['fragments','seeds','seeds-fallback'].includes(name)?{cache:'no-cache'}:undefined).then(response => {
      if (!response.ok) throw Error(name+'.json: HTTP '+response.status);
      return response.json();
    }).catch(error => { requests.delete(name); throw error; });
    requests.set(name, request);
  }
  return requests.get(name);
}

const relationTabs = {
  trail: () => import('./apps/reader/src/experiences/trail/index.js?v=vds020'),
  islands: () => import('./apps/reader/src/experiences/islands/index.js?v=vds020'),
  discovery: () => import('./apps/reader/src/experiences/discovery/index.js?v=vds020')
};
let relations;
function loadRelations() {
  if (!relations) {
    relations = Promise.all([import('./relations.js'), snapshot('shelf'), snapshot('connections'),
      snapshot('catalog'), snapshot('landscape')])
      .then(([module, books, links, catalog, landscape]) =>
        module.relationModel(books, links, catalog, landscape.pages))
      .catch(error => { relations = null; throw error; });
  }
  return relations;
}

const worldTabs = {
  wandering: () => import('./apps/reader/src/experiences/wandering/index.js?v=vds0150-landscape5'),
  shoreline: () => import('./apps/reader/src/experiences/shoreline/index.js?v=vds0200-memory1')
};
let worldModel;
function loadWorld(){
  if(!worldModel)worldModel=Promise.all([import('./world-encounter.js'),snapshot('shelf'),snapshot('landscape'),snapshot('connections'),snapshot('catalog')])
    .then(([module,books,landscape,connections,catalog])=>module.makeWorld(books,landscape,connections,catalog))
    .catch(error=>{worldModel=null;throw error});
  return worldModel;
}
async function mount(tab, panel, signal, resumeId) {
  if(Object.hasOwn(worldTabs,tab)){
    const [module,world]=await Promise.all([worldTabs[tab](),loadWorld()]);
    if(!signal.aborted)module.mount(panel,world,signal);
    return;
  }
  if (tab === 'observe') {
    const module = await import('./apps/reader/src/experiences/observe/index.js?v=vds020');
    if (!signal.aborted) await module.mount(panel);
    return;
  }
  if (Object.hasOwn(relationTabs, tab)) {
    const [module, model] = await Promise.all([relationTabs[tab](), loadRelations()]);
    if (!signal.aborted) module.mount(panel, model, signal);
    return;
  }
  if (tab === 'shoka') {
    const [module, books] = await Promise.all([import('./apps/reader/src/experiences/shelf/index.js?v=vds020'), snapshot('shelf')]);
    module.mountShelf(panel, books, signal);
    return;
  }
  if (tab === 'map') {
    const [module, data] = await Promise.all([import('./apps/reader/src/experiences/map/index.js?v=vds020'), snapshot('landscape')]);
    module.mountMap(panel, data, signal);
    return;
  }
  if (tab === 'ripple') {
    const [module,seedModule]=await Promise.all([import('./apps/reader/src/experiences/ripple/index.js?v=vds0140'),import('./seed-model.js?v=vds0140')]);
    if(signal.aborted)return;
    const library=await seedModule.loadSeedLibrary(()=>snapshot('seeds'),()=>snapshot('seeds-fallback'),signal);
    if(!signal.aborted)module.mountRipple(panel,library,signal);
    return;
  }
  if (tab === 'rain') {
    const [module, data] = await Promise.all([import('./apps/reader/src/experiences/rain/index.js?v=vds030'), snapshot('landscape')]);
    module.mountRain(panel, data.pages, signal);
    return;
  }
  const pages = await snapshot('catalog');
  if (tab === 'shidoku') {
    const resume=resumeId ? {id:resumeId, passage:savedPassage(resumeId)} : null;
    await mountReader(panel, pages, {signal, readPage, routeExcerpt, url: sourceURL, resume});
    return;
  }
  const host = document.createElement('div');
  host.id = 'vivia-project-rail';
  const shadow = host.attachShadow({mode: 'open'});
  panel.replaceChildren(host);
  mountWhole(shadow, network(pages.filter(page => page.station)), signal,
    {readPage, routeExcerpt, articlePreviewBody});
}

function show() {
  const requested = location.hash.slice(1)==='bottle'?'shoreline':location.hash.slice(1);
  if(location.hash==='#bottle')history.replaceState(null,'',location.pathname+location.search+'#shoreline');
  const resumeId = /^shidoku\/([a-f0-9]{24})$/.exec(requested)?.[1];
  const tab = tabs.has(requested) ? requested : 'shidoku';
  for (const name of tabs.keys()) {
    const panel = document.getElementById(name);
    panels.set(name, panel);
    panel.hidden = name !== tab;
    const link = document.getElementById('link-' + name);
    if (name === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const activeLink = document.getElementById('link-' + tab);
  const strip = activeLink.parentElement;
  const a = activeLink.getBoundingClientRect(), n = strip.getBoundingClientRect();
  if (a.left < n.left) strip.scrollLeft -= n.left-a.left+4;
  else if (a.right > n.right) strip.scrollLeft += a.right-n.right+4;
  document.title = tabs.get(tab) + ' | vivia.';
  if (resumeId) loads.get('shidoku')?.abort();
  else if (loads.has(tab)) return;
  const panel = panels.get(tab);
  const controller = new AbortController();
  loads.set(tab, controller);
  const status = document.createElement('p');
  status.className = 'status';
  status.setAttribute('role', 'status');
  status.textContent = '記事を読み込み中…';
  panel.replaceChildren(status);
  mount(tab, panel, controller.signal, resumeId).catch(error => {
    if (controller.signal.aborted || loads.get(tab) !== controller) return;
    console.error('vivia-reader: '+tab+' mount failed',error);
    controller.abort();
    loads.delete(tab);
    status.textContent = tab==='wandering'?'散策を読み込めませんでした。':'記事を読み込めませんでした。';
    const retry = document.createElement('button');
    retry.textContent = '再読み込み';
    retry.onclick = tab==='ripple'||tab==='wandering'?()=>{
      // Failed module imports remain cached within the current document. Reload with
      // a fresh navigation URL so the updated entrypoint is fetched as well.
      if(tab==='wandering'){
        const retryURL=new URL(location.href);retryURL.searchParams.set('retry',Date.now().toString(36));location.replace(retryURL.href);
      }else location.reload();
    }:show;
    status.append(retry);
    if(tab==='ripple'||tab==='wandering'){
      const details=document.createElement('details'),summary=document.createElement('summary'),message=document.createElement('small');
      summary.textContent='読み込みエラーの詳細';message.textContent=String(error?.message??error);details.append(summary,message);status.append(details);
    }
    panel.replaceChildren(status);
  });
}

// The discovery view can start from the article most recently read in this tab.
window.addEventListener(passageChange, event => {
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
show();
