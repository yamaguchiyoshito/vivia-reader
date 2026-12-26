import {el, frame, iconButton, readState, routeArticlePreview, saveState} from '../../data/relations.js?v=r04d2b2';
import {routeExcerpt, sourceURL as url} from '../../data/articles.js?v=r04c1';
import {arrival, collisionPrompt, drawPair, fragment, restoreHistory, stepHistory, titlePhrases} from './model.js?v=discovery1';

// The screen stops just before the collision: two titles approach, stop short, and leave the space
// between them open. Pressing that space copies the text that starts the collision elsewhere.
const discoveryCss=`
  .discovery{box-sizing:border-box;width:100%;margin:0 auto;padding:10px var(--vv-padding) 18px;background:var(--vv-paper);color:var(--vv-ink)}
  .discovery [hidden]{display:none!important}
  .discovery-stage{--approach:30px;--settle:0ms;--word-delay:0ms;display:grid;grid-template-rows:auto auto auto;align-content:center;box-sizing:border-box;max-width:56rem;min-height:clamp(340px,calc(100svh - 330px),520px);margin:0 auto;padding:26px 0 8px}
  .discovery-page{min-width:0;max-width:64%;transition:transform var(--settle) cubic-bezier(.16,1,.3,1),opacity calc(var(--settle)*.4) ease-out}
  .discovery-peer{justify-self:end;text-align:right}
  .discovery-far .discovery-page{opacity:0;transform:translate(calc(var(--approach)*-1),calc(var(--approach)*-.35))}
  .discovery-far .discovery-peer{transform:translate(var(--approach),calc(var(--approach)*.35))}
  .discovery h3{margin:0;font:600 clamp(23px,2.7vw,34px)/1.5 var(--vv-serif);word-break:keep-all;overflow-wrap:anywhere;line-break:strict;text-wrap:balance}
  .discovery h3 a{color:var(--vv-ink);text-decoration:none}
  .discovery h3 a:hover{text-decoration:underline;text-decoration-color:var(--vv-rule);text-underline-offset:.2em}
  .discovery-copy{max-width:30em;margin:10px 0 0;font:14px/1.85 var(--vv-sans);color:var(--vv-subtle)}
  .discovery-peer .discovery-copy{margin-left:auto}
  .discovery-copy:empty{display:none}
  .discovery .discovery-gap{display:grid;place-items:center;box-sizing:border-box;width:100%;min-height:96px;margin:6px 0;padding:0 12px;border:0;border-radius:var(--vds-interface-radius-panel,16px);background:transparent;color:var(--vv-accent);font:13px/1.6 var(--vv-sans);text-align:center;cursor:pointer;transition:background-color .3s}
  .discovery .discovery-gap:disabled{cursor:default}
  .discovery .discovery-gap:hover:enabled,.discovery .discovery-gap:focus-visible{background:var(--vv-field)}
  .discovery-word{letter-spacing:.22em;margin-right:-.22em;opacity:0}
  .discovery-stage:not(.discovery-far) .discovery-gap:enabled .discovery-word{opacity:1;transition:opacity .7s ease-out var(--word-delay)}
  .discovery-copied .discovery-word{letter-spacing:.04em;margin-right:0;color:var(--vv-subtle)}
  .discovery-nav{display:flex;justify-content:flex-end;gap:4px;max-width:56rem;margin:0 auto}
  .discovery .discovery-nav button{display:grid;place-items:center;width:44px;height:44px;padding:0;border-color:transparent;border-radius:var(--vds-interface-radius-tab,999px);background:transparent;color:var(--vv-accent)}
  .discovery .discovery-nav button:hover:enabled{border-color:var(--vv-rule)}
  .discovery .discovery-nav button:disabled{opacity:.4;cursor:default}
  .discovery-nav svg{width:18px;height:18px;pointer-events:none}
  .discovery-manual{max-width:56rem;margin:10px auto 0}
  .discovery-manual p{margin:0 0 6px;font:13px/1.6 var(--vv-sans);color:var(--vv-subtle)}
  .discovery-manual textarea{box-sizing:border-box;width:100%;min-height:9em;padding:8px;font:14px/1.6 var(--vv-sans)}
  .discovery-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
  @media(max-width:700px){.discovery-stage{--approach:16px;min-height:clamp(380px,calc(100svh - 300px),560px);padding-top:18px}.discovery-page{max-width:92%}.discovery-copy{font-size:13px}.discovery .discovery-gap{min-height:80px}}
  @media(prefers-reduced-motion:reduce){.discovery-page,.discovery-word,.discovery .discovery-gap{transition:none!important}}
`;
const copyName='この二つをぶつける。ChatGPT用の文をコピーします';
function discoveryView(model,saved,remember,signal,lifecycle){
  const wrapper=el('section');wrapper.className='discovery';
  const pages=model.pages,byId=new Map(pages.map(page=>[page.id,page]));
  const view=wrapper.ownerDocument.defaultView;
  const reduce=view?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const draw=avoid=>drawPair(pages,Math.random,avoid);
  let history=restoreHistory(saved,id=>byId.has(id));
  const restored=history.pairs.length>0;
  if(!restored)history=stepHistory(history,1,draw);
  if(!history.pairs.length){wrapper.append(el('p','並べられる記事がまだありません。'));return {wrapper,dispose(){}};}

  const stage=el('div');stage.className='discovery-stage';
  const preview=routeArticlePreview(wrapper,model.readArticle,'discovery-preview',lifecycle);
  const articles=new Map();let disposed=false,version=0,readyPrompt='';
  const activeSignal=()=>lifecycle?.activationSignal??signal;
  function readArticle(page){
    const workSignal=activeSignal();
    if(workSignal.aborted)return Promise.reject(workSignal.reason);
    const previous=articles.get(page.id);
    if(previous&&(previous.done||previous.signal===workSignal))return previous.promise;
    const record={signal:workSignal,done:false};
    record.promise=model.readArticle(page,workSignal).then(article=>{
      workSignal.throwIfAborted();
      if(!Array.isArray(article.lines))throw Error('本文の形式を確認してください。');
      record.done=true;return article;
    }).catch(error=>{if(articles.get(page.id)===record)articles.delete(page.id);throw error;});
    articles.set(page.id,record);return record.promise;
  }
  function side(extra){
    const box=el('article');box.className='discovery-page '+extra;
    const name=el('h3'),copy=el('p');copy.className='discovery-copy';
    box.append(name,copy);
    return {box,name,copy};
  }
  const first=side('discovery-seed'),second=side('discovery-peer');
  const gap=el('button');gap.type='button';gap.className='discovery-gap';gap.setAttribute('aria-label',copyName);gap.disabled=true;
  const word=el('span','ぶつける');word.className='discovery-word';gap.append(word);
  stage.append(first.box,gap,second.box);
  const status=el('output');status.className='discovery-status';status.setAttribute('aria-live','polite');
  const manual=el('div');manual.className='discovery-manual';manual.hidden=true;
  const manualText=el('textarea');manualText.readOnly=true;manualText.setAttribute('aria-label','手動コピー用の文');
  manual.append(el('p','自動でコピーできませんでした。下の文を選んでコピーしてください。'),manualText);
  const nav=el('div');nav.className='discovery-nav';
  const back=iconButton('前の組','m15 5-7 7 7 7',()=>move(-1)),forward=iconButton('次の組','m9 5 7 7-7 7',()=>move(1));
  nav.append(back,forward);wrapper.append(stage,status,manual,nav);

  function showTitle(card,page){
    const link=el('a');link.href=url(page.title);
    for(const phrase of titlePhrases(page.title))link.append(phrase,el('wbr'));
    preview.bind(link,page);card.name.replaceChildren(link);card.copy.textContent='';
  }
  function promptArticle(page,article){
    const body=article?routeExcerpt(article.lines,1000,12):'（本文を取得できませんでした）';
    return {title:page.title,url:new URL(url(page.title),location.origin).href,body};
  }
  function settle(kind){
    const pace=arrival(kind,Boolean(reduce?.matches));
    stage.style.setProperty('--settle',pace.settleMs+'ms');stage.style.setProperty('--word-delay',pace.wordDelayMs+'ms');
    if(!pace.settleMs){stage.classList.remove('discovery-far');return;}
    stage.classList.add('discovery-far');
    // Two frames: the far position has to be painted before the approach starts.
    view.requestAnimationFrame(()=>view.requestAnimationFrame(()=>{if(!disposed)stage.classList.remove('discovery-far');}));
  }
  function show(kind){
    preview.close();const current=++version,[a,b]=history.pairs[history.at].map(id=>byId.get(id));
    readyPrompt='';gap.disabled=true;stage.classList.remove('discovery-copied');word.textContent='ぶつける';gap.setAttribute('aria-label',copyName);
    status.textContent='';manual.hidden=true;manualText.value='';
    showTitle(first,a);showTitle(second,b);settle(kind);
    const read=(card,page)=>readArticle(page).then(article=>{
      if(!disposed&&current===version)card.copy.textContent=fragment(routeExcerpt(article.lines,160,3));
      return article;
    }).catch(()=>null);
    Promise.all([read(first,a),read(second,b)]).then(([x,y])=>{
      if(disposed||current!==version)return;
      readyPrompt=collisionPrompt(promptArticle(a,x),promptArticle(b,y));gap.disabled=false;
    });
    back.disabled=history.at===0;remember(history);
  }
  function move(step){
    const next=stepHistory(history,step,draw);
    if(next===history)return;
    history=next;show('later');
  }
  gap.addEventListener('click',async()=>{
    if(!readyPrompt)return;
    const current=version;
    const done=()=>{stage.classList.add('discovery-copied');word.textContent='コピーしました。ChatGPT に貼ってください。';gap.setAttribute('aria-label','ぶつける文をもう一度コピーします');};
    try{
      await navigator.clipboard.writeText(readyPrompt);
      if(disposed||current!==version)return;
      manual.hidden=true;done();status.textContent='コピーしました。ChatGPT に貼ってください。';
    }catch{
      if(disposed||current!==version)return;
      manualText.value=readyPrompt;manual.hidden=false;manualText.focus();manualText.select();
      status.textContent='自動でコピーできませんでした。表示した文を選んでコピーしてください。';
    }
  });
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  let activated=false;
  onActivate(workSignal=>{
    // Coming back to the tab finds the pair where it stopped; the approach is not replayed.
    if(activated)show('still');
    activated=true;
    workSignal.addEventListener('abort',()=>{
      version++;preview.close();
      for(const [id,record] of articles)if(!record.done)articles.delete(id);
    },{once:true});
  });
  show(restored?'still':'first');
  return {wrapper,dispose(){disposed=true;version++;preview.dispose();}};
}

export function mount(panel, model, signal,lifecycle) {
  const {body,setSummary} = frame(panel, '発見', discoveryCss);
  setSummary('まだ、出会っていない二つ。');
  const view = discoveryView(model, readState('discovery'), state => saveState('discovery', state),signal,lifecycle);
  body.append(view.wrapper);
  signal.addEventListener('abort', () => view.dispose(), {once:true});
}
