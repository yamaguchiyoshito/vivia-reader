// 図鑑: every shelf page as a card on a white sheet, with the grid and the order adjustable.
// Ported from the vivia. project user script (the 図鑑 tab).
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {SORTS,WORDS,RATIOS,GRID_DEFAULTS,naturalOrder,sortRecords,gridSettings,gridStyle,thumbURL} from './model.js?v=zukan1';

const KEY='vivia-reader-zukan-v1',STEP=120;
const css=`
:host{display:block}
.zukan{box-sizing:border-box;width:100%;max-width:1184px;margin:0 auto 2rem;padding:16px var(--vv-padding,clamp(12px,2vw,26px)) 22px;background:#fff;color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui);--zk-ink:#263d30;--zk-subtle:#46614c}
.zukan *{box-sizing:border-box}
.zukan-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 14px;margin:0 0 10px}
.zukan-head h2{margin:0;font:500 20px/1.4 var(--vv-sans,system-ui)}
.zukan-head p{margin:0;font-size:12px;color:var(--zk-subtle);font-variant-numeric:tabular-nums}
.zukan-controls{display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;margin:0 0 14px;padding:8px 10px;border:1px solid var(--vv-rule);border-radius:7px;background:var(--vv-field);color:var(--zk-subtle);font:12px/1.5 var(--vv-sans,system-ui);accent-color:var(--vv-accent)}
.zukan-controls label{display:inline-flex;align-items:center;gap:6px;min-height:32px}
.zukan-controls :is(select,button){font:inherit;color:var(--zk-ink);background:#fff;border:1px solid var(--zk-subtle);border-radius:5px;padding:4px 8px;min-height:30px}
.zukan-controls button{cursor:pointer;white-space:nowrap}
.zukan-controls input[type=range]{width:110px}
.zukan-controls input:disabled{opacity:.45}
.zukan-controls output{min-width:40px;font-variant-numeric:tabular-nums}
.zukan-grid{display:grid;grid-template-columns:var(--columns);gap:var(--gap);margin:0;padding:0;list-style:none}
.zukan-card{display:grid;grid-template-columns:minmax(0,1fr);min-width:0}
.zukan-card::before{content:'';grid-area:1/1;align-self:start;width:100%;aspect-ratio:var(--ratio);pointer-events:none;visibility:hidden}
.zukan-card>a{grid-area:1/1;display:flex;flex-direction:column;min-width:0;padding:8px 9px 5px;border:1px solid var(--vv-rule);border-radius:4px;background:#fff;color:var(--zk-ink);text-decoration:none}
.zukan-card>a:hover{border-color:var(--zk-subtle)}
.zukan-card .title{display:block;font:600 16px/1.45 var(--vv-serif,serif);overflow-wrap:anywhere;text-decoration:underline;text-decoration-color:var(--vv-rule);text-underline-offset:3px}
.zukan-card a:hover .title{text-decoration-color:var(--vv-accent)}
.zukan-card :is(.figure,.description){flex:1;contain:size;min-height:0;overflow:hidden;margin-top:4px}
.zukan-card .figure img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}
.zukan-card .description{color:var(--zk-subtle);font:13px/1.55 var(--vv-sans,system-ui)}
.zukan :is(a,button,select,input):focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.zukan-more{height:1px}
@media(max-width:700px){.zukan-controls input[type=range]{width:84px}}
@media(pointer:coarse){.zukan-controls label,.zukan-controls :is(select,button){min-height:44px}}
@media(forced-colors:active){.zukan-card>a{border-color:CanvasText}}
`;

// records: see zukanRecords. reviewed: ids with a published trial-reading body.
export function mountZukan(panel,records,{signal,lifecycle,reviewed=new Set()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-zukan';host.setAttribute('aria-label','図鑑');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n};
  const style=el('style',css),wrap=el('section'),head=el('header'),total=el('p'),controls=el('div'),grid=el('ul'),more=el('div');
  wrap.className='zukan';head.className='zukan-head';controls.className='zukan-controls';grid.className='zukan-grid';more.className='zukan-more';
  controls.setAttribute('role','group');controls.setAttribute('aria-label','図鑑の表示設定');
  head.append(el('h2','図鑑'),total);wrap.append(head,controls,grid,more);root.replaceChildren(style,wrap);
  // The grid and the order are a display preference of this browser, kept in local storage.
  let settings;
  try{settings=gridSettings(JSON.parse(view.localStorage.getItem(KEY)))}catch{settings=gridSettings(null)}
  const save=()=>{try{view.localStorage.setItem(KEY,JSON.stringify(settings))}catch{}};
  const direction=()=>settings.order||naturalOrder(settings.sort);

  function select(key,options){
    const s=el('select');s.dataset.key=key;
    for(const [value,label] of options){const o=el('option',label);o.value=value;s.append(o)}
    return s;
  }
  function range(key,min,max){
    const input=el('input'),value=el('output');
    input.type='range';input.min=String(min);input.max=String(max);input.step='1';input.dataset.key=key;value.dataset.value=key;
    return [input,value];
  }
  const label=(text,...nodes)=>{const l=el('label',text);l.append(...nodes);return l};
  const order=el('button'),reset=el('button','初期化');order.type=reset.type='button';
  controls.append(
    label('並べ替え',select('sort',SORTS)),label('並び順',order),
    label('列数',select('columns',[['auto','自動'],...Array.from({length:11},(_,i)=>[String(i+2),(i+2)+'列'])])),
    label('サイズ',...range('size',100,400)),label('縦横比',select('ratio',RATIOS)),label('間隔',...range('gap',2,32)),reset);

  function sync(){
    for(const input of controls.querySelectorAll('[data-key]'))input.value=String(settings[input.dataset.key]);
    for(const value of controls.querySelectorAll('[data-value]'))value.textContent=settings[value.dataset.value]+'px';
    controls.querySelector('[data-key="size"]').disabled=settings.columns!=='auto';
    const asc=direction()==='asc';
    order.textContent=(asc?'昇順':'降順')+'（'+WORDS[settings.sort][asc?0:1]+'）';
    order.title='クリックで'+(asc?'降順':'昇順')+'に切り替え';
    const shape=gridStyle(settings);
    grid.style.setProperty('--columns',shape.columns);grid.style.setProperty('--ratio',shape.ratio);grid.style.setProperty('--gap',shape.gap);
  }
  // A reviewed article opens in 試読; every other page opens its public source in a new tab.
  function card(p){
    const li=el('li'),a=el('a'),title=el('span',p.title);
    li.className='zukan-card';title.className='title';a.append(title);
    if(reviewed.has(p.id))a.href='#shidoku/'+p.id;
    else{a.href=sourceURL(p.title);a.target='_blank';a.rel='noopener';title.append(' ↗')}
    const describe=()=>{if(!p.excerpt)return;const d=el('span',p.excerpt);d.className='description';a.append(d)};
    if(p.image){
      const box=el('span'),img=el('img');
      box.className='figure';img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
      img.onerror=()=>{box.remove();describe()};img.src=thumbURL(p.image);box.append(img);a.append(box);
    }else describe();
    li.append(a);return li;
  }
  // Cards are added 120 at a time as the end of the grid approaches the viewport.
  let items=[],shown=0,watch=null;
  function next(){
    const frag=doc.createDocumentFragment();
    for(const p of items.slice(shown,shown+STEP))frag.append(card(p));
    shown=Math.min(items.length,shown+STEP);grid.append(frag);
    if(shown>=items.length){watch?.disconnect();watch=null}
  }
  function render(){
    items=sortRecords(records,settings.sort,direction());shown=0;grid.replaceChildren();
    total.textContent=records.length+'ページ · '+SORTS.find(([key])=>key===settings.sort)[1]+'・'+WORDS[settings.sort][direction()==='asc'?0:1];
    next();observe();
  }
  function observe(){
    watch?.disconnect();watch=null;
    if(shown>=items.length||!activeSignal||activeSignal.aborted)return;
    watch=new view.IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))next()},{rootMargin:'1200px 0px'});
    watch.observe(more);
  }
  controls.addEventListener('input',event=>{
    const key=event.target.dataset?.key;if(!key)return;
    const before=settings.sort;
    settings=gridSettings({...settings,[key]:event.target.value,...(key==='sort'?{order:''}:{})});
    save();sync();if(settings.sort!==before)render();
  },{signal});
  order.addEventListener('click',()=>{
    const nextOrder=direction()==='asc'?'desc':'asc';
    settings={...settings,order:nextOrder===naturalOrder(settings.sort)?'':nextOrder};save();sync();render();
  },{signal});
  reset.addEventListener('click',()=>{
    const resort=settings.sort!==GRID_DEFAULTS.sort||settings.order!=='';
    settings=gridSettings(null);save();sync();if(resort)render();
  },{signal});
  let activeSignal=null;
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  sync();render();
  onActivate(live=>{
    activeSignal=live;observe();
    live?.addEventListener('abort',()=>{watch?.disconnect();watch=null},{once:true});
  });
}
