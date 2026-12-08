import { mountReader } from './reader.js';
import { mountWhole, network } from './rail.js';
import { readPage, routeExcerpt, articlePreviewBody, sourceURL } from './articles.js';

const panels = new Map();
const loads = new Map();
let catalogRequest;

function catalog() {
  if (!catalogRequest) {
    catalogRequest = fetch(new URL('./data/catalog.json', import.meta.url)).then(response => {
      if (!response.ok) throw Error('記事一覧を読み込めませんでした。');
      return response.json();
    }).catch(error => { catalogRequest = undefined; throw error; });
  }
  return catalogRequest;
}

async function mount(tab, panel, signal) {
  const pages = await catalog();
  if (tab === 'shidoku') {
    await mountReader(panel, pages, {signal, readPage, routeExcerpt, url: sourceURL});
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
  const tab = location.hash === '#rail' ? 'rail' : 'shidoku';
  for (const name of ['shidoku', 'rail']) {
    const panel = document.getElementById(name);
    panels.set(name, panel);
    panel.hidden = name !== tab;
    const link = document.getElementById('link-' + name);
    if (name === tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = (tab === 'rail' ? '最大路線図' : '試読') + ' | vivia.';
  if (loads.has(tab)) return;
  const panel = panels.get(tab);
  const controller = new AbortController();
  loads.set(tab, controller);
  const status = document.createElement('p');
  status.className = 'status';
  status.setAttribute('role', 'status');
  status.textContent = '記事を読み込み中…';
  panel.replaceChildren(status);
  mount(tab, panel, controller.signal).catch(() => {
    controller.abort();
    loads.delete(tab);
    status.textContent = '記事を読み込めませんでした。';
    const retry = document.createElement('button');
    retry.textContent = '再読み込み';
    retry.onclick = show;
    status.append(retry);
    panel.replaceChildren(status);
  });
}

window.addEventListener('hashchange', show);
show();
