// 発見: two titles approach, stop short, and leave the space between them open. This is everything
// that moves and changes: the pair, the approach and the parting, the fragments, the copied text.
// index.js draws the stage these are written into.
import {el, routeArticlePreview} from '../../data/relations.js';
import {routeExcerpt, sourceURL as url} from '../../data/articles.js';
import {PARTING_MS, arrival, collisionPrompt, drawPair, fragment, stepHistory, titlePhrases} from './model.js';

export const copyName='この二つをぶつける。ChatGPT用の文をコピーします';
export const drawFrom=pages=>avoid=>drawPair(pages,Math.random,avoid);

export function discoveryScene({wrapper,stage,first,second,gap,word,status,manual,manualText,back},model,{history,restored,remember,signal,lifecycle}){
  const pages=model.pages,byId=new Map(pages.map(page=>[page.id,page]));
  const view=wrapper.ownerDocument.defaultView;
  const reduce=view?.matchMedia?.('(prefers-reduced-motion: reduce)');
  const draw=drawFrom(pages);
  const preview=routeArticlePreview(wrapper,model.readArticle,'discovery-preview',lifecycle);
  // The preview card stood before the stage, and still does.
  wrapper.prepend(wrapper.lastElementChild);
  const articles=new Map();let disposed=false,version=0,readyPrompt='',leaving=null;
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
    stage.style.setProperty('--approach',pace.near?'var(--part)':'var(--reach)');
    stage.classList.remove('discovery-leaving');
    if(!pace.settleMs&&!pace.fadeMs){stage.classList.remove('discovery-far');return;}
    // Placed far without a transition, so the approach starts from the far position.
    stage.classList.add('discovery-far','discovery-placing');void stage.offsetWidth;
    stage.classList.remove('discovery-far','discovery-placing');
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
    history=next;
    const pace=arrival(step<0?'again':'later',Boolean(reduce?.matches)),kind=pace.fadeMs?'fade':step<0?'again':'later';
    if(leaving){leaving.kind=kind;return;}
    // The pair on screen parts without having met. Presses during the parting only change what arrives.
    preview.close();version++;gap.disabled=true;
    const partingMs=pace.fadeMs||PARTING_MS;
    stage.style.setProperty('--leave',partingMs+'ms');stage.classList.add('discovery-leaving');
    leaving={kind};
    leaving.timer=view.setTimeout(()=>{const k=leaving.kind;leaving=null;if(!disposed)show(k);},partingMs);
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
      // Leaving the tab while a pair parts: the next pair is found at rest on return.
      if(leaving){view.clearTimeout(leaving.timer);leaving=null;stage.classList.remove('discovery-leaving');}
      for(const [id,record] of articles)if(!record.done)articles.delete(id);
    },{once:true});
  });
  // The first pair was always set while the stage was out of the document, so it is found at rest
  // and nothing moves on opening. That is kept: the stage is taken out for this one call.
  const place=wrapper.parentNode;wrapper.remove();
  show(restored?'still':'first');
  place.append(wrapper);
  return {move,dispose(){disposed=true;version++;preview.dispose();}};
}

