import { readPage, routeExcerpt, articlePreviewBody, sourceURL } from '../data/articles.js?v=r04c1';

import { readerData } from '../data/resources.js?v=r04c1';
import { savedPassage, passageChange } from '../data/passages.js';
import { EXPERIENCES, resolveRoute, createModelMemo, mountExperience, retryFor, ExperienceModuleError } from './experiences.js?v=r04d1';

import { createExperienceLifecycle } from './lifecycle.js?v=r04d1';

const context={snapshot:readerData.snapshot,memo:createModelMemo(),readPage,routeExcerpt,articlePreviewBody,sourceURL,savedPassage};

function statusNode(panel){
  const status=document.createElement('p');
  status.className='status';status.setAttribute('role','status');
  status.textContent='記事を読み込み中…';panel.replaceChildren(status);
  return status;
}
const lifecycle=createExperienceLifecycle({
  mount:(entry,panel,scope,resumeId)=>mountExperience(entry,panel,scope.signal,resumeId,{...context,scope}),
  onState:({panel},state)=>{panel.dataset.experienceState=state},
  onStart:({panel})=>statusNode(panel),
  onClear:({panel})=>panel.replaceChildren(),
  onError:({entry,panel},error)=>{
    const tab=entry.id,status=statusNode(panel);
    console.error('vivia-reader: '+tab+' mount failed',error);
    status.textContent = entry.errorMessage;
    const retry = document.createElement('button');
    retry.textContent = '再読み込み';
    const recovery=retryFor(entry,error);
    retry.onclick = recovery!=='remount'?()=>{
      // Failed module imports remain cached within the current document. Reload with
      // a fresh navigation URL so the updated entrypoint is fetched as well.
      if(recovery==='replace'){
        const retryURL=new URL(location.href);retryURL.searchParams.set('retry',Date.now().toString(36));location.replace(retryURL.href);
      }else location.reload();
    }:show;
    status.append(retry);
    if(entry.errorDetails||error instanceof ExperienceModuleError){
      const details=document.createElement('details'),summary=document.createElement('summary'),message=document.createElement('small');
      summary.textContent='読み込みエラーの詳細';message.textContent=String(error?.message??error);details.append(summary,message);status.append(details);
    }
    panel.replaceChildren(status);
  }
});

function show() {
  const {entry,resumeId,alias}=resolveRoute(location.hash);
  const tab=entry.id;
  if(alias)history.replaceState(null,'',location.pathname+location.search+'#'+alias);
  for(const {id:name} of EXPERIENCES){
    const panel = document.getElementById(name);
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
  void lifecycle.select(entry,document.getElementById(tab),resumeId);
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
