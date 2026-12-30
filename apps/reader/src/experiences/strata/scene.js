// 堆層: what today's thinking stands on. Every shelf page lies in the layer of the sitting it was written in,
// newest on top; a layer is darker the more later sittings link back into it, and the thoughts used again
// most often show their titles where they were written and where they returned.
// Ported from the vivia. project script (scrapbox.io/vivia/custom-scripts, strata.js).
import {sourceURL} from '../../data/articles.js';
import {SECTION,SEAM,gapHeight,standing,layerWords,layerTone,stratumDepth,sectionHeight,sectionFit,anchorPlan} from './model.js';

export const scales=[[SECTION,'広域','断面'],[90,'標準','90分'],[15,'細部','15分']];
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

// The section, the list beside it and the distance the view stands at. The frame is React's
// (index.js): the scene is handed its elements and fills the layers, the list, the sentence
// above and the note. The layers are measured as they are laid, and their bands are kept from
// one distance to the next so that they can be seen to move, so they stay with the scene.
// records: [{id,title,created,links,facts}] (see strataRecords). reviewed: ids with a published trial-reading body.
export function strataScene({wrap,total,zooms,info,grid,left,beds,detail,heading,right,rows,note},records,{pages,groups,owners,missing},{root,signal,lifecycle,reviewed,doc,fullscreen}){
  const view=doc.defaultView;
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
  // On a phone the counts leave the sentence (CSS), so it stays within two lines beside the core; the list heading keeps the count.
  const summary=(n,isSection=false)=>{total.textContent=isSection?'いまの考えは、何の上に立っているか':scale+'分あくと次の層';
    total.append(make('span','strata-count',' · '+n+(isSection?'回':'層')+' · '+pages.length+'ページ'+(isSection?'':' · 作成日時順（日本時間）')+(missing?' · 作成日時不明 '+missing+'件':'')))};
  if(!pages.length){summary(0);return}

  let scale=groups.has(memory.scale)?memory.scale:SECTION;
  let focus=pages.find(p=>key(p)===memory.focus)||groups.get(scale)[0].pages[0];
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
  [...zooms.children].forEach((b,k)=>{const m=order[k];b.onclick=()=>zoom(m);controls.set(m,b)});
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
  const noted=open=>{wrap.classList.toggle('noted',open);info.setAttribute('aria-expanded',String(open))};
  info.onclick=()=>noted(!wrap.classList.contains('noted'));
  // Pressing outside the note, or Escape, closes it again.
  root.addEventListener('pointerdown',e=>{if(wrap.classList.contains('noted')&&!e.composedPath().some(n=>n===note||n===info))noted(false)},{signal});
  wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&wrap.classList.contains('noted')){noted(false);info.focus()}},{signal});
  steps();remember();draw();drawRows();
  // The same layers, list, scale and selection in a larger frame: only the anchors are placed again.
  fullscreen(function onChange(){
    if(!rect(left).height)return;
    stop();refit();align(left,beds,leftAnchor(),null);align(right,rows,rightAnchor(),null);
  });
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
