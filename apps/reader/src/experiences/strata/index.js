// 堆層: what today's thinking stands on. Every shelf page lies in the layer of the sitting it was written in,
// newest on top; a layer is darker the more later sittings link back into it, and the thoughts used again
// most often show their titles where they were written and where they returned.
// Ported from the vivia. project script (scrapbox.io/vivia/custom-scripts, strata.js).
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {bindFullscreen} from '../../runtime/fullscreen/index.js?v=r04d2b2';
import {SECTION,SEAM,gapHeight,standing,layerWords,layerTone,stratumDepth,sectionHeight,sectionFit,groupStrata,anchorPlan} from './model.js?v=strata3';

const scales=[[SECTION,'広域','断面'],[90,'標準','90分'],[15,'細部','15分']];
const key=p=>p.id||p.title;
// Page memory only: the scale and the selected page survive a tab change, not a reload.
const memory={scale:SECTION,focus:null};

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
.strata{box-sizing:border-box;width:100%;max-width:1180px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 20px;background:var(--vv-paper);color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui);overflow-anchor:none;font-variant-numeric:tabular-nums}
.strata *{box-sizing:border-box}
.strata a{color:inherit}
.strata button{font:inherit;color:inherit;cursor:pointer;border:1px solid var(--vv-rule);background:none;border-radius:5px}
.strata :is(a,button):focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
/* View head: the tab names the view; the view shows one quiet row. */
.strata-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.strata-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.strata-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.strata .strata-full{width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;color:var(--vv-subtle);align-self:center}
.strata .strata-full:hover{background:var(--vv-field)}
.strata-full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.strata-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--vv-paper);overflow:hidden;overscroll-behavior:contain}
.strata-expanded::backdrop{background:var(--vv-paper)}
.strata.big{display:flex;flex-direction:column;width:100%;max-width:none;height:100dvh;margin:0;overflow:hidden;padding:max(12px,env(safe-area-inset-top)) max(var(--vv-padding,clamp(12px,2vw,26px)),env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(var(--vv-padding,clamp(12px,2vw,26px)),env(safe-area-inset-left))}
.strata.big .strata-grid{flex:1;height:auto;min-height:0}
.strata-meta{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap}
.strata small,.strata-gap,.strata-day,.strata-meta,.strata-note{font-size:12px;color:var(--vv-subtle)}
.strata-note{margin:10px 0 0;line-height:1.7;max-width:76ch}
/* The scale is stepped with two icons, as in 銀河: nearer and further. Which scale it is stands in the heading line. */
.strata-zoom{margin-left:auto;display:flex;align-self:center;gap:0}
.strata .strata-zoom button{position:relative;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:4px;background:none;color:var(--vv-rule)}
.strata .strata-zoom button:hover{color:var(--vv-subtle)}
.strata .strata-zoom button[aria-pressed=true]{color:var(--vv-ink)}
/* Not darkness alone: the place the view stands at also carries a short foot, which survives forced colours. */
.strata .strata-zoom button[aria-pressed=true]::after{content:'';position:absolute;left:50%;bottom:7px;width:14px;margin-left:-7px;border-top:2px solid currentColor}
.strata-zoom svg{width:44px;height:16px;fill:currentColor;display:block}
@media(forced-colors:active){.strata .strata-zoom button{color:GrayText}.strata .strata-zoom button[aria-pressed=true]{color:CanvasText}}
.strata .strata-info{display:none;width:44px;min-width:44px;height:44px;padding:0;place-items:center;border:0;border-radius:50%;color:var(--vv-subtle);background:none}
.strata-info svg{width:19px;height:19px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.strata.big .strata-info{display:grid}
.strata.big .strata-note{display:none}
/* Where the note is closed it opens as one small sheet right under the ⓘ, over the section. */
.strata.big.noted .strata-note{display:block;position:absolute;z-index:8;right:max(12px,env(safe-area-inset-right));top:calc(max(12px,env(safe-area-inset-top)) + 52px);width:min(34ch,calc(100% - 24px));margin:0;padding:12px 14px;border-radius:10px;background:var(--vv-paper);box-shadow:0 0 0 1px var(--vv-rule),0 8px 24px color-mix(in srgb,var(--vv-ink) 14%,transparent);color:var(--vv-ink)}
.strata.big{position:relative}
.strata-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:clamp(14px,2.5vw,32px);height:clamp(300px,62svh,880px)}
.strata-grid.wide{grid-template-columns:minmax(0,1.75fr) minmax(0,1fr)}
.strata-port{min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;scrollbar-gutter:stable;scroll-behavior:auto;overflow-anchor:none}
.strata-content{position:relative;display:flow-root;isolation:isolate;margin:0;padding:0;list-style:none}
.strata-detail{display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--vv-rule);padding-left:18px}
.strata-detail .strata-port{flex:1}
.strata-detail header{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 12px;padding-bottom:7px;border-bottom:1px solid var(--vv-rule)}
.strata h3{font:600 17px/1.6 var(--vv-serif,serif);margin:0}
.strata-bed{position:relative;display:flex;flex-direction:column;justify-content:center;padding:9px 13px;min-height:var(--thickness)}
.strata-stripes{position:absolute;inset:0;display:flex;flex-direction:column;pointer-events:none}
.strata-stripe{flex-basis:0;min-height:0;transform-origin:top;position:relative;z-index:-1;background:color-mix(in srgb,var(--vv-rule) var(--tone,4%),var(--vv-paper))}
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
/* The dashed thread runs the whole height of the gap, so a long silence is seen before its figure is read. */
.strata-gap{display:flex;align-items:flex-start;padding-left:13px;gap:8px;margin:2px 0;line-height:1.3}
.strata-said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.strata-gap::before{content:'';align-self:stretch;border-left:1px dashed var(--vv-subtle)}
.strata-row{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;gap:4px;border-top:1px solid var(--vv-rule);padding:3px 6px}
.strata-row:has([aria-pressed=true]){background:var(--vv-field);box-shadow:inset 3px 0 var(--vv-accent)}
.strata-day{padding:6px}
.strata{--axis:76px}
.strata-stack{position:relative;margin-left:var(--axis)}
.strata-grid.wide .strata-stack{padding-bottom:9px}
.strata-axis-mark{position:absolute;left:calc(0px - var(--axis));width:var(--axis);pointer-events:none;display:flex;justify-content:flex-end;align-items:flex-start;gap:5px;padding-right:2px;color:var(--vv-subtle);z-index:2}
.strata-axis-mark::after{content:'';width:7px;flex:none;border-top:1px solid var(--vv-rule)}
.strata-axis-mark time{font:12px/1.2 var(--vv-sans,system-ui);font-variant-numeric:tabular-nums;text-align:right;transform:translateY(-1px);white-space:nowrap}
.strata-axis-mark small{display:block;font:10px/1.25 var(--vv-sans,system-ui);color:var(--vv-subtle)}
.strata-axis-mark.skip time{visibility:hidden}
.strata .strata-section-bed{padding:0;display:block;min-height:0;height:var(--height)}
.strata-section-bed .strata-select{z-index:1}
.strata-section-bed .strata-meta{position:absolute;right:7px;top:50%;transform:translateY(-50%);pointer-events:none;z-index:4;color:var(--vv-ink);font-size:11px;visibility:hidden}
.strata-section-bed:is(:hover,:focus-within) .strata-meta{visibility:visible}
.strata-section-bed .strata-labels{position:absolute;z-index:5;left:13px;right:28%;top:clamp(14px,var(--pos,50%),calc(100% - 14px));transform:translateY(-50%);pointer-events:none}
.strata-section-bed .strata-name{margin:0;white-space:nowrap;align-items:center}
.strata-section-bed .strata-name a{display:block;pointer-events:auto;overflow:hidden;text-overflow:ellipsis;background:color-mix(in srgb,var(--vv-paper) 86%,transparent);border-radius:2px;padding:0 4px}
.strata-section-bed .strata-name .strata-pin{pointer-events:auto}
.strata-labels{padding-inline-start:clamp(8px,1.5vw,22px)}
.strata-section-bed .strata-select[aria-pressed=true]{box-shadow:none}
.strata-section-bed:has(.strata-select[aria-pressed=true]) .strata-labels:before{content:'';position:absolute;left:-13px;top:50%;transform:translateY(-50%);width:2px;height:14px;background:var(--vv-ink)}
.strata{--lane-gap:24%;--lane-first:4%;--lane-width:22%}
.strata .strata-section-bed a.strata-thought{position:absolute;z-index:3;left:calc(var(--lane-first) + var(--lane) * var(--lane-gap));max-width:var(--lane-width);top:var(--depth,50%);transform:translateY(-50%);display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:400 12px/1.5 var(--vv-serif,serif);color:color-mix(in srgb,var(--vv-ink) var(--near,100%),var(--vv-subtle));text-decoration:none;padding:0;margin:0}
.strata .strata-section-bed a.strata-thought.origin{font-weight:600;font-size:15px;color:var(--vv-ink);top:min(var(--depth,50%),calc(100% - 3px))}
.strata .strata-thought:is(:hover,:focus-visible){text-decoration:underline;text-underline-offset:3px}
.strata-axis-mark.word{align-items:center;transform:translateY(-50%);font:11px/1.2 var(--vv-sans,system-ui);white-space:nowrap}
.strata-axis-mark.edge{font:13px/1.2 var(--vv-serif,serif)}.strata-axis-mark.edge::after{display:none}
.strata-axis-mark.edge.end{top:auto;bottom:0;align-items:flex-end}
.strata-seam{height:var(--seam);background:linear-gradient(color-mix(in srgb,var(--vv-rule) var(--above),var(--vv-paper)),color-mix(in srgb,var(--vv-rule) var(--below),var(--vv-paper)));position:relative}
@media(max-width:700px){
  .strata{--axis:64px;--lane-gap:32%;--lane-first:3%;--lane-width:29%}.strata-axis-mark{gap:2px}.strata-axis-mark time{font-size:11px}.strata-axis-mark.word{font-size:10px}
  .strata .strata-section-bed a.strata-thought[data-lane='3']{display:none}
  .strata-grid,.strata-grid.wide{grid-template-columns:1fr;grid-template-rows:1fr 1fr;gap:12px;height:max(340px,61svh)}
  /* The section takes what is left of the first screen under the heading, so that it is seen whole without scrolling. */
  .strata-grid.wide{grid-template-rows:clamp(280px,calc(100svh - 300px),560px) minmax(260px,44svh);height:auto}
  .strata-detail{padding:0;border:0}
  .strata .strata-info{display:grid}.strata-note{display:none}.strata-count{display:none}.strata-head{column-gap:4px}
  .strata{position:relative}
  .strata.noted .strata-note{display:block;position:absolute;z-index:8;right:var(--vv-padding,12px);top:calc(var(--vv-head-inset,8px) + 48px);width:min(34ch,calc(100% - 24px));margin:0;padding:12px 14px;border-radius:10px;background:var(--vv-paper);box-shadow:0 0 0 1px var(--vv-rule),0 8px 24px color-mix(in srgb,var(--vv-ink) 14%,transparent);color:var(--vv-ink)}
  .strata.big .strata-grid,.strata.big .strata-grid.wide{grid-template-rows:minmax(0,1.5fr) minmax(0,1fr);height:auto}
}
@media(pointer:coarse){
  .strata .strata-pin{min-height:44px}.strata .strata-name .strata-pin{width:44px}
}
@media(forced-colors:active){
  .strata .strata-section-bed a.strata-thought{color:LinkText}
  .strata-bed{border-top:1px solid CanvasText}.strata-axis-mark::after{border-color:CanvasText}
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
  const zooms=make('div','strata-zoom');zooms.setAttribute('role','group');zooms.setAttribute('aria-label','堆層の表示スケール');
  total.setAttribute('aria-live','polite');
  top.append(el('h2','堆層'),total,zooms,full);wrap.append(top);
  root.replaceChildren(style,wrap,expanded);
  // On a phone the counts leave the sentence (CSS), so it stays within two lines beside the core; the list heading keeps the count.
  const summary=(n,isSection=false)=>{total.textContent=isSection?'いまの考えは、何の上に立っているか':scale+'分あくと次の層';
    total.append(make('span','strata-count',' · '+n+(isSection?'回':'層')+' · '+pages.length+'ページ'+(isSection?'':' · 作成日時順（日本時間）')+(missing?' · 作成日時不明 '+missing+'件':'')))};
  if(!pages.length){summary(0);wrap.append(el('p','作成日時のあるページがありません。'));return}

  let scale=groups.has(memory.scale)?memory.scale:SECTION;
  let focus=pages.find(p=>key(p)===memory.focus)||groups.get(scale)[0].pages[0];
  const grid=make('div','strata-grid'),left=make('div','strata-port'),beds=make('div','strata-content');
  const detail=make('section','strata-detail'),head=el('header'),heading=el('h3'),right=make('div','strata-port'),rows=make('ol','strata-content');
  detail.id='vivia-strata-selection';heading.setAttribute('aria-live','polite');
  head.append(heading,el('small','◇ 時刻で記事を選択'));
  right.append(rows);left.append(beds);detail.append(head,right);
  grid.append(left,detail);
  // What the marks say, in words (VDS-ROL-003): shown with the section, where the marks are.
  const note=make('p','strata-note');
  wrap.append(grid,note);
  const controls=new Map(),bedsByGroup=new Map(),stripes=new Map(),names=new Map(),items=new Map();
  const reduce=view.matchMedia('(prefers-reduced-motion: reduce)');
  const active=()=>owners.get(focus)[scale];
  const day=p=>date.format(p.created*1000),time=p=>clock.format(p.created*1000);
  const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
  const rect=n=>n.getBoundingClientRect();
  const visible=(a,b)=>a.bottom>b.top&&a.top<b.bottom;
  const stand=standing(records,pages,owners,4),words=layerWords(groups.get(SECTION),pages);
  const month=new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric'});
  function holdOuterScroll(){
    const outer=doc.scrollingElement;
    if(!outer||!outer.scrollTop){wrap.style.minHeight='';return}
    const room=Math.max(0,outer.scrollHeight-outer.scrollTop-outer.clientHeight);
    wrap.style.minHeight=Math.ceil(Math.max(0,rect(wrap).height-room))+'px';
  }
  // Room kept under the oldest layer, so that a title written there is not cut by the frame.
  const FOOT=10;let unit=0;
  function remember(){memory.scale=scale;memory.focus=key(focus)}
  // Interrupt an in-flight zoom from the actual interpolated band positions.
  let effects=[];
  function stop(){for(const a of effects)a.cancel();effects=[]}
  function motionChanged(){if(reduce.matches)stop()}
  reduce.addEventListener('change',motionChanged,{signal});
  signal?.addEventListener('abort',stop,{once:true});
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
    bedsByGroup.clear();names.clear();
    const layers=groups.get(scale),wide=scale===SECTION,stack=make('div','strata-stack'),ticks=[];
    let lastDay='',lastYear='';
    summary(layers.length,wide);

    note.hidden=false;if(!wide)note.textContent='濃い層ほど、あとの回から多く使われています。層のあいだの点線は、書かなかった時間の長さです。';grid.classList.toggle('wide',wide);
    unit=sectionFit(left.clientHeight-FOOT,layers.map(g=>g.pages.length));const place=new Map();let offset=0;
    layers.forEach((g,i)=>{
      const first=g.pages[0],last=g.pages.at(-1),bed=make('div',wide?'strata-bed strata-section-bed':'strata-bed');
      const bg=make('div','strata-stripes'),meta=make('div','strata-meta'),box=make('div','strata-labels');
      const b=make('button','strata-select'),older=layers[i+1];
      const gap=older?first.created-older.pages.at(-1).created:null;
      // In the layer the year is left to the date axis, and a layer written within one minute has one time.
      const short=p=>day(p).slice(5),same=day(first)===day(last)&&time(first)===time(last);
      const full=day(first)+' '+time(first)+(same?'':' – '+(day(first)===day(last)?'':day(last)+' ')+time(last));
      const when=short(first)+' '+time(first)+(same?'':' – '+(day(first)===day(last)?'':short(last)+' ')+time(last));
      const desc=full+' · '+g.pages.length+'件'+(gap==null?'':' · 前の層から '+interval(gap));
      b.setAttribute('aria-controls',detail.id);b.title=desc+(scale===15?'':' · 選んだ層をもう一度押すと近づく');
      b.setAttribute('aria-label',desc+'の層を選択');
      b.onclick=()=>{const next=order[order.indexOf(scale)+1];if(g===active()&&next!==undefined)zoom(next);else choose(first,'bed')};
      if(!wide)meta.append(el('span',when));
      meta.append(el('span',g.pages.length+'件'));
      bg.setAttribute('aria-hidden','true');
      for(const band of g.bands.slice().reverse()){
        let n=stripes.get(band);
        if(!n){n=make('div','strata-stripe');stripes.set(band,n)}
        n.style.flexGrow=String(wide?band.pages.length:1+Math.log2(band.pages.length));
        bg.append(n);
      }
      const tone=layerTone(stand.weight(g)),high=sectionHeight(g.pages.length,unit);
      bed.style.setProperty('--tone',tone.toFixed(2)+'%');place.set(g,{top:offset,height:high,tone});offset+=high+SEAM*unit;
      bed.style.setProperty(wide?'--height':'--thickness',(wide?high:Math.round(44+12*Math.log2(g.pages.length)))+'px');
      bed.append(bg,b,meta,box);bedsByGroup.set(g,{bed,button:b,box});labels(g);stack.append(bed);
      // The date axis does not cut a session, even if it crosses midnight.
      const word=wide&&words.get(g);
      if(word&&i&&i<layers.length-1){
        const mark=make('div','strata-axis-mark word',word.word);mark.style.top='50%';
        mark.title='題名に「'+word.word+'」が'+word.count+'つ（'+g.pages.length+'ページ中）';bed.append(mark);
      }
      if(wide&&(i===0||i===layers.length-1)){const edge=make('div','strata-axis-mark edge'+(i?' end':''),i?'はじまり':'いま');if(!i)edge.style.top='0';bed.append(edge)}
      const samples=wide?[]:[first];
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
          const seam=make('div','strata-seam');seam.style.setProperty('--seam',(SEAM*unit).toFixed(2)+'px');
          seam.style.setProperty('--above',tone.toFixed(2)+'%');seam.style.setProperty('--below',layerTone(stand.weight(older)).toFixed(2)+'%');
          seam.title='作成間隔 '+interval(gap);seam.setAttribute('role','img');seam.setAttribute('aria-label',seam.title);
          stack.append(seam);
        }else{
          // The figure alone is shown; the words stay for assistive technology and the tooltip.
          const space=make('div','strata-gap'),said=make('span','strata-said','作成間隔 ');
          space.append(said,el('span',interval(gap)));space.title='作成間隔 '+interval(gap);
          space.style.minHeight=gapHeight(gap)+'px';stack.append(space);
        }
      }
    });
    beds.replaceChildren(stack);
    if(wide)drawThoughts(place);
    const bounds=ticks.map(t=>rect(t.firstElementChild));let end=-Infinity;
    ticks.forEach((t,i)=>{if(bounds[i].top<end+2)t.classList.add('skip');else end=bounds[i].bottom});
  }
  // The thoughts later sittings came back to most: a heavy title where each was written, a lighter one in
  // every later layer that used it again, paler the further up. Each keeps one lane, so the eye joins
  // them without a drawn line. A title that would sit on the one below it is left out; the list has all.
  function drawThoughts(place){
    stand.returning.forEach(({page,layers},lane)=>{
      const home=owners.get(page)[SECTION],spot=place.get(home),depth=stratumDepth(home.pages.length,home.pages.indexOf(page));
      const add=(g,cls,top,near,title)=>{
        const link=articleLink(page);link.className='strata-thought'+cls;link.dataset.lane=String(lane);link.title=title;
        link.style.setProperty('--lane',String(lane));link.style.setProperty('--depth',top+'%');
        if(near!=null)link.style.setProperty('--near',near+'%');
        bedsByGroup.get(g).bed.append(link);
      };
      add(home,' origin',depth*100,null,page.title+'　'+month.format(page.created*1000)+'に書いた。あとの'+layers.length+'回で使われた');
      let last=spot.top+spot.height*depth;
      layers.forEach((g,step)=>{
        const at=place.get(g),y=at.top+at.height/2;
        if(last-y<24)return;last=y;
        add(g,'',50,Math.max(55,100-12*(step+1)),page.title+'　'+month.format(g.pages[0].created*1000)+'の回でもう一度使われた');
      });
    });
    const most=stand.returning[0];
    note.textContent='濃い層ほど、あとの回から多く引かれています（引かれたページ '+stand.citedPages+'）。大きな題名は書いた回、小さな題名はその考えがもう一度使われた回です'+
      (most?'（多い順に'+stand.returning.length+'つ）':'')+'。左の言葉は、題名に同じ言葉が続いた回で、主題の断定ではありません。上ほど新しく、厚さはおおよその量で、時間の長さではありません。書き直しと削除されたページは現れません。';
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
    if(g===old||scale===SECTION){
      press(items.get(oldFocus).firstElementChild,false);
      press(items.get(p).firstElementChild,true);
    }else drawRows();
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
    holdOuterScroll();stop();scale=m;steps();remember();draw();drawRows();
    align(left,beds,leftAnchor(),y);
    // The chosen layer keeps its place only while it stays whole: its date is not cut by the frame.
    const bed=bedsByGroup.get(active()).bed,over=rect(left).top-rect(bed).top;
    if(m!==SECTION&&(over>0||rect(bed).bottom>rect(left).bottom)){
      const room=left.clientHeight-rect(bed).height;
      align(left,beds,bed,rect(left).top+Math.max(0,Math.min(12,room)));
    }
    // A layer's short list starts at its top; only the long list of the section keeps its place.
    align(right,rows,rightAnchor(),m===SECTION?r:null);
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
  // Three pictures of the section itself say how near the view stands, and pressing one goes there:
  // one unbroken face, the sittings apart, each sitting opened. The filled one is where the view is.
  const order=scales.map(([m])=>m);
  const r=(x,y,w,h,o=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" opacity="'+o+'"/>';
  // One core drawn from the section, lying on its side. Along it the record goes from one unbroken face,
  // to sittings apart, to the thin layers inside a sitting. Each part is the button for that distance.
  const art=new Map([
    [SECTION,r(0,3,40,10,.5)+r(0,3,13,10,.35)+r(22,3,8,10,.5)],
    [90,r(1,3,10,10)+r(15,3,13,10,.7)+r(32,3,7,10)],
    [15,[2,7,11,17,21,26,31,35].map((x,k)=>r(x,3,k%3===1?3:2,10,k%2?.7:1)).join('')],
  ]);
  const says=new Map([[SECTION,'離れて全体を見る（断面）'],[90,'回ごとに分けて見る（90分あくと次の層）'],[15,'回の中まで見る（15分あくと次の層）']]);
  for(const m of order){
    const b=make('button','');b.type='button';b.innerHTML='<svg viewBox="0 0 40 16" aria-hidden="true" preserveAspectRatio="none">'+art.get(m)+'</svg>';
    b.title=says.get(m);b.setAttribute('aria-label',b.title);b.onclick=()=>zoom(m);controls.set(m,b);zooms.append(b);
  }
  function steps(){
    wrap.dataset.scale=String(scale);
    for(const [m,b] of controls)press(b,m===scale);
  }
  // The same step from the keyboard, wherever the focus is inside the view.
  wrap.addEventListener('keydown',e=>{
    if(e.target.closest?.('input,textarea')||e.ctrlKey||e.metaKey||e.altKey)return;
    const dir=e.key==='+'||e.key===';'?1:e.key==='-'?-1:0,next=order[order.indexOf(scale)+dir];
    if(dir&&next!==undefined){e.preventDefault();zoom(next)}
  },{signal});
  const info=make('button','strata-info');info.type='button';info.setAttribute('aria-expanded','false');info.setAttribute('aria-label','この画面の読み方');info.title='この画面の読み方';
  info.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
  const noted=open=>{wrap.classList.toggle('noted',open);info.setAttribute('aria-expanded',String(open))};
  info.onclick=()=>noted(!wrap.classList.contains('noted'));
  // Pressing outside the note, or Escape, closes it again.
  root.addEventListener('pointerdown',e=>{if(wrap.classList.contains('noted')&&!e.composedPath().some(n=>n===note||n===info))noted(false)},{signal});
  wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&wrap.classList.contains('noted')){noted(false);info.focus()}},{signal});
  zooms.after(info);
  steps();remember();draw();drawRows();
  // The same layers, list, scale and selection in a larger frame: only the anchors are placed again.
  bindFullscreen({scene:wrap,root,expanded,button:full,signal,lifecycle,doc,onChange(){
    if(!rect(left).height)return;
    stop();refit();align(left,beds,leftAnchor(),null);align(right,rows,rightAnchor(),null);
  }});
  // The panel must be laid out before the anchors can be placed; a hidden panel has no geometry.
  // The section is drawn to the height it has; a new height (first showing, resize, full screen) draws it again.
  function refit(){
    if(scale!==SECTION||!left.clientHeight)return false;
    if(Math.abs(sectionFit(left.clientHeight-FOOT,groups.get(SECTION).map(g=>g.pages.length))-unit)<.002)return false;
    draw();return true;
  }
  const place=()=>{refit();align(left,beds,leftAnchor(),null);align(right,rows,rightAnchor(),null)};
  view.addEventListener('resize',()=>{if(rect(left).height&&refit())place()},{passive:true,signal});
  let placed=false;
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  onActivate(live=>{
    if(!placed&&rect(left).height){placed=true;place()}
    live?.addEventListener('abort',stop,{once:true});
  });
}
