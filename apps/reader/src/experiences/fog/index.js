import {loadFogPool} from './model.js?v=situated2';
import {createFogRenderer} from './motion.js?v=situated2';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {createWordField,worldPose,projectPoint,transmittance,visibilityState,advanceVisibility,bounds,inside,clampPoint,selectVisible,WORDS} from './entity-field.js?v=situated2';

// Only a world clock, seed and previous pool survive activation; no storage.
const memory={seed:Math.floor(Math.random()*2**32),activeTimeMs:0,lastOfferedIds:new Set()};
function node(parent,tag,cls,text=''){
  const el=parent.ownerDocument.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
export function mountFog(panel,pages,ctx){
  const {signal,lifecycle,readPage,routeExcerpt,fogMotion}=ctx;
  function activate(active){
    panel.replaceChildren();const scene=node(panel,'div','fog-scene');
    const canvas=node(scene,'canvas','fog-canvas');canvas.setAttribute('aria-hidden','true');
    const status=node(scene,'div','fog-status');status.setAttribute('role','status');status.hidden=true;
    attachFullscreen({scene,root:panel,signal:active,label:'霧中',bleed:true,over:true});
    let entries=[],held=null,pointer=null,focused=null,request=null,timer=null,tick=null,measuredWidth=0,scrollFallback=false;
    const visible=e=>!e.el.hidden;
    const protectedEntry=e=>e===held||e===focused||e===pointer;
    function latch(e){if(e?.display&&!e.latch)e.latch={...e.display}}
    function release(e){
      if(!e||protectedEntry(e)||!e.latch)return;
      if(tick){const p=projectPoint(worldPose(e.entity,tick.timeMs/1000),tick.width,tick.height);
        if(Math.hypot(p.x-e.latch.x,p.y-e.latch.y)>12){e.state=visibilityState();e.el.hidden=true}}
      e.latch=null;
    }
    function disclose(e,on){
      e.button.setAttribute('aria-expanded',String(on));
      e.title.hidden=!on;e.title.textContent=on?e.entity.article.title:'';
      if(on)e.title.href='#shidoku/'+e.entity.article.id;else e.title.removeAttribute('href');
    }
    function hold(e){
      const old=held;held=old===e?null:e;
      if(old){disclose(old,false);release(old)}
      if(held){latch(held);disclose(held,true)}
      render();
    }
    function add(entity){
      const el=node(scene,'article','fog-entity');el.hidden=true;el.dataset.fogId=entity.article.id;el.dataset.band=String(entity.band);
      const button=node(el,'button','fog-fragment',entity.article.fragment);button.type='button';
      const title=node(el,'a','fog-title');title.id='fog-title-'+entity.slot;title.hidden=true;
      button.setAttribute('aria-controls',title.id);button.setAttribute('aria-expanded','false');
      const e={entity,el,button,title,state:visibilityState(),latch:null,display:null,size:null};
      button.addEventListener('pointerdown',()=>{const old=pointer;pointer=e;latch(e);if(old!==e)release(old)},{signal:active});
      button.addEventListener('click',()=>{latch(e);hold(e);pointer=null;release(e)},{signal:active});
      el.addEventListener('focusin',()=>{const old=focused;focused=e;latch(e);if(old!==e)release(old)},{signal:active});
      el.addEventListener('focusout',event=>{if(el.contains(event.relatedTarget))return;if(focused===e)focused=null;release(e)},{signal:active});
      el.addEventListener('keydown',event=>{if(event.key==='Escape'&&held){event.preventDefault();const old=held;old.button.focus();held=null;disclose(old,false);release(old);render()}},{signal:active});
      return e;
    }
    function measure(){
      if(!entries.length)return;
      measuredWidth=scene.clientWidth;
      for(const e of entries){
        const probe=e.el.cloneNode(true);probe.inert=true;probe.setAttribute('aria-hidden','true');probe.hidden=false;
        probe.style.removeProperty('width');probe.classList.add('fog-measuring');
        const button=probe.querySelector('button'),title=probe.querySelector('a');
        button.removeAttribute('aria-controls');title.removeAttribute('id');title.removeAttribute('href');
        title.hidden=false;title.textContent=e.entity.article.title;scene.append(probe);
        const w=probe.getBoundingClientRect().width,h=button.getBoundingClientRect().height;
        const gap=measuredWidth<=540?16:24;
        e.size={w,h,tail:gap+title.getBoundingClientRect().height};probe.remove();e.el.style.width=w+'px';
      }
    }
    function render(){
      if(!tick||!entries.length||active.aborted)return;
      const {timeMs,width:w,height:h,volume,moving}=tick;
      if(!w||!h)return;
      if(measuredWidth!==w||entries.some(e=>!e.size))measure();
      const candidates=entries.map(e=>{
        const pose=worldPose(e.entity,timeMs/1000),p=projectPoint(pose,w,h),T=transmittance(volume,pose,timeMs/1000);
        const previous=visible(e),isProtected=protectedEntry(e);
        const natural=advanceVisibility(e.state,T,timeMs);
        const point=e.latch?clampPoint(e.latch,e.size,w,h):p;
        return {e,point,T,slot:e.entity.slot,eligible:natural||(!moving&&T>=WORDS.enter),previous,protected:isProtected,rect:bounds(point,e.size)};
      });
      let chosen=selectVisible(candidates,w,h);
      // A frozen field cannot wait for the future. Supply a readable snapshot only when needed.
      if(!moving&&!chosen.length){
        const fit=candidates.find(c=>c.previous&&inside(c.rect,w,h,8))??candidates.find(c=>inside(c.rect,w,h,8))??candidates.find(c=>c.e.size.w<=w-16&&c.e.size.h+c.e.size.tail<=h-16);
        if(fit){fit.point=clampPoint(fit.point,fit.e.size,w,h);fit.rect=bounds(fit.point,fit.e.size);chosen=[fit]}
        else chosen=[candidates[0]];

      }
      // Extreme zoom/short viewport: keep focused text and link accessible rather than clipping.
      if(!chosen.length&&candidates.every(c=>c.e.size.h+c.e.size.tail>h-16)){chosen=[candidates[0]];chosen[0].protected=true}
      const oversized=chosen.find(c=>!inside(c.rect,w,h,0));
      if(oversized&&(oversized.protected||!moving)){
        chosen=[oversized];scrollFallback=true;
      }else scrollFallback=false;
      scene.classList.toggle('fog-accessible-layout',scrollFallback);
      const selected=new Map(chosen.map(c=>[c.e,c]));
      for(const c of candidates){
        const e=c.e,chosenItem=selected.get(e);
        e.el.hidden=!chosenItem;
        if(!chosenItem)continue;
        e.display={...chosenItem.point};if(e.latch)e.latch={...e.display};
        e.el.style.transform='translate3d('+(e.display.x-e.size.w/2)+'px,'+(e.display.y-e.size.h/2)+'px,0)';
      }
      scene.dataset.fogVisible=String(chosen.length);
      scene.dataset.fogPhase=held?'held':'field';
    }
    createFogRenderer(canvas,scene,active,memory,fogMotion,frame=>{tick=frame;render()});
    window.addEventListener('pointerup',()=>{const old=pointer;queueMicrotask(()=>{if(pointer===old){pointer=null;release(old)}})},{signal:active});
    window.addEventListener('pointercancel',()=>{const old=pointer;pointer=null;release(old)},{signal:active});
    document.fonts?.ready.then(()=>{if(!active.aborted){measure();render()}});
    function message(text,retry=false){
      status.hidden=false;status.replaceChildren();node(status,'p','',text);
      if(retry){const b=node(status,'button','fog-retry','再試行');b.type='button';b.onclick=load}
    }
    function clear(){
      request?.abort();clearTimeout(timer);for(const e of entries)e.el.remove();entries=[];held=pointer=focused=null;
      status.hidden=true;scene.classList.remove('fog-accessible-layout');scene.dataset.fogPool='0';scene.dataset.fogVisible='0';
    }
    async function load(){
      clear();request=new AbortController();const work=AbortSignal.any([active,request.signal]);
      scene.dataset.fogPhase='loading';timer=setTimeout(()=>message('言葉を探しています…'),500);
      try{
        const pool=await loadFogPool(pages,{readPage,routeExcerpt,signal:work,excluded:memory.lastOfferedIds});
        work.throwIfAborted();clearTimeout(timer);status.hidden=true;
        if(!pool.length){scene.dataset.fogPhase='empty';message('今回の範囲では断片が見つかりませんでした。',true);return}
        memory.lastOfferedIds=new Set(pool.map(p=>p.id));
        entries=createWordField(pool,memory.seed).map(add);
        scene.dataset.fogPool=String(entries.length);measure();render();
      }catch(error){
        if(work.aborted)return;clearTimeout(timer);scene.dataset.fogPhase='error';message('言葉を読み込めませんでした。',true);
      }
    }
    active.addEventListener('abort',()=>{clear();panel.replaceChildren()},{once:true});
    window.addEventListener('pagehide',clear,{signal:active});
    window.addEventListener('pageshow',event=>{if(event.persisted)load()},{signal:active});
    load();
  }
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
