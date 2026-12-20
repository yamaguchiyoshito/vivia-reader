// 堆層: every shelf page as a layer of the day it was written, newest on top.
// Ported from the vivia. project script (scrapbox.io/vivia/custom-scripts, strata.js).
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {bindFullscreen} from '../../runtime/fullscreen/index.js?v=r04d2b2';
import {SECTION,MINERALS,hashKey,textureModel,traceIndex,createTitlePicker,stratumDepth,sectionHeight,seamStrength,groupStrata,anchorPlan} from './model.js?v=strata1';

const svgNS='http://www.w3.org/2000/svg';
const scales=[[SECTION,'広域','断面'],[90,'標準','90分'],[15,'細部','15分']];
const key=p=>p.id||p.title;
// Page memory only: the scale and the selected page survive a tab change, not a reload.
const memory={scale:SECTION,focus:null,titles:true};

function applyLight(svg,target){
  if(!svg)return;
  for(const path of svg.querySelectorAll('[data-dest]')){
    const on=!!target&&path.dataset.dest===target;
    path.classList.toggle('sf-lit',on);
    if(on){
      const x=Number(path.dataset.lane);
      if(path.dataset.source!=null){
        const d=path.dataset.normal||(path.dataset.normal=path.getAttribute('d'));
        path.setAttribute('d',d.replace(/^M[^ ]+/,'M'+(x-10)));
      }
      path.setAttribute('transform','translate('+(379-x)+' 0)');
    }else{
      if(path.dataset.normal){path.setAttribute('d',path.dataset.normal);delete path.dataset.normal}
      path.removeAttribute('transform');
    }
  }
}
function texturePaths(svg,g,model){
  const H=sectionHeight(g.pages.length),N=g.pages.length,frag=document.createDocumentFragment();
  svg.setAttribute('viewBox','0 0 500 '+H);
  const round=n=>Math.round(n*1000)/1000,y=i=>round((N-i-.5)*H/N);
  const add=(kind,d,i,dst,lane)=>{
    const p=document.createElementNS(svgNS,'path');p.setAttribute('class','sf-'+kind);
    p.setAttribute('d',d);p.setAttribute('vector-effect','non-scaling-stroke');
    if(i!=null)p.dataset.source=String(i);
    if(dst!=null){p.dataset.dest=dst;p.dataset.lane=String(lane)}
    frag.append(p);
  };
  for(const i of model.grains){const x=8+hashKey(key(g.pages[i]))%3*6;add('grain','M'+x+' '+y(i)+'h5',i)}
  for(const i of model.lines)add('line','M39 '+y(i)+'h54',i);
  const groups=[...model.targets].sort(([a],[b])=>a<b?-1:a>b?1:0);
  groups.forEach(([dst,indices],j)=>{
    const slot=53/groups.length,x=round(392+slot*(j+.75)),w=round(Math.min(5.5,slot*.58));
    for(const i of indices)add('vein','M'+round(x-w)+' '+y(i)+'H'+x,i,dst,x);
    if(indices.length>1)add('trunk','M'+x+' '+y(indices.at(-1))+'V'+y(indices[0]),null,dst,x);
  });
  svg.replaceChildren(frag);
}
function align(port,content,node,y){
  content.style.paddingTop=content.style.paddingBottom=content.style.top='0px';
  port.scrollTop=0;
  const top=node.getBoundingClientRect().top;
  const offset=top-port.getBoundingClientRect().top;
  const delta=y==null?Math.max(0,offset-port.clientHeight/3):top-y;
  const plan=anchorPlan(delta,content.offsetHeight-port.clientHeight);
  content.style.paddingTop=plan.before+'px';
  content.style.paddingBottom=Math.ceil(plan.after+1)+'px';
  content.style.top=plan.fraction+'px';
  port.scrollTop=plan.scroll;
}

const css=`
:host{display:block}
.strata{box-sizing:border-box;width:100%;max-width:1180px;margin:0 auto 2rem;padding:12px var(--vv-padding,clamp(12px,2vw,26px)) 20px;background:var(--vv-paper);color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui);overflow-anchor:none;font-variant-numeric:tabular-nums}
.strata *{box-sizing:border-box}
.strata a{color:inherit}
.strata button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--vv-rule);background:none;border-radius:5px}
.strata :is(a,button):focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.strata-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 14px;margin:0 0 10px}
.strata-head h2{margin:0;font:500 20px/1.4 var(--vv-sans,system-ui)}
.strata-head p{margin:0;font-size:12px;color:var(--vv-subtle)}
.strata .strata-full{margin-left:auto;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;color:var(--vv-subtle);align-self:center}
.strata .strata-full:hover{background:var(--vv-field)}
.strata-full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.strata-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--vv-paper);overflow:hidden;overscroll-behavior:contain}
.strata-expanded::backdrop{background:var(--vv-paper)}
.strata.big{display:flex;flex-direction:column;width:100%;max-width:none;height:100dvh;margin:0;overflow:hidden;padding:max(12px,env(safe-area-inset-top)) max(var(--vv-padding,clamp(12px,2vw,26px)),env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(var(--vv-padding,clamp(12px,2vw,26px)),env(safe-area-inset-left))}
.strata.big .strata-grid{flex:1;height:auto;min-height:0}
.strata-tools,.strata-choices,.strata-meta{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap}
.strata-tools{margin-bottom:12px}
.strata-drift{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--vv-subtle);min-height:32px}
.strata-drift[hidden]{display:none}
.strata-drift input{accent-color:var(--vv-accent);margin:0}
.strata small,.strata-gap,.strata-day,.strata-meta{font-size:12px;color:var(--vv-subtle)}
.strata-choices{gap:0;flex-wrap:nowrap;max-width:100%;padding:3px;border:1px solid var(--vv-rule);border-radius:7px}
.strata-choices button{border:none;min-width:0;padding:6px 12px}
.strata-choices span{margin-left:6px;font-size:12px}
.strata-choices [aria-pressed=true]{color:var(--vv-paper);background:var(--vv-accent)}
.strata-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(14px,2.5vw,32px);height:clamp(300px,62svh,880px)}
.strata-port{min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;scrollbar-gutter:stable;scroll-behavior:auto;overflow-anchor:none}
.strata-content{position:relative;display:flow-root;isolation:isolate;margin:0;padding:0;list-style:none}
.strata-detail{display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--vv-rule);padding-left:18px}
.strata-detail .strata-port{flex:1}
.strata-detail header{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 12px;padding-bottom:7px;border-bottom:1px solid var(--vv-rule)}
.strata h3{font:600 17px/1.6 var(--vv-serif,serif);margin:0}
.strata-bed{position:relative;display:flex;flex-direction:column;justify-content:center;padding:9px 13px;min-height:var(--thickness)}
.strata-stripes{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none}
.strata-stripe{flex-basis:0;min-height:0;transform-origin:top;position:relative;z-index:-1;background:radial-gradient(140% 90% at 18% 130%,color-mix(in srgb,var(--mineral) 20%,transparent) 90%,transparent 91%),radial-gradient(90% 60% at 80% 105%,color-mix(in srgb,var(--mineral) 17%,transparent) 98%,transparent 100%),color-mix(in srgb,var(--mineral) 21%,var(--vv-paper))}
.strata .strata-select{position:absolute;inset:0;border:0;background:none;border-radius:0;width:100%}
.strata .strata-select:hover{background:color-mix(in srgb,var(--vv-accent) 7%,transparent)}
.strata-select[aria-pressed=true]{box-shadow:inset 4px 0 var(--vv-accent)}
.strata-meta{justify-content:space-between;gap:0 8px}
.strata-name{display:flex;align-items:baseline;gap:6px;margin-top:3px;font:500 16px/1.45 var(--vv-serif,serif)}
.strata-name a,.strata-row a{position:relative;overflow-wrap:anywhere;min-width:0}
.strata .strata-pin{position:relative;padding:2px 0;border:0;background:none;font:13px/1.55 var(--vv-sans,system-ui);color:var(--vv-accent);flex:none;width:24px}
.strata .strata-pin:hover{background:var(--vv-field)}
.strata .strata-row .strata-pin{width:70px;text-align:left;padding:7px 2px;font-variant-numeric:tabular-nums}
.strata-pin[aria-pressed=true]::before{content:'◆ '}
.strata-pin[aria-pressed=false]::before{content:'◇ '}
.strata-gap{display:flex;align-items:center;padding-left:13px;gap:8px}
.strata-gap::before{content:'';height:15px;border-left:1px dashed var(--vv-subtle)}
.strata-row{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;gap:4px;border-top:1px solid var(--vv-rule);padding:3px 6px}
.strata-row:has([aria-pressed=true]){background:var(--vv-field);box-shadow:inset 3px 0 var(--vv-accent)}
.strata-day{padding:6px}
.strata{--axis:68px}
.strata-stack{position:relative;margin-left:var(--axis)}
.strata-axis-mark{position:absolute;left:calc(0px - var(--axis));width:var(--axis);pointer-events:none;display:flex;justify-content:flex-end;align-items:flex-start;gap:5px;padding-right:2px;color:var(--vv-subtle);z-index:2}
.strata-axis-mark::after{content:'';width:7px;flex:none;border-top:1px solid var(--vv-rule)}
.strata-axis-mark time{font:12px/1.2 var(--vv-sans,system-ui);font-variant-numeric:tabular-nums;text-align:right;transform:translateY(-1px);white-space:nowrap}
.strata-axis-mark small{display:block;font:10px/1.25 var(--vv-sans,system-ui);color:var(--vv-subtle)}
.strata-axis-mark.skip time{visibility:hidden}
.strata .strata-section-bed{padding:0;display:block;min-height:0;height:var(--height)}
.strata-section-bed .strata-select{z-index:1}
.strata-section-bed .strata-meta{position:absolute;right:7px;top:50%;transform:translateY(-50%);pointer-events:none;z-index:2;color:var(--vv-ink);font-size:11px}
.strata-section-bed .strata-labels{position:absolute;z-index:2;left:13px;right:28%;top:clamp(14px,var(--pos,50%),calc(100% - 14px));transform:translateY(-50%);pointer-events:none}
.strata-section-bed .strata-name{margin:0;white-space:nowrap;align-items:center}
.strata-section-bed .strata-name a{display:block;pointer-events:auto;overflow:hidden;text-overflow:ellipsis;background:transparent;border-radius:2px}
.strata-section-bed .strata-name .strata-pin{pointer-events:auto}
.strata-section-bed .strata-stripe{background:linear-gradient(90deg,color-mix(in srgb,var(--mineral) 29%,var(--vv-paper)),color-mix(in srgb,var(--mineral) 19%,var(--vv-paper)) 78%,color-mix(in srgb,var(--mineral) 26%,var(--vv-paper)))}
.strata-section-bed::after{content:'';position:absolute;top:0;left:0;right:0;border-top:1px solid color-mix(in srgb,var(--vv-paper) 55%,transparent);pointer-events:none}
.strata-labels{padding-inline-start:clamp(8px,1.5vw,22px)}
.strata-section-bed .strata-select[aria-pressed=true]{box-shadow:none}
.strata-section-bed:has(.strata-select[aria-pressed=true]) .strata-labels:before{content:'';position:absolute;left:-13px;top:50%;transform:translateY(-50%);width:2px;height:14px;background:var(--vv-ink)}
.strata-fabric{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none;color:color-mix(in srgb,var(--vv-ink) 73%,var(--vv-accent));z-index:0}
.strata-fabric :is(.sf-grain,.sf-line,.sf-vein,.sf-trunk){fill:none;stroke:currentColor;stroke-linecap:butt}
.strata-fabric .sf-grain{stroke-width:1.6;opacity:.66}
.strata-fabric .sf-line{stroke-width:.9;opacity:.55}
.strata-fabric :is(.sf-vein,.sf-trunk){stroke-width:1px;opacity:.62}
.strata{--sf-foil:color-mix(in srgb,#ab792e 65%,var(--vv-ink))}
.strata-fabric .sf-lit{stroke:var(--sf-foil);stroke-width:2.3;opacity:1}
.strata-fabric .sf-trunk.sf-lit{stroke-width:1.1}
.strata .strata-section-bed a.strata-float{position:absolute;z-index:3;left:clamp(54px,6vw,83px);max-width:calc(72% - clamp(54px,6vw,83px));top:var(--depth);transform:translateY(-50%);display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:400 15px/1.42 var(--vv-serif,serif);color:color-mix(in srgb,var(--vv-ink) 72%,var(--vv-paper));background:transparent;text-decoration:none;padding:0;margin:0}
.strata .strata-float:is(:hover,:focus-visible){text-decoration:underline;text-underline-offset:3px}
.strata-seam{height:2px;background:color-mix(in srgb,var(--vv-ink) var(--strength),var(--vv-paper));position:relative}
@media(prefers-reduced-motion:reduce){.strata .strata-float,.strata-drift{display:none}}
@media(max-width:700px){
  .strata{--axis:44px}.strata-axis-mark{gap:2px}.strata-axis-mark time{font-size:11px}
  .strata-head p{order:3;flex-basis:100%}
  .strata-grid{grid-template-columns:1fr;grid-template-rows:1fr 1fr;gap:12px;height:max(340px,61svh)}
  .strata-detail{padding:0;border:0}.strata-tools{gap:5px}.strata-choices{width:100%}
  .strata-choices button{flex:1;padding:4px 1px}.strata-choices span{display:block;margin:0}
}
@media(pointer:coarse){
  .strata .strata-section-bed{height:calc(var(--height) + 14px)}
  .strata-choices button,.strata .strata-pin,.strata-drift{min-height:44px}.strata .strata-name .strata-pin{width:44px}
}
@media(forced-colors:active){
  .strata-fabric .sf-lit{stroke:Highlight}.strata .strata-section-bed a.strata-float{color:LinkText}
  .strata-seam{background:CanvasText}.strata-axis-mark::after{border-color:CanvasText}
  .strata [aria-pressed=true]{outline:2px solid Highlight;outline-offset:-2px}
}
`;

// records: [{id,title,created,links,facts}] (see strataRecords). reviewed: ids with a published trial-reading body.
export function mountStrata(panel,records,{signal,lifecycle,reviewed=new Set()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-strata';host.setAttribute('aria-label','堆層');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const style=doc.createElement('style');style.textContent=css;
  function el(tag,text){const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n}
  function make(tag,cls,txt){
    const n=el(tag,txt);n.className=cls;
    if(tag==='button')n.type='button';
    return n;
  }
  // A reviewed article opens in 試読; every other page opens its public source.
  function articleLink(p){
    const a=el('a',p.title);
    if(reviewed.has(p.id))a.href='#shidoku/'+p.id;
    else{a.href=sourceURL(p.title);a.target='_blank';a.rel='noopener';a.append(' ↗')}
    return a;
  }
  const date=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'});
  const clock=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function interval(s){
    const n=Math.floor(s/60),d=Math.floor(n/1440),h=Math.floor(n%1440/60),m=n%60;
    return [d&&d+'日',h&&h+'時間',m&&m+'分'].filter(Boolean).join('')||'1分未満';
  }
  const {pages,groups,owners,missing}=groupStrata(records);
  const wrap=make('section','strata'),top=make('header','strata-head'),total=el('p');
  // Full screen moves the mounted view (native Fullscreen API first, viewport dialog otherwise).
  const expanded=make('dialog','strata-expanded'),full=make('button','strata-full');
  expanded.setAttribute('aria-label','堆層の全画面表示');
  top.append(el('h2','堆層'),total,full);wrap.append(top);
  root.replaceChildren(style,wrap,expanded);
  const summary=(n,isSection=false)=>{total.textContent=(isSection?'断面 · 標準':'')+n+'層 · '+pages.length+'ページ · 作成日時順（日本時間）'+(missing?' · 作成日時不明 '+missing+'件':'')};
  if(!pages.length){summary(0);wrap.append(el('p','作成日時のあるページがありません。'));return}

  let scale=groups.has(memory.scale)?memory.scale:SECTION;
  let focus=pages.find(p=>key(p)===memory.focus)||groups.get(scale)[0].pages[0];
  const tools=make('div','strata-tools'),choices=make('div','strata-choices');
  choices.setAttribute('role','group');choices.setAttribute('aria-label','堆層の表示スケール');
  tools.append(el('small','表示スケール'),choices);
  // The drifting titles are ambience (VDS-MOT-002): they can be stopped here and stay stopped.
  const drift=make('label','strata-drift'),driftBox=el('input');
  driftBox.type='checkbox';driftBox.checked=memory.titles;drift.append(driftBox,'題名を浮かべる');tools.append(drift);
  driftBox.onchange=()=>{memory.titles=driftBox.checked;if(memory.titles)startTitles();else endTitles()};
  const grid=make('div','strata-grid'),left=make('div','strata-port'),beds=make('div','strata-content');
  const detail=make('section','strata-detail'),head=el('header'),heading=el('h3'),right=make('div','strata-port'),rows=make('ol','strata-content');
  detail.id='vivia-strata-selection';heading.setAttribute('aria-live','polite');
  head.append(heading,el('small','◇ 時刻で記事を選択'));
  right.append(rows);left.append(beds);detail.append(head,right);
  grid.append(left,detail);wrap.append(tools,grid);
  const controls=new Map(),bedsByGroup=new Map(),stripes=new Map(),names=new Map(),items=new Map();
  const reduce=view.matchMedia('(prefers-reduced-motion: reduce)');
  const active=()=>owners.get(focus)[scale];
  const day=p=>date.format(p.created*1000),time=p=>clock.format(p.created*1000);
  const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
  const rect=n=>n.getBoundingClientRect();
  const visible=(a,b)=>a.bottom>b.top&&a.top<b.bottom;
  const fact=p=>p.facts;
  const catalog=traceIndex(records,pages,owners);
  const pickTitle=createTitlePicker();
  let foil=null,floatSession=null,activation=null;
  // One unambiguous shared reference retains its common gold mark. It never
  // causes another article title to appear, and the random title never changes it.
  function updateFoil(){
    const shared=[...(catalog.links.get(focus.id)||[])].filter(id=>(catalog.byTarget.get(id)?.sources.length||0)>1);
    foil=shared.length===1?shared[0]:null;
    for(const {svg} of bedsByGroup.values())if(svg)applyLight(svg,foil);
  }
  function endTitles(){floatSession?.close();floatSession=null}
  // Up to three titles surface in the visible beds, one change every two seconds. Decorative:
  // they stop with reduced motion, a hidden page, an offscreen view or a suspended tab.
  function startTitles(){
    if(floatSession||!memory.titles||!activation||activation.aborted||scale!==SECTION)return;
    const ac=new AbortController(),opts={passive:true,signal:ac.signal};
    const here=new Set(),byNode=new WeakMap(),slots=Array(3).fill(null);
    const beatMs=2000,fadeMs=550;
    let timer=0,turn=0,viewport=false;
    const runnable=()=>!ac.signal.aborted&&!reduce.matches&&!doc.hidden&&viewport&&wrap.isConnected&&lifecycle?.active!==false;
    function stopFX(s){if(s?.fx){s.fx.onfinish=null;s.fx.cancel();s.fx=null}}
    function clearSlot(i){const s=slots[i];if(!s)return;slots[i]=null;stopFX(s);s.link.remove()}
    function cancel(){clearTimeout(timer);timer=0;turn=0;slots.forEach((_,i)=>clearSlot(i))}
    function arm(ms){
      if(timer||!runnable())return;
      timer=setTimeout(()=>{
        timer=0;if(!runnable())return;renew(turn);
        if(slots.some(Boolean)){turn=(turn+1)%slots.length;arm(beatMs)}else turn=0;
      },ms);
    }
    function reset(){cancel();arm(850)}
    function candidate(i){
      const l=rect(left),top=Math.max(l.top,0),bottom=Math.min(l.bottom,view.innerHeight);
      if(bottom-top<24)return null;
      const anchor=names.get(focus)?.lastElementChild,occupied=[];
      if(anchor)occupied.push(rect(anchor));
      slots.forEach((s,j)=>{if(s&&j!==i)occupied.push(rect(s.link))});
      const pool=new Map();
      for(const g of here){
        const item=bedsByGroup.get(g);if(!item)continue;
        const r=rect(item.bed);if(r.bottom<=top||r.top>=bottom)continue;
        const n=g.pages.length,options=g.pages.filter((p,j)=>{
          const y=r.top+r.height*stratumDepth(n,j);
          return p!==focus&&!slots.some(s=>s?.p===p)&&y>=top+12&&y<=bottom-12&&occupied.every(b=>y+14<b.top||y-14>b.bottom);
        });
        if(options.length)pool.set(g,options);
      }
      return pickTitle(pool);
    }
    function display(i,[g,p]){
      const link=articleLink(p);link.classList.add('strata-float');link.title=p.title;
      link.style.setProperty('--depth',(stratumDepth(g.pages.length,g.pages.indexOf(p))*100)+'%');
      bedsByGroup.get(g).bed.append(link);
      const s=slots[i]={p,link,fx:null,leaving:false};
      const hold=()=>{if(slots[i]===s){stopFX(s);s.leaving=false}};
      link.addEventListener('pointerenter',hold);link.addEventListener('focus',hold);
      if(!link.matches(':hover,:focus'))s.fx=link.animate([{opacity:0},{opacity:1}],{duration:fadeMs,easing:'ease-out'});
    }
    function renew(i){
      const s=slots[i];if(slots.some(v=>v?.leaving)||s?.link.matches(':hover,:focus'))return;
      const hit=candidate(i);if(!hit)return;
      if(!s){display(i,hit);return}
      stopFX(s);s.leaving=true;
      const fx=s.fx=s.link.animate([{opacity:1},{opacity:0}],{duration:fadeMs,easing:'ease-in',fill:'forwards'});
      fx.onfinish=()=>{
        if(slots[i]!==s||s.fx!==fx||!runnable())return;
        if(s.link.matches(':hover,:focus')){stopFX(s);s.leaving=false;return}
        clearSlot(i);display(i,hit);
      };
    }
    const viewIO=new view.IntersectionObserver(([entry])=>{viewport=entry.isIntersecting;reset()});
    const bedIO=new view.IntersectionObserver(entries=>{
      for(const e of entries){const g=byNode.get(e.target);if(e.isIntersecting)here.add(g);else here.delete(g)}
      if(!slots.some(Boolean)&&!timer)arm(850);
    },{root:left});
    viewIO.observe(left);
    for(const [g,{bed}] of bedsByGroup){byNode.set(bed,g);bedIO.observe(bed)}
    wrap.addEventListener('scroll',reset,{...opts,capture:true});
    view.addEventListener('scroll',reset,opts);view.addEventListener('resize',reset,opts);
    doc.addEventListener('visibilitychange',reset,opts);reduce.addEventListener('change',reset,opts);
    floatSession={reset,close(){ac.abort();viewIO.disconnect();bedIO.disconnect();cancel()}};
  }
  function holdOuterScroll(){
    const outer=doc.scrollingElement;
    if(!outer||!outer.scrollTop){wrap.style.minHeight='';return}
    const room=Math.max(0,outer.scrollHeight-outer.scrollTop-outer.clientHeight);
    wrap.style.minHeight=Math.ceil(Math.max(0,rect(wrap).height-room))+'px';
  }
  // Texture is decorative: image pages as grains, runs of three or more one-sentence pages as
  // lines, links as veins. A page whose facts are not published yet has veins only.
  function drawFabric(){
    for(const [g,{svg}] of bedsByGroup){
      if(!svg)continue;
      texturePaths(svg,g,textureModel(g.pages,fact,catalog.links));
      svg.dataset.known=String(g.pages.reduce((n,p)=>n+Number(!!fact(p)),0));svg.dataset.total=String(g.pages.length);
    }
    if(foil)for(const {svg} of bedsByGroup.values())applyLight(svg,foil);
  }
  function remember(){memory.scale=scale;memory.focus=key(focus)}
  // Interrupt an in-flight zoom from the actual interpolated band positions.
  let effects=[];
  function stop(){for(const a of effects)a.cancel();effects=[]}
  function motionChanged(){if(reduce.matches)stop()}
  reduce.addEventListener('change',motionChanged,{signal});
  signal?.addEventListener('abort',()=>{endTitles();stop()},{once:true});
  function pin(p,isRow){
    const b=make('button','strata-pin',isRow?time(p):'');
    press(b,p===focus);b.setAttribute('aria-label',p.title+'を選択');
    b.title='この位置を基準にする';
    b.onclick=()=>choose(p,isRow?'row':'name');
    return b;
  }
  function labels(g){
    const {button,box}=bedsByGroup.get(g),selected=g===active();
    press(button,selected);
    const list=scale===15?g.pages:selected?[focus]:scale===90?[g.pages[0]]:[];
    if(scale===SECTION&&selected){
      const i=g.pages.indexOf(focus);
      box.style.setProperty('--pos',(100*(g.pages.length-i-.5)/g.pages.length)+'%');
    }
    for(const p of g.pages)names.delete(p);
    box.replaceChildren();
    for(const p of list){
      const label=make('div','strata-name');
      label.append(pin(p,false),articleLink(p));box.append(label);names.set(p,label);
    }
  }
  function draw(){
    endTitles();bedsByGroup.clear();names.clear();
    const layers=groups.get(scale),wide=scale===SECTION,stack=make('div','strata-stack'),ticks=[];
    let lastDay='',lastYear='';
    summary(layers.length,wide);
    for(const [m,b] of controls)press(b,m===scale);
    drift.hidden=!wide;
    layers.forEach((g,i)=>{
      const first=g.pages[0],last=g.pages.at(-1),bed=make('div',wide?'strata-bed strata-section-bed':'strata-bed');
      const bg=make('div','strata-stripes'),meta=make('div','strata-meta'),box=make('div','strata-labels');
      const b=make('button','strata-select'),older=layers[i+1];
      const gap=older?first.created-older.pages.at(-1).created:null;
      const when=day(first)+' '+time(first)+(first===last?'':' – '+(day(first)===day(last)?'':day(last)+' ')+time(last));
      const desc=when+' · '+g.pages.length+'件'+(gap==null?'':' · 前の層から '+interval(gap));
      b.setAttribute('aria-controls',detail.id);b.title=desc;
      b.setAttribute('aria-label',desc+'の層を選択');
      b.onclick=()=>choose(g===active()?focus:first,'bed');
      if(!wide)meta.append(el('span',when));
      meta.append(el('span',g.pages.length+'件'));
      bg.setAttribute('aria-hidden','true');
      for(const band of g.bands.slice().reverse()){
        let n=stripes.get(band);
        if(!n){n=make('div','strata-stripe');n.style.setProperty('--mineral',band.color);stripes.set(band,n)}
        n.style.flexGrow=String(wide?band.pages.length:1+Math.log2(band.pages.length));
        bg.append(n);
      }
      bed.style.setProperty(wide?'--height':'--thickness',(wide?sectionHeight(g.pages.length):Math.round(44+12*Math.log2(g.pages.length)))+'px');
      let svg=null;
      bed.append(bg);
      if(wide){
        svg=doc.createElementNS(svgNS,'svg');svg.classList.add('strata-fabric');
        svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.setAttribute('preserveAspectRatio','none');bed.append(svg);
      }
      bed.append(b,meta,box);bedsByGroup.set(g,{bed,button:b,box,svg});labels(g);stack.append(bed);
      // The date axis does not cut a session, even if it crosses midnight.
      const samples=wide?g.pages:[first];
      for(let j=samples.length-1;j>=0;j--){
        const p=samples[j],d=day(p);
        if(d===lastDay)continue;lastDay=d;
        const tick=make('div','strata-axis-mark'),stamp=make('time','',d.slice(5));
        stamp.dateTime=d.replaceAll('/','-');stamp.setAttribute('aria-label',d);
        tick.style.top=(100*(samples.length-1-j)/samples.length)+'%';
        if(lastYear!==d.slice(0,4)){lastYear=d.slice(0,4);stamp.append(el('small',lastYear))}
        tick.append(stamp);bed.append(tick);ticks.push(tick);
      }
      if(older){
        if(wide){
          const seam=make('div','strata-seam');seam.style.setProperty('--strength',(seamStrength(gap)*100).toFixed(3)+'%');
          seam.title='作成間隔 '+interval(gap);seam.setAttribute('role','img');seam.setAttribute('aria-label',seam.title);
          stack.append(seam);
        }else{
          const space=make('div','strata-gap','作成間隔 '+interval(gap));
          space.style.minHeight=Math.round(22+7*Math.log2(gap/(60*scale)))+'px';stack.append(space);
        }
      }
    });
    beds.replaceChildren(stack);
    if(wide){updateFoil();drawFabric();startTitles()}
    const bounds=ticks.map(t=>rect(t.firstElementChild));let end=-Infinity;
    ticks.forEach((t,i)=>{if(bounds[i].top<end+2)t.classList.add('skip');else end=bounds[i].bottom});
  }
  function drawRows(){
    const wide=scale===SECTION,g=active(),listed=wide?pages:g.pages,frag=doc.createDocumentFragment();
    items.clear();heading.textContent=(wide?'断面の記事 · ':'選択した層 · ')+listed.length+'件';
    let prior='';
    for(const p of listed){
      const d=day(p);
      if(d!==prior){const sep=make('li','strata-day',d);sep.setAttribute('role','presentation');frag.append(sep);prior=d}
      const row=make('li','strata-row');row.append(pin(p,true),articleLink(p));
      items.set(p,row);frag.append(row);
    }
    rows.replaceChildren(frag);
  }
  const leftAnchor=()=>names.get(focus).lastElementChild;
  const rightAnchor=()=>items.get(focus).lastElementChild;
  function choose(p,from){
    stop();
    const old=active(),g=owners.get(p)[scale],oldFocus=focus;
    const ref=names.get(p)||names.get(oldFocus);
    const y=from==='bed'?rect(bedsByGroup.get(g).bed).top:rect(ref.lastElementChild).top;
    focus=p;remember();
    if(g!==old)labels(old);
    labels(g);
    floatSession?.reset();
    if(g===old||scale===SECTION){
      press(items.get(oldFocus).firstElementChild,false);
      press(items.get(p).firstElementChild,true);
    }else drawRows();
    if(scale===SECTION)updateFoil();
    if(from==='bed')align(left,beds,bedsByGroup.get(g).bed,y);
    else align(left,beds,leftAnchor(),from==='row'&&!visible(rect(leftAnchor()),rect(left))?null:y);
    if(from!=='row'&&(old!==g||!visible(rect(rightAnchor()),rect(right))))align(right,rows,rightAnchor(),null);
    if(from==='name')names.get(p).firstElementChild.focus({preventScroll:true});
  }
  function zoom(m){
    if(m===scale)return;
    const keep=(port,n)=>visible(rect(n),rect(port))?rect(n).top:null;
    const y=keep(left,leftAnchor()),r=keep(right,rightAnchor());
    const move=!reduce.matches&&typeof beds.animate==='function';
    const old=move?Array.from(stripes.values(),n=>[n,rect(n)]):[];
    holdOuterScroll();stop();scale=m;remember();draw();drawRows();
    align(left,beds,leftAnchor(),y);align(right,rows,rightAnchor(),r);
    if(!move)return;
    const pane=rect(left),tasks=[];
    for(const [n,a] of old){
      const b=rect(n);
      if(!b.height||Math.max(a.bottom,b.bottom)<pane.top||Math.min(a.top,b.top)>pane.bottom)continue;
      tasks.push([n,[{transform:'translateY('+(a.top-b.top)+'px) scaleY('+(a.height/b.height)+')'},{transform:'none'}]]);
    }
    // Keep the selected text still while the other labels settle over the moving bands.
    const fixed=names.get(focus);
    for(const n of beds.querySelectorAll('.strata-meta,.strata-gap,.strata-name,.strata-axis-mark,.strata-seam')){
      if(n!==fixed&&visible(rect(n),pane))tasks.push([n,[{opacity:0},{opacity:0,offset:.36},{opacity:1}]]);
    }
    for(const [n,frames] of tasks)effects.push(n.animate(frames,{duration:340,easing:'cubic-bezier(.24,.68,.28,1)'}));
  }
  for(const [m,label,unit] of scales){
    const b=make('button','',label);b.append(el('span',unit));
    b.title=m===SECTION?'標準90分の層を一続きの断面に表示':'前の記事から'+unit+'以上空くと層を分ける';
    b.onclick=()=>zoom(m);controls.set(m,b);choices.append(b);
  }
  remember();draw();drawRows();
  // The same layers, list, scale and selection in a larger frame: only the anchors are placed again.
  bindFullscreen({scene:wrap,root,expanded,button:full,signal,lifecycle,doc,onChange(){
    if(!rect(left).height)return;
    stop();align(left,beds,leftAnchor(),null);align(right,rows,rightAnchor(),null);floatSession?.reset();
  }});
  // The panel must be laid out before the anchors can be placed; a hidden panel has no geometry.
  const place=()=>{align(left,beds,leftAnchor(),null);align(right,rows,rightAnchor(),null)};
  let placed=false;
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  onActivate(live=>{
    activation=live;
    if(!placed&&rect(left).height){placed=true;place()}
    startTitles();
    live?.addEventListener('abort',()=>{endTitles();stop()},{once:true});
  });
}
