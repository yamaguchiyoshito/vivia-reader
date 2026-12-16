import {loadFogEncounter} from './model.js?v=situated1';
import {createFogRenderer} from './motion.js?v=situated1';

// World time survives tab changes; an encounter and its disclosure do not.
const memory={seed:Math.floor(Math.random()*2**32),activeTimeMs:0,lastOfferedId:null};
function node(parent,tag,cls,text=''){
  const el=parent.ownerDocument.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
function measure(scene,article,encounter){
  const mobile=scene.clientWidth<=540,P=mobile?20:32,G=mobile?20:40;
  const box=node(article,'div','fog-measure');box.setAttribute('aria-hidden','true');box.inert=true;
  const heights=['before','fragment','after','title'].map(key=>{
    const element=node(box,key==='fragment'?'button':key==='title'?'a':'p',key==='fragment'?'fog-fragment':key==='title'?'fog-title':'fog-context-text',encounter[key]);
    return element.getBoundingClientRect().height;
  });box.remove();
  const [A,F,D,T]=heights,H=Math.max(240,innerHeight-document.querySelector('.masthead').getBoundingClientRect().height-24);
  const y=Math.max(H/2,P+A+G+F/2),top=y-F/2,bottom=y+F/2;
  scene.style.height=Math.ceil(Math.max(H,bottom+G+D+24+T+P))+'px';
  for(const [cls,position] of [['.fog-before',top-G-A],['.fog-fragment',top],['.fog-after',bottom+G],['.fog-title',bottom+G+D+24]])
    article.querySelector(cls).style.top=position+'px';
}
export function mountFog(panel,pages,ctx){
  const {signal,lifecycle,readPage,routeExcerpt,fogMotion}=ctx;
  function activate(active){
    panel.replaceChildren();const scene=node(panel,'div','fog-scene');
    const canvas=node(scene,'canvas','fog-canvas');canvas.setAttribute('aria-hidden','true');
    const article=node(scene,'article','fog-article');article.hidden=true;
    const above=node(article,'p','fog-before fog-context-text');above.id='fog-before';
    const fragment=node(article,'button','fog-fragment');fragment.type='button';
    fragment.setAttribute('aria-controls','fog-before fog-after fog-title');
    const below=node(article,'p','fog-after fog-context-text');below.id='fog-after';
    const title=node(article,'a','fog-title fog-read');title.id='fog-title';
    const status=node(scene,'div','fog-status');status.setAttribute('role','status');status.hidden=true;
    let encounter=null,expanded=false,request=null,timer=null,resizeWidth=0;
    createFogRenderer(canvas,scene,active,memory,fogMotion);
    function disclosure(value){
      expanded=value;fragment.setAttribute('aria-expanded',String(value));
      for(const [el,key] of [[above,'before'],[below,'after'],[title,'title']]){
        el.hidden=!value;el.textContent=value?encounter[key]:'';
      }
      if(value)title.href='#shidoku/'+encounter.id;else title.removeAttribute('href');
      scene.dataset.fogPhase=value?'context':'fragment';
    }
    fragment.addEventListener('click',()=>{if(encounter)disclosure(!expanded)});
    function layout(){if(encounter&&!article.hidden)measure(scene,article,encounter)}
    const ro=new ResizeObserver(()=>{if(scene.clientWidth!==resizeWidth){resizeWidth=scene.clientWidth;layout()}});ro.observe(scene);
    window.addEventListener('resize',layout,{signal:active});
    document.fonts?.ready.then(()=>{if(!active.aborted)layout()});
    function message(text,retry=false){
      status.hidden=false;status.replaceChildren();node(status,'p','',text);
      if(retry){const b=node(status,'button','fog-retry','再試行');b.type='button';b.onclick=load}
    }
    function clear(){
      request?.abort();clearTimeout(timer);encounter=null;expanded=false;
      article.hidden=true;fragment.textContent='';fragment.setAttribute('aria-expanded','false');
      for(const el of [above,below,title]){el.textContent='';el.hidden=true}title.removeAttribute('href');
      status.hidden=true;scene.style.removeProperty('height');
    }
    async function load(){
      clear();request=new AbortController();const work=AbortSignal.any([active,request.signal]);
      scene.dataset.fogPhase='loading';timer=setTimeout(()=>message('言葉を探しています…'),500);
      try{
        const value=await loadFogEncounter(pages,{readPage,routeExcerpt,signal:work,excluded:new Set([memory.lastOfferedId])});
        work.throwIfAborted();clearTimeout(timer);status.hidden=true;
        if(!value){scene.dataset.fogPhase='empty';message('今回の範囲では断片が見つかりませんでした。',true);return}
        encounter=value;memory.lastOfferedId=value.id;fragment.textContent=value.fragment;
        article.hidden=false;disclosure(false);layout();
      }catch(error){
        if(work.aborted)return;clearTimeout(timer);scene.dataset.fogPhase='error';message('言葉を読み込めませんでした。',true);
      }
    }
    active.addEventListener('abort',()=>{clear();ro.disconnect();panel.replaceChildren()},{once:true});
    window.addEventListener('pagehide',clear,{signal:active});
    window.addEventListener('pageshow',event=>{if(event.persisted)load()},{signal:active});
    load();
  }
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
