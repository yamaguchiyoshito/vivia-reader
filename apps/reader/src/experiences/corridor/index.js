import {CORRIDOR,createPool,exhibitionAt,visibleExhibitions,recordVisit,project} from './model.js?v=corridor1';

export function mountCorridor(panel,pages,{signal,lifecycle,readPage,routeExcerpt,sourceURL}){
  const doc=panel.ownerDocument,win=doc.defaultView;
  const pool=createPool(pages);
  const element=(tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el};
  const scene=element('div','corridor');
  if(!pool.length){scene.append(element('p','corridor-empty','展示できる公開記事がありません。'));panel.replaceChildren(scene);return}
  const stage=element('div','corridor-stage');
  stage.setAttribute('aria-label','回廊の展示空間');
  const architecture=element('div','corridor-architecture');
  architecture.setAttribute('aria-hidden','true');
  for(const side of ['left','right','floor','ceiling','end'])architecture.append(element('div','corridor-'+side));
  const exhibits=element('div','corridor-exhibits');
  stage.append(architecture,exhibits);
  const detail=element('div','corridor-detail');
  const status=element('p','corridor-status');
  status.setAttribute('aria-live','polite');
  const title=element('h2','corridor-title');
  const question=element('p','corridor-question');
  const context=element('p','corridor-context');
  const links=element('div','corridor-links');
  const source=element('a','','原文を開く');source.target='_blank';source.rel='noopener noreferrer';
  const reading=element('a','','試読する');
  const excerptButton=element('button','','一節を読む');excerptButton.type='button';
  const excerpt=element('p','corridor-excerpt');excerpt.hidden=true;
  links.append(reading,source,excerptButton);
  detail.append(status,title,question,context,links,excerpt);
  const controls=element('div','corridor-controls');
  const button=(label)=>{const b=element('button','',label);b.type='button';return b};
  const back=button('← 戻る'),next=button('進む →'),reset=button('入口へ');
  controls.append(back,next,reset);
  const trail=element('details','corridor-trail');
  const summary=element('summary','','歩行の記録');const list=element('ol');
  trail.append(summary,list);
  const instructions=element('p','corridor-instructions','ホイール・左右矢印・ボタンで移動。停止して一節を読む。展示順は読解のための配置です。');
  scene.append(stage,controls,detail,instructions,trail);
  panel.replaceChildren(scene);
  let target=0,position=0,history=[],frame=0,activeSignal=signal,excerptRequest=null,shown=-1;
  const cards=new Map();
  const motion=win.matchMedia('(prefers-reduced-motion: reduce)');
  function renderStage(){
    const entries=visibleExhibitions(pool,position);
    const keep=new Set(entries.map(e=>e.position));
    for(const [id,card] of cards)if(!keep.has(id)){card.remove();cards.delete(id)}
    for(const entry of entries){
      let card=cards.get(entry.position);
      if(!card){
        card=element('button','corridor-exhibit',entry.article.title);card.type='button';
        card.dataset.position=String(entry.position);
        card.setAttribute('aria-label',entry.article.title+' の展示に移動');
        card.onclick=()=>move(entry.position);
        exhibits.append(card);cards.set(entry.position,card);
      }
      const depth=entry.position-position;
      const {scale,offset,y}=project(depth);
      const side=entry.position%2===0?-1:1;
      card.style.setProperty('--card-scale',String(scale));
      card.style.setProperty('--card-x',String(50+side*offset)+'%');
      card.style.setProperty('--card-y',String(y)+'%');
      card.style.setProperty('--card-opacity',String(depth<0?Math.max(0,1+depth):1));
      card.style.zIndex=String(100-Math.floor(Math.max(0,depth)*10));
      card.hidden=depth<=-1;
      card.tabIndex=entry.position===target?0:-1;
      card.setAttribute('aria-current',entry.position===target?'true':'false');
    }
  }
  function renderDetail(){
    if(shown===target)return;shown=target;
    excerptRequest?.abort();excerpt.hidden=true;excerpt.textContent='';
    excerptButton.disabled=false;
    const entry=exhibitionAt(pool,target),prev=exhibitionAt(pool,target-1);
    const revisited=entry.cycle>0||history.some(v=>v.id===entry.article.id);
    status.textContent=entry.lens+' · '+(revisited?'再訪':'初訪');
    title.textContent=entry.article.title;question.textContent=entry.question;
    context.textContent=prev?'直前の展示：'+prev.article.title+'（読解文脈・既存リンクとは限らない）':'ここから回廊が始まります。';
    reading.href='#shidoku/'+entry.article.id;source.href=sourceURL(entry.article.title);
    history=recordVisit(history,entry);
    back.disabled=target===0;reset.disabled=target===0;
    list.replaceChildren(...history.map(v=>element('li','',pool.find(p=>p.id===v.id).title+' · '+v.lens)));
  }
  function stop(){if(frame)win.cancelAnimationFrame(frame);frame=0}
  function settle(){
    stop();
    if(activeSignal.aborted)return;
    if(motion.matches){position=target;renderStage();return}
    const start=position,end=target,startTime=win.performance.now();
    function tick(now){
      if(activeSignal.aborted){frame=0;return}
      const t=Math.min(1,(now-startTime)/CORRIDOR.stepMs);
      position=start+(end-start)*(1-Math.pow(1-t,3));renderStage();
      frame=t<1?win.requestAnimationFrame(tick):0;
    }
    frame=win.requestAnimationFrame(tick);
  }
  function move(value){
    if(activeSignal.aborted||!Number.isSafeInteger(value)||value<0||value===target)return;
    target=value;renderDetail();settle();
  }
  back.onclick=()=>move(Math.max(0,target-1));next.onclick=()=>move(target+1);
  reset.onclick=()=>{stop();target=position=0;history=[];shown=-1;renderDetail();renderStage();};
  excerptButton.onclick=async()=>{
    excerptRequest?.abort();
    const request=new AbortController();excerptRequest=request;
    const entry=exhibitionAt(pool,target),active=activeSignal;
    excerpt.hidden=false;excerpt.textContent='本文を読み込み中…';excerptButton.disabled=true;
    try{
      const page=await readPage(entry.article.id,AbortSignal.any([request.signal,active,signal]));
      if(request.signal.aborted||active.aborted||target!==entry.position)return;
      excerpt.textContent=routeExcerpt(page.lines,600,8,'\n')||'表示できる一節がありません。';
    }catch(error){
      if(!request.signal.aborted&&!active.aborted&&!signal.aborted)excerpt.textContent='本文を読み込めませんでした。原文を開くか、再試行してください。';
    }finally{if(excerptRequest===request)excerptButton.disabled=false}
  };
  function activate(activation){
    activeSignal=activation;
    let wheel=0,last=0;
    stage.addEventListener('wheel',event=>{
      if(event.ctrlKey)return;
      event.preventDefault();
      const delta=event.deltaY||event.deltaX;
      wheel+=delta*(event.deltaMode===1?16:event.deltaMode===2?stage.clientHeight:1);
      const now=win.performance.now();
      if(Math.abs(wheel)<70||now-last<160)return;
      move(Math.max(0,target+Math.sign(wheel)));wheel=0;last=now;
    },{passive:false,signal:activation});
    scene.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
      event.preventDefault();move(Math.max(0,target+(['ArrowRight','ArrowDown'].includes(event.key)?1:-1)));
    },{signal:activation});
    activation.addEventListener('abort',()=>{stop();excerptRequest?.abort();position=target; excerptButton.disabled=false;},{once:true});
    motion.addEventListener('change',()=>{if(motion.matches){stop();position=target;renderStage()}},{signal:activation});
    renderStage();
  }
  lifecycle.onActivate(activate);
  renderDetail();renderStage();
}
