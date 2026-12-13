import {action, el, frame, iconButton, normalize, readState, routeArticlePreview, saveState, shuffle, shufflePath, sim} from '../../data/relations.js?v=r04d2b2';
import {articlePreviewBody, routeExcerpt, sourceURL as url} from '../../data/articles.js?v=r04c1';

const discoveryCss=`
  .discovery{box-sizing:border-box;width:100%;margin:0 auto;padding:18px var(--vv-padding) 26px;background:var(--vv-paper);color:var(--vv-ink)}
  .discovery [hidden]{display:none!important}.discovery-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
  .discovery-page{--accent:var(--vv-accent);display:flex;flex-direction:column;box-sizing:border-box;min-width:0;min-height:clamp(350px,calc(100svh - 310px),680px);padding:20px 22px 22px;border:1px solid var(--vv-rule);border-top:3px solid var(--accent);border-radius:var(--vds-interface-radius-panel,16px);background:linear-gradient(155deg,color-mix(in srgb,var(--accent) 8%,var(--vv-paper)),var(--vv-paper) 78%);overflow-wrap:anywhere}
  .discovery-media:empty{display:none}.discovery-media{margin-top:12px}
  .discovery-media img{display:block;width:auto;height:auto;max-width:100%;max-height:clamp(150px,24svh,250px);object-fit:contain;border-radius:3px}
  .discovery-peer{--accent:color-mix(in srgb,#ab7934 75%,var(--vv-ink))}
  .discovery-tools,.discovery-controls,.discovery-dialog header{display:flex;align-items:center;justify-content:space-between;gap:8px}
  .discovery-controls{gap:4px}.discovery-tools small{font:600 12px/1.5 var(--vv-sans);color:var(--accent)}
  .discovery-controls output{color:var(--vv-subtle);font:12px/1.5 var(--vv-sans);font-variant-numeric:tabular-nums;margin-right:4px}
  .discovery button{color:var(--vv-accent);font:550 13px/1.5 var(--vv-sans)}.discovery button:disabled{opacity:.45;cursor:default}
  .discovery-controls button{width:34px;height:32px;padding:0;display:grid;place-items:center}.discovery-controls button:last-child{margin-left:4px}
  .discovery-controls .discovery-pick{width:auto;padding-inline:10px;white-space:nowrap}
  .discovery-controls svg{width:16px;height:16px;pointer-events:none}.discovery h3{font:600 clamp(22px,2.6vw,30px)/1.55 var(--vv-serif);margin:22px 0 10px}
  .discovery h3 a{color:var(--vv-ink);text-decoration-color:color-mix(in srgb,var(--accent) 55%,var(--vv-paper));text-underline-offset:.18em}
  .discovery-copy{margin:0;font:14px/1.9 var(--vv-sans);color:var(--vv-subtle)}.discovery .discovery-pivot,.discovery .discovery-back{align-self:flex-start;background:transparent;border:none;padding:4px 0;text-align:left}
  .discovery .discovery-pivot{color:var(--accent);margin-top:auto;padding-top:16px}.discovery .discovery-back{margin-top:9px}
  .discovery-actions{margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
  .discovery-actions .discovery-back{align-self:center;margin:0 auto 0 0}
  .discovery-actions .discovery-prompt-button{min-height:44px;padding:8px 12px;border:1px solid var(--vv-rule);border-radius:var(--vds-interface-radius-tab,999px);background:var(--vv-paper)}
  .discovery-actions .discovery-prompt-button:hover:enabled{background:var(--vv-field)}
  .discovery-actions output{font:13px/1.5 var(--vv-sans);color:var(--vv-subtle)}
  .discovery-actions output:empty{display:none}
  .discovery-actions textarea{box-sizing:border-box;width:100%;min-height:8em;padding:8px;font:14px/1.6 var(--vv-sans)}
  .discovery-dialog{box-sizing:border-box;width:min(470px,calc(100% - 30px));max-height:78vh;overflow:auto;padding:18px 20px;color:var(--vv-ink);border:1px solid var(--vv-rule);border-radius:var(--vds-interface-radius-floating,24px);background:var(--vv-paper)}
  .discovery-dialog::backdrop{background:#20332860}.discovery-dialog header strong{font:600 20px/1.5 var(--vv-serif)}.discovery-dialog input{width:100%;box-sizing:border-box;margin:12px 0 6px}.discovery-options{display:grid;max-height:44vh;overflow:auto}.discovery-options button{border:0;border-bottom:1px solid var(--vv-rule);text-align:left;padding:7px 3px;overflow-wrap:anywhere}
  @media(max-width:700px){.discovery{padding-top:12px}.discovery-grid{grid-template-columns:1fr;gap:12px}.discovery-page{min-height:clamp(260px,40svh,360px);padding:14px 14px 18px}.discovery h3{font-size:22px;margin:9px 0 6px}.discovery-copy{font-size:13px}.discovery-tools button{min-height:40px}.discovery-controls button{width:38px}}
`;
function discoveryView(model,saved,remember,signal,lifecycle){
  const wrapper=el('section');wrapper.className='discovery';
  const pages=model.pages;
  const byId=new Map(pages.map(p=>[p.id,p]));
  if(!pages.length){wrapper.append(el('p','比較できる記事がまだありません。'));return {wrapper,dispose(){}};}
  function candidates(seed){
    const key=normalize(seed.title),linked=new Set(seed.links.map(normalize));
    return pages.filter(p=>normalize(p.title)!==key&&!linked.has(normalize(p.title))&&!p.links.some(t=>normalize(t)===key)&&sim(seed.title,p.title)<0.15).map(p=>p.id);
  }
  let seed=null,pool=[],items=[],at=0;
  const past=Array.isArray(saved?.past)?saved.past.filter(s=>byId.has(s?.seed)).slice(-20):[];
  function snapshot(){return {seed:seed.id,items:[...items],at};}
  function save(){remember({...snapshot(),past:[...past]});}
  function push(){past.push(snapshot());if(past.length>20)past.shift();}
  function batch(kept=[],avoid=[]){
    const keep=new Set(kept),old=new Set(avoid),rest=pool.filter(id=>!keep.has(id));
    return [...kept,...shuffle(rest.filter(id=>!old.has(id))),...shuffle(rest.filter(id=>old.has(id)))].slice(0,3);
  }
  function changeSeed(page,snap,avoid=[]){
    seed=page;pool=candidates(seed);
    const valid=Array.isArray(snap?.items)?[...new Set(snap.items)].filter(id=>pool.includes(id)).slice(0,3):[];
    items=batch(valid,avoid);at=Math.max(0,items.indexOf(snap?.items?.[snap.at]));
  }
  const lastRead=readState('last-article');
  const recent=byId.get(lastRead?.id) || (lastRead?.title && pages.find(p=>normalize(p.title)===normalize(lastRead.title)));
  const initial=byId.get(saved?.seed)||recent||pages[Math.floor(Math.random()*pages.length)];
  changeSeed(initial,initial.id===saved?.seed?saved:null);
  const grid=el('div');grid.className='discovery-grid';wrapper.append(grid);
  const preview=routeArticlePreview(wrapper, model.readArticle, 'discovery-preview',lifecycle);
  const articles=new Map();let disposed=false;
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
  function pageCard(label,extra){
    const box=el('article');box.className='discovery-page '+extra;
    const bar=el('div');bar.className='discovery-tools';bar.append(el('small',label));
    const name=el('h3'),body=articlePreviewBody(readArticle,lines=>routeExcerpt(lines,360,6));
    body.excerpt.className='discovery-copy';body.media.className='discovery-media';
    box.append(bar,name,body.excerpt,body.media);grid.append(box);
    return {box,bar,name,body};
  }
  const left=pageCard('起点の記事','discovery-seed'),right=pageCard('比較する記事','discovery-peer');
  function display(card,page){
    const changed=card.name.dataset.page!==page.id;
    if(changed){
      card.name.dataset.page=page.id;const link=el('a',page.title);link.href=url(page.title);preview.bind(link,page);
      card.name.replaceChildren(link);
    }
    if(changed||card.needsRender||!articles.has(page.id)){
      card.needsRender=false;card.body.render(page);
    }
    return readArticle(page).catch(()=>null);
  }
  function promptArticle(label,page,data){
    const body=data?(routeExcerpt(data.lines,1000,12)||'（本文抜粋なし）'):'（本文を取得できませんでした）';
    return [label+'「'+page.title+'」',new URL(url(page.title),location.origin).href,body].join('\n');
  }
  function discoveryPrompt(a,b){
    return [
      '次の2つの記事の間に、もう1本だけ記事を書くとしたら、何を書けるでしょうか。',
      a,b,
      '1. 両記事をつなぐ第三の概念・現象・具体例を最大3案挙げてください。各案を「記事A → 間にあるもの → 記事B」で示し、それぞれの矢印がなぜつながるかを、抜粋の具体的な記述に沿って説明してください。',
      '2. 最も掘り下げたい1案を選び、間に置く記事のタイトルと冒頭の一段落を書いてください。',
      '3. その接続が成り立たなくなる条件や反例を1つ挙げ、次に確かめたい問いを1つ示してください。記事から読み取れることと、あなたの仮説を区別してください。抜粋がない箇所は資料不足として扱ってください。'
    ].join('\n\n');
  }
  const dialog=el('dialog');dialog.className='discovery-dialog';dialog.setAttribute('aria-label','起点を選ぶ');
  const header=el('header'),dismiss=action('×',()=>dialog.close());dismiss.setAttribute('aria-label','閉じる');header.append(el('strong','起点を選ぶ'),dismiss);
  const search=el('input');search.type='search';search.placeholder='記事名で検索';search.setAttribute('aria-label','起点の記事名で検索');
  const options=el('div');options.className='discovery-options';dialog.append(header,search,options);wrapper.append(dialog);
  function setSeed(page){
    if(seed.id===page.id)return;
    const former=seed.id;push();changeSeed(page,null,[former]);draw();
  }
  function searchPages(){
    const q=normalize(search.value);
    const matches=pages.filter(p=>normalize(p.title).includes(q)).sort((a,b)=>Number(normalize(b.title)===q)-Number(normalize(a.title)===q)||a.title.localeCompare(b.title,'ja')).slice(0,40);
    options.replaceChildren(...matches.map(p=>action(p.title,()=>{dialog.close();setSeed(p);})));
    if(!matches.length)options.append(el('small','一致する記事がありません。'));
  }
  search.addEventListener('input',searchPages);
  const choose=action('起点を選ぶ',()=>{preview.close();search.value='';searchPages();dialog.showModal();search.focus();});choose.className='discovery-pick';
  const controls=el('div');controls.className='discovery-controls';
  const counter=el('output');counter.setAttribute('aria-label','比較候補の位置');controls.append(counter);right.bar.append(controls);
  function move(step){at=(at+step+items.length)%items.length;draw();}
  const prev=iconButton('前の候補','m15 5-7 7 7 7',()=>move(-1)),next=iconButton('次の候補','m9 5 7 7-7 7',()=>move(1));
  const seedControls=el('div');seedControls.className='discovery-controls';
  const shuffleSeed=iconButton('起点をシャッフル',shufflePath,()=>{
    const otherPages=pages.filter(page=>page.id!==seed.id);
    if(otherPages.length)setSeed(otherPages[Math.floor(Math.random()*otherPages.length)]);
  });
  shuffleSeed.disabled=pages.length<2;seedControls.append(choose,shuffleSeed);left.bar.append(seedControls);
  const swap=iconButton('候補を入れ替える',shufflePath,()=>{
    const previous=items[at];push();items=batch([],items);
    if(previous===items[0]&&items.length>1)items.push(items.shift());at=0;draw();
  });
  controls.append(prev,next,swap);
  const pivot=action('この記事を起点に →',()=>setSeed(byId.get(items[at])));pivot.className='discovery-pivot';right.box.append(pivot);
  const back=action('← 前の組に戻る',()=>{const prior=past.pop();if(prior){changeSeed(byId.get(prior.seed),prior);draw();if(!past.length)choose.focus();}});back.className='discovery-back';
  const actions=el('div');actions.className='discovery-actions';
  const feedback=el('output');feedback.setAttribute('aria-live','polite');
  const manual=el('textarea');manual.readOnly=true;manual.hidden=true;manual.setAttribute('aria-label','手動コピー用のプロンプト');
  let version=0,readyPrompt='';
  const copyPrompt=action('ChatGPT用プロンプトをコピー',async()=>{
    if(!readyPrompt)return;
    const current=version;
    try{
      await navigator.clipboard.writeText(readyPrompt);
      if(!disposed&&current===version){manual.hidden=true;feedback.textContent='コピーしました';}
    }catch{
      if(disposed||current!==version)return;
      manual.value=readyPrompt;manual.hidden=false;manual.focus();manual.select();
      feedback.textContent='選択したプロンプトをコピーしてください。';
    }
  });
  copyPrompt.className='discovery-prompt-button';
  actions.append(back,copyPrompt,feedback,manual);wrapper.append(actions);
  function draw(){
    preview.close();const current=++version,origin=seed,peer=byId.get(items[at]);
    readyPrompt='';copyPrompt.disabled=true;feedback.textContent='';manual.hidden=true;manual.value='';
    const first=display(left,origin);
    if(peer){
      Promise.all([first,display(right,peer)]).then(([a,b])=>{
        if(disposed||current!==version)return;
        readyPrompt=discoveryPrompt(promptArticle('記事A',origin,a),promptArticle('記事B',peer,b));
        copyPrompt.disabled=false;
      });
    }
    else{
      delete right.name.dataset.page;right.body.clear();right.name.textContent='比較できる候補がありません';
      right.body.excerpt.hidden=false;right.body.excerpt.textContent='「起点を選ぶ」から、別の記事を選べます。';
    }
    counter.textContent=items.length?(at+1)+' / '+items.length:'0 / 0';prev.disabled=next.disabled=items.length<2;swap.disabled=pool.length<2;
    pivot.hidden=!peer;back.hidden=!past.length;save();
  }
  const onActivate=lifecycle?.onActivate??(start=>start(signal));
  let activated=false;
  onActivate(workSignal=>{
    if(activated)draw();
    activated=true;
    workSignal.addEventListener('abort',()=>{
      version++;preview.close();if(dialog.open)dialog.close();
      for(const [id,record] of articles)if(!record.done)articles.delete(id);
      // Invalidate stale body/image callbacks; completed article data stays cached.
      for(const card of [left,right]){card.body.clear();card.needsRender=true}
    },{once:true});
  });
  draw();return {wrapper,dispose(){disposed=true;version++;left.body.clear();right.body.clear();if(dialog.open)dialog.close();preview.dispose();}};
}

export function mount(panel, model, signal,lifecycle) {
  const {body,setSummary} = frame(panel, '発見', discoveryCss);
  setSummary('直接のリンクがない記事を、二つ並べて読む。');
  const view = discoveryView(model, readState('discovery'), state => saveState('discovery', state),signal,lifecycle);
  body.append(view.wrapper);
  signal.addEventListener('abort', () => view.dispose(), {once:true});
}
