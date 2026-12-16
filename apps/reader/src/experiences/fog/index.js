import {loadFogBatch,createFogDisclosure} from './model.js?v=fog1';
import {createFogRenderer,FOG_DURATION} from './motion.js?v=fog1';

const easing='cubic-bezier(0.22,1,0.36,1)';
function node(parent,tag,cls,text){
  const el=parent.ownerDocument.createElement(tag);if(cls)el.className=cls;
  if(text)el.textContent=text;parent.append(el);return el;
}
function action(parent,label,run,cls='fog-action'){
  const el=node(parent,'button',cls,label);el.type='button';el.addEventListener('click',run);return el;
}
function box(parent,cls){return node(parent,'div',cls)}
function show(el,visible){el.hidden=!visible}
function makeContext(parent,direction,activate){
  const wrapper=box(parent,'fog-context fog-'+direction);
  const button=action(wrapper,direction==='before'?'前の文脈へ':'後の文脈へ',()=>activate(direction),'fog-approach');
  const text=node(wrapper,'p','fog-context-text');text.hidden=true;
  return {button,text};
}

export function mountFog(panel,pages,ctx){
  const {signal,lifecycle,readPage,routeExcerpt,sourceURL}=ctx;
  function activate(active){
    const disclosure=createFogDisclosure();
    const scene=panel.ownerDocument.createElement('div');scene.className='fog-scene';panel.replaceChildren(scene);
    const header=box(scene,'fog-header');
    const prompt=node(header,'p','fog-hint','気になる言葉に近づく。');
    const tools=box(header,'fog-tools');
    const field=box(scene,'fog-field');field.setAttribute('aria-label','霧の中の知識');
    const canvas=node(field,'canvas','fog-canvas');canvas.setAttribute('aria-hidden','true');
    const renderer=createFogRenderer(canvas,field,active);
    const pockets=box(field,'fog-pockets');pockets.setAttribute('role','group');pockets.setAttribute('aria-label','知識の断片');
    const focus=box(field,'fog-focus');focus.hidden=true;
    const above=makeContext(focus,'before',reveal);
    const fragment=node(focus,'p','fog-fragment');
    const below=makeContext(focus,'after',reveal);
    const footer=box(scene,'fog-footer');footer.hidden=true;
    const title=node(footer,'h2','fog-title');title.hidden=true;
    const footActions=box(footer,'fog-footer-actions');
    action(footActions,'離れる',retreat);
    const clearButton=action(footActions,'霧を晴らす',clearFog);
    const read=node(footActions,'a','fog-action fog-read','試読する');read.hidden=true;
    const source=node(footActions,'a','fog-action','元の記事');source.target='_blank';source.rel='noopener noreferrer';source.hidden=true;
    const status=node(scene,'p','fog-status');status.setAttribute('role','status');status.hidden=true;
    const live=node(scene,'p','fog-sr');live.setAttribute('aria-live','polite');
    let encounters=[],loadingRequest=null,shown={before:false,after:false,title:false},selected=null;
    const runningAnimations=new Set();

    function animate(element,frames,duration,delay=0){
      if(!renderer.motionAllowed||document.hidden)return;
      for(const old of element.getAnimations())old.cancel();
      const animation=element.animate(frames,{duration,delay,easing,fill:'backwards'});
      runningAnimations.add(animation);
      animation.finished.then(()=>runningAnimations.delete(animation),()=>runningAnimations.delete(animation));
    }
    function cancelAnimations(){
      for(const animation of runningAnimations)animation.cancel();
      runningAnimations.clear();
    }
    function setContext(part,opened,value,already,animateIn){
      show(part.button,!opened);show(part.text,opened);
      part.text.textContent=opened?value:'';
      if(opened&&!already&&animateIn)animate(part.text,[{opacity:0},{opacity:1}],500,300);
    }
    function renderState(duration,announce=''){
      const state=disclosure.state;
      if(!selected){
        show(focus,false);show(footer,false);show(pockets,true);
        prompt.textContent='気になる言葉に近づく。';
        renderer.transition({focus:0,before:0,after:0,clear:0,cover:0},duration);
        scene.dataset.fogPhase='overview';shown={before:false,after:false,title:false};
        if(announce)live.textContent=announce;return;
      }
      show(pockets,false);show(focus,true);show(footer,true);
      fragment.textContent=selected.fragment;
      setContext(above,state.before,selected.before,shown.before,true);
      setContext(below,state.after,selected.after,shown.after,true);
      show(title,state.title);title.textContent=state.title?selected.title:'';
      show(read,state.title);show(source,state.title);show(clearButton,!state.title);
      if(state.title){
        read.href='#shidoku/'+selected.id;source.href=sourceURL(selected.title);
        if(!shown.title)animate(title,[{opacity:0},{opacity:1}],600,350);
      }else{read.removeAttribute('href');source.removeAttribute('href')}
      prompt.textContent=state.title?'霧が晴れた。':'';
      scene.dataset.fogPhase=state.title?'clear':state.before&&state.after?'outline':state.before||state.after?'context':'focus';
      renderer.transition({focus:1,before:Number(state.before),after:Number(state.after),clear:Number(state.title),cover:0},duration);
      shown=state;if(announce)live.textContent=announce;
    }
    function choose(article,origin){
      const bounds=origin.getBoundingClientRect();
      disclosure.select(article.id);selected=article;shown={before:false,after:false,title:false};
      renderState(FOG_DURATION.focus,'断片に接近しました。');
      const target=fragment.getBoundingClientRect(),dx=bounds.left+bounds.width/2-target.left-target.width/2,dy=bounds.top+bounds.height/2-target.top-target.height/2;
      animate(fragment,[{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],FOG_DURATION.focus);
      above.button.focus({preventScroll:true});
    }
    function reveal(direction){
      if(!disclosure.reveal(direction))return;
      renderState(FOG_DURATION.context,direction==='before'?'前の文脈が現れました。':'後の文脈が現れました。');
      // Focus must not remain on the control that was replaced by its paragraph.
      const next=direction==='before'?below.button:above.button;
      (next.hidden?clearButton:next).focus({preventScroll:true});
    }
    function retreat(){
      if(!disclosure.retreat())return;
      cancelAnimations();
      const previous=selected;
      if(disclosure.selection===null)selected=null;
      renderState(FOG_DURATION.retreat,'一つ前の認識状態に戻りました。');
      if(!selected){
        const target=[...pockets.querySelectorAll('button')].find(b=>b.dataset.encounter===previous?.id);
        target?.focus({preventScroll:true});animate(pockets,[{opacity:0},{opacity:1}],FOG_DURATION.retreat);
      }
    }
    function clearFog(){
      if(!disclosure.clear())return;
      renderState(FOG_DURATION.clear,'タイトルと出典が現れました。');
      read.focus({preventScroll:true});
    }
    function renderPockets(){
      pockets.replaceChildren();
      for(const article of encounters){
        const item=action(pockets,article.fragment,()=>choose(article,item),'fog-pocket');
        item.dataset.encounter=article.id;
      }
      pockets.dataset.count=String(encounters.length);scene.dataset.fogPhase='overview';
    }
    async function newFog(initial=false){
      loadingRequest?.abort();const request=new AbortController();loadingRequest=request;
      const work=AbortSignal.any([active,request.signal]),excluded=new Set(encounters.map(a=>a.id));
      cancelAnimations();selected=null;disclosure.reset();shown={before:false,after:false,title:false};
      show(focus,false);show(footer,false);show(pockets,false);show(status,true);status.textContent='霧の中の言葉を探しています…';scene.dataset.fogPhase='loading';
      prompt.textContent='';renderer.transition({focus:0,before:0,after:0,clear:0,cover:initial?0:.68},0);
      if(!initial)renderer.transition({cover:1},FOG_DURATION.newCover);
      try{
        const next=await loadFogBatch(pages,{readPage,routeExcerpt,signal:work,excluded});
        work.throwIfAborted();encounters=next;
        renderPockets();show(status,!encounters.length);status.textContent=encounters.length?'':'前後の文脈を持つ断片を見つけられませんでした。別の霧を試してください。';
        renderState(initial?0:FOG_DURATION.newReveal);
        if(!initial)animate(pockets,[{opacity:0},{opacity:1}],FOG_DURATION.newReveal);
        if(encounters.length)live.textContent='新しい断片が現れました。';
      }catch(error){
        if(work.aborted)return;
        console.error('vivia fog: encounter load failed',error);
        status.textContent='霧の中の言葉を読み込めませんでした。別の霧を試してください。';
        renderer.transition({cover:0},FOG_DURATION.newReveal);
      }
    }
    const pause=action(tools,'霧の動きを止める',()=>{
      renderer.pause(!renderer.paused);
      pause.textContent=renderer.paused?'霧を動かす':'霧の動きを止める';
      pause.setAttribute('aria-pressed',String(renderer.paused));if(renderer.paused)cancelAnimations();
    });
    pause.setAttribute('aria-pressed','false');
    action(tools,'別の霧',()=>newFog());
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    function syncReduced(){pause.disabled=reduced.matches;if(reduced.matches)cancelAnimations()}
    reduced.addEventListener('change',syncReduced,{signal:active});syncReduced();
    active.addEventListener('abort',()=>{loadingRequest?.abort();cancelAnimations();panel.replaceChildren()},{once:true});
    window.addEventListener('pagehide',()=>{loadingRequest?.abort();cancelAnimations();disclosure.reset();selected=null;renderState(0)},{signal:active});
    newFog(true);
  }
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
