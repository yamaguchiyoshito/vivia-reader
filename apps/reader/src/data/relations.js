import { articlePreviewBody, readPage, sourceURL as url } from './articles.js?v=r04c1';

export const normalize = value => String(value ?? '').replace(/_/g, ' ').normalize('NFKC').toLowerCase().trim();
export function el(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}
export function action(label, onClick) {
  const button = el('button', label);
  button.type = 'button';
  button.onclick = onClick;
  return button;
}
export function readState(key) {
  try { return JSON.parse(sessionStorage.getItem('vivia-reader:' + key)); }
  catch { return null; }
}
export function saveState(key, value) {
  try { sessionStorage.setItem('vivia-reader:' + key, JSON.stringify(value)); } catch {}
}

export function relationModel(books, connections, catalog, illustrations) {
  const pages = books.map(book => ({...book, links: []}));
  const byId = new Map(pages.map(page => [page.id, page]));
  const outgoing = new Map(), incoming = new Set(connections.linked);
  for (const [from, targets] of Object.entries(connections.edges)) {
    const source = byId.get(from);
    if (!source) continue;
    const refs = new Map();
    for (const [to, citation] of Object.entries(targets)) {
      const target = byId.get(to);
      if (!target) continue;
      source.links.push(target.title);
      incoming.add(to);
      refs.set(to, citation);
    }
    outgoing.set(from, refs);
  }
  const fullText = new Set(catalog.map(page => page.id));
  const images = new Map(illustrations.filter(page => page.image).map(page => [page.id, page.image]));
  async function readArticle(node,signal) {
    signal?.throwIfAborted();
    const page = byId.get(node.id);
    if (fullText.has(page.id)) return readPage(page.id,signal);
    return { title: page.title, image: images.get(page.id),
      lines: [{text: page.title}, {text: page.excerpt || ''}] };
  }
  return {pages, byId, incoming, outgoing, readArticle};
}

export function frame(panel, title, css) {
  const host = el('div');
  const root = host.attachShadow({mode: 'open'});
  const heading = el('header');
  heading.className = 'view-heading';
  const summary = el('span');
  heading.append(el('h2', title), summary);
  const body = el('div');
  root.append(el('style', baseCss + articlePreviewCss + css), heading, body);
  panel.replaceChildren(host);
  return {body, setSummary: text => { summary.textContent = text; }};
}
const baseCss = `
  :host{display:block;--vv-paper:#fffefa;--vv-rule:#d6d9cf;--vv-subtle:#53645a;--vv-accent:#315e48;--vv-field:#f3f5ef;color:var(--vv-ink);line-height:1.6}
  *{box-sizing:border-box}
  a{color:var(--vv-accent);text-underline-offset:.16em}
  button,input,textarea{color:inherit;font:inherit}
  button,input[type=search]{background:var(--vv-paper);border:1px solid var(--vv-rule);border-radius:var(--vds-interface-radius-input,8px);padding:8px 12px}
  button{cursor:pointer}button:hover:enabled{border-color:var(--vv-accent)}
  :focus-visible{outline:2px solid var(--vv-accent);outline-offset:2px}
  [hidden]{display:none!important}
  .view-heading{display:flex;align-items:baseline;justify-content:space-between;gap:5px 1em;flex-wrap:wrap;margin:0 var(--vv-padding);padding:18px 0 10px;border-bottom:1px solid var(--vv-rule)}
  .view-heading h2{margin:0;font:500 20px/1.5 var(--vv-sans)}
  .view-heading span{color:var(--vv-subtle);font:13px/1.5 var(--vv-sans)}
  @media(max-width:700px){.view-heading{padding:12px 0 7px}.view-heading h2{font-size:20px}}
`;

function grams(s){const a=Array.from(normalize(s).replace(/\s+/g,''));return new Set(a.length<2?a:a.slice(0,-1).map((c,i)=>c+a[i+1]));}
export function sim(a,b){const x=grams(a),y=grams(b);let n=0;for(const v of x)if(y.has(v))n++;return n/Math.max(1,x.size+y.size-n);}
export function shuffle(a){return a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);}
export function similarPages(title, candidates) {
  return [...new Map(candidates.map(p => [normalize(p.title), p])).values()]
    .map(p => ({p, score:sim(title, p.title)}))
    .filter(x => x.score >= 0.12).sort((a, b) => b.score - a.score).slice(0, 4).map(x => x.p);
}
const articlePreviewCss=`
  .route-preview{position:fixed;z-index:5;box-sizing:border-box;width:min(330px,calc(100vw - 20px));max-height:calc(100vh - 20px);overflow:auto;text-align:left;border:1px solid var(--vv-rule);border-top:2px solid var(--vv-accent);border-radius:var(--vds-interface-radius-panel,16px);background:var(--vv-paper);color:var(--vv-ink);box-shadow:0 6px 22px #142b2226}
  .route-preview :is(h3,h4){font:600 18px/1.45 var(--vv-serif);margin:0}
  .route-preview img{display:block;box-sizing:border-box;width:100%;height:auto;max-height:min(160px,24vh);object-fit:contain;margin:9px 0;border-radius:3px;background:var(--vv-field)}
  .route-preview p{margin:7px 0 10px;font:14px/1.65 var(--vv-sans);color:var(--vv-subtle)}
  .route-preview .route-preview-link{display:block;padding:15px 17px 13px;color:var(--vv-ink);text-decoration:none}
  .route-preview .route-preview-link:hover :is(h3,h4){color:var(--vv-accent)}
  .route-preview .route-preview-link:focus-visible{outline-offset:-3px}
  .route-preview-link span{color:var(--vv-accent);font:600 13px/1.5 var(--vv-sans);text-decoration:underline;text-underline-offset:.18em}
`;
function articlePreviewCard(readPage){
  const card=el('aside');card.className='route-preview';card.setAttribute('aria-label','記事プレビュー');
  const title=el('h4'),open=el('a'),body=articlePreviewBody(readPage);
  open.target='_blank';open.rel='noopener noreferrer';open.className='route-preview-link';open.setAttribute('aria-label','記事を開く');
  open.append(title,body.media,body.excerpt,el('span','記事を開く'));card.append(open);
  function render(node,reflow){
    title.textContent=node.title;open.href=url(node.title);
    return body.render(node,reflow);
  }
  return {card,title,render,clear:body.clear};
}
export function routeArticlePreview(wrapper,readPage,id='vivia-route-preview',lifecycle){
  let request=null,enabled=true;
  const {card,title,render,clear}=articlePreviewCard(node=>readPage(node,request?.signal));
  card.id=id;card.hidden=true;wrapper.append(card);
  let active=null,timer=0;
  function cancel(){clearTimeout(timer);timer=0;}
  function close(){
    cancel();request?.abort();request=null;clear();
    active?.setAttribute('aria-expanded','false');active=null;card.hidden=true;
    if(card.parentElement!==wrapper)wrapper.append(card);
  }
  function position(){
    if(!active||card.hidden)return;
    if(!active.isConnected||!active.getClientRects().length){close();return;}
    const rect=active.getBoundingClientRect(), margin=10;
    if(rect.bottom<=0||rect.top>=window.innerHeight){close();return;}
    const w=card.offsetWidth,h=card.offsetHeight;
    const x=Math.min(Math.max(margin,rect.left),window.innerWidth-w-margin);
    const below=rect.bottom+7,above=rect.top-h-7;
    const y=below+h<=window.innerHeight-margin?below:Math.max(margin,Math.min(above,window.innerHeight-h-margin));
    card.style.left=Math.round(Math.max(margin,x))+'px';card.style.top=Math.round(y)+'px';
  }
  function show(trigger,node,host){
    if(!enabled)return;
    cancel();
    if(active===trigger&&!card.hidden&&title.textContent===node.title)return;
    close();request=new AbortController();active=trigger;host.append(card);
    trigger.setAttribute('aria-expanded','true');card.hidden=false;render(node,position);
  }
  function deferClose(e){
    if(!enabled)return;
    if(e.pointerType==='touch')return;
    const target=e.relatedTarget;
    if(target instanceof Node&&(card.contains(target)||active?.contains(target)))return;
    cancel();timer=setTimeout(close,170);
  }
  function hover(trigger,node,host=wrapper){
    if(!enabled)return;
    cancel();timer=setTimeout(()=>{if(enabled&&trigger.isConnected&&trigger.getClientRects().length)show(trigger,node,host);},160);
  }
  function bind(trigger,node,host=wrapper){
    trigger.target='_blank';trigger.rel='noopener noreferrer';trigger.setAttribute('aria-controls',card.id);trigger.setAttribute('aria-expanded','false');
    trigger.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')hover(trigger,node,host);});
    trigger.addEventListener('pointerleave',deferClose);
    trigger.addEventListener('focus',()=>show(trigger,node,host));
    trigger.addEventListener('blur',deferClose);
    let previewOnTap=false;
    trigger.addEventListener('pointerdown',e=>{
      previewOnTap=e.pointerType==='touch'&&(active!==trigger||card.hidden);
    });
    trigger.addEventListener('click',e=>{
      const firstTap=previewOnTap&&e.detail>0;previewOnTap=false;
      if(!firstTap||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();e.stopPropagation();show(trigger,node,host);
    });
  }
  card.addEventListener('pointerenter',cancel);card.addEventListener('pointerleave',deferClose);
  card.addEventListener('focusin',cancel);card.addEventListener('focusout',deferClose);
  function outside(e){
    if(active&&!e.composedPath().includes(active)&&!e.composedPath().includes(card))close();
  }
  function escape(e){
    if(!active||e.key!=='Escape')return;
    if(e.composedPath().includes(card))active.focus();
    close();
  }
  const lifetime=new AbortController();
  const onActivate=lifecycle?.onActivate??(start=>start(lifetime.signal));
  onActivate(activationSignal=>{
    const signal=AbortSignal.any([activationSignal,lifetime.signal]);
    if(signal.aborted)return;
    enabled=true;
    document.addEventListener('pointerdown',outside,{capture:true,signal});
    document.addEventListener('keydown',escape,{signal});
    window.addEventListener('resize',position,{signal});
    window.addEventListener('scroll',position,{capture:true,signal});
    signal.addEventListener('abort',()=>{enabled=false;close()},{once:true});
  });
  return {bind,hover,leave:deferClose,close,dispose(){enabled=false;lifetime.abort();close()}};
}

export function iconButton(label,d,fn){
  const b=action('',fn);b.type='button';b.title=label;b.setAttribute('aria-label',label);
  const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  icon.setAttribute('aria-hidden','true');icon.setAttribute('viewBox','0 0 24 24');path.setAttribute('d',d);
  path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.8');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
  icon.append(path);b.append(icon);return b;
}
export const shufflePath='M3 6h2c5 0 6 12 12 12h4m-4-4 4 4-4 4M3 18h2c2 0 3.7-2.2 5.2-4.8M13.4 8.7C14.5 7.1 15.7 6 17 6h4m-4-4 4 4-4 4';
