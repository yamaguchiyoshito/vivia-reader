import * as reading from '../experiences/reading/index.js?v=vds020';
import * as rail from '../experiences/rail/index.js?v=vds020';
import { readPage, routeExcerpt, articlePreviewBody, sourceURL } from '../data/articles.js';

import { savedPassage, passageChange } from '../data/passages.js';
import { EXPERIENCES, resolveRoute, createModelMemo, mountExperience } from './experiences.js?v=r04a1';

const panels = new Map();
const loads = new Map();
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

const context={eager:{reading,rail},snapshot,memo:createModelMemo(),readPage,routeExcerpt,articlePreviewBody,sourceURL,savedPassage};

function show() {
  const {entry,resumeId,alias}=resolveRoute(location.hash);
  const tab=entry.id;
  if(alias)history.replaceState(null,'',location.pathname+location.search+'#'+alias);
  for(const {id:name} of EXPERIENCES){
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
  document.title = entry.title + ' | vivia.';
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
  mountExperience(entry, panel, controller.signal, resumeId,context).catch(error => {
    if (controller.signal.aborted || loads.get(tab) !== controller) return;
    console.error('vivia-reader: '+tab+' mount failed',error);
    controller.abort();
    loads.delete(tab);
    status.textContent = entry.errorMessage;
    const retry = document.createElement('button');
    retry.textContent = '再読み込み';
    retry.onclick = entry.retry!=='remount'?()=>{
      // Failed module imports remain cached within the current document. Reload with
      // a fresh navigation URL so the updated entrypoint is fetched as well.
      if(entry.retry==='replace'){
        const retryURL=new URL(location.href);retryURL.searchParams.set('retry',Date.now().toString(36));location.replace(retryURL.href);
      }else location.reload();
    }:show;
    status.append(retry);
    if(entry.errorDetails){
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
