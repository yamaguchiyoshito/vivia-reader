import {traceModel,getHits,W,H,MODES,SUGGESTIONS,clamp} from './model.js?v=traces1';
import {createRenderer} from './render.js?v=traces1';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {STYLE} from './style.js?v=traces2';

export function mountTraces(panel,{shelf,named,unnamed,catalog},{signal,lifecycle}){
 const doc=panel.ownerDocument,view=doc.defaultView,model=traceModel(shelf,named,unnamed,catalog);
 const el=(tag,cls='',text='')=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const host=el('div'),root=host.attachShadow({mode:'open'}),style=el('style','',STYLE),scene=el('section','traces');
 scene.innerHTML=`<header class="traces-head"><h2>痕</h2><p data-traces-summary></p><button data-list aria-expanded="false" title="記事一覧">記事一覧</button></header>
 <div class="traces-controls"><form><label for="traces-term">言葉</label><input id="traces-term" list="traces-words" maxlength="60" required autocomplete="off"><datalist id="traces-words"></datalist><button type="submit">描く</button></form><div class="traces-presets" aria-label="候補語"></div></div>
 <div class="traces-controls"><div class="traces-modes" aria-label="生成方式"></div><button data-compare aria-pressed="false">4方式を比較</button><div class="traces-view"><button data-zoom-out aria-label="縮小" title="縮小">−</button><button data-zoom-in aria-label="拡大" title="拡大">＋</button><button data-reset title="全景へ戻る">全景</button></div></div>
 <div class="traces-art" data-traces-ready="false" aria-busy="true"></div>
 <div class="traces-time"><button data-play aria-label="堆積を再生" title="堆積を再生">▶</button><input data-time type="range" aria-label="記事作成日"><output data-date></output></div>
 <div class="traces-detail" hidden></div><div class="traces-list" hidden><h3>痕跡の由来</h3><ul></ul></div>
 <p class="traces-status" role="status" aria-live="polite"></p>
 <details><summary>読み方と出典</summary><p>公開の題名・保存済み抜粋をNFKC正規化した部分一致。一記事につき一痕跡、作成日順。文字の位置・形状・色は造形のためで、重要度ではありません。乗算は減法混色の近似です。日付は現在の記録の作成日で、過去の編集履歴ではありません。ドラッグ・ホイール・拡大ボタンで近づき、痕跡または記事一覧から原文へ。全方式で集合・日付・視点を共有します。データの書き込み・追跡は行いません。</p><p data-coverage></p></details>`;
 root.append(style,scene);panel.replaceChildren(host);
 const $=q=>scene.querySelector(q),art=$('.traces-art'),status=$('.traces-status'),time=$('[data-time]');
 const renderer=createRenderer(doc),state={term:'認識',matches:[],visible:[],index:Math.max(0,model.dates.length-1),mode:'layers',compare:false,selected:null,zoom:1,panX:0,panY:0};
 const frames=frameScheduler.client('traces',signal,()=>!!active&&!active.aborted);
 let active=null,job=null,canvases=[],readyScenes=new Map(),frame=0,playTimer=0,playing=false,observer=null;
 const options=$('#traces-words');for(const term of model.candidates){const opt=el('option');opt.value=term;options.append(opt)}
 $('[data-coverage]').textContent=model.books.length+'記事（作成日不明・無効等の除外 '+model.excluded+'件）。候補索引は選択の補助のみ。';
 function redraw(){if(!active||active.aborted)return;for(const c of canvases)renderer.draw(c.canvas,readyScenes.get(c.mode),state)}
 function schedule(){if(!frame)frame=frames.request(()=>{frame=0;redraw()})}
 function stopJob(){job?.abort();job=null}
 function stopPlay(){playing=false;view.clearTimeout(playTimer);playTimer=0;$('[data-play]').textContent='▶';$('[data-play]').setAttribute('aria-label','堆積を再生');$('[data-play]').title='堆積を再生'}
 function selectedArticle(){return state.visible.find(b=>b.id===state.selected)}
 function detail(){
  const b=selectedArticle(),node=$('.traces-detail');node.hidden=!b;node.replaceChildren();if(!b)return;
  const row=el('div','traces-detail-head'),title=el('h3','',b.title),close=el('button','','閉じる');close.onclick=()=>{state.selected=null;detail();renderList();schedule()};row.append(title,close);
  const info=el('p','traces-meta',b.date+' ・ '+b.occ+'回の文字列一致');
  const p=el('p','',b.excerpt||'保存済み抜粋なし');
  const link=el('a','','原文を開く ↗');link.href=sourceURL(b.title);link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label','原文を新しいタブで開く');
  node.append(row,info,p);
  if(model.reviewed.has(b.id)){const trial=el('a','','試読');trial.href='#shidoku/'+b.id;node.append(trial,doc.createTextNode('　'))}
  node.append(link);
 }
 function select(id){state.selected=id;detail();renderList();schedule()}
 function renderList(){
  const list=$('.traces-list ul');list.replaceChildren();
  if($('.traces-list').hidden)return;
  for(const b of [...state.visible].reverse()){
   const li=el('li'),btn=el('button');btn.dataset.id=b.id;btn.setAttribute('aria-current',String(b.id===state.selected));
   btn.append(el('span','',b.title),el('small','',b.date+' ・ '+(b.both?'題名・抜粋':b.source==='title'?'題名':'抜粋')));btn.onclick=()=>select(b.id);li.append(btn);list.append(li)
  }
  if(!state.visible.length)list.append(el('li','','該当する記事がありません。'));
 }
 function updateMetrics(){
  state.visible=state.matches.filter(b=>b.di<=state.index);
  if(!selectedArticle())state.selected=null;
  $('[data-traces-summary]').textContent=state.term+' — '+state.visible.length+' / '+state.matches.length+'記事';
  time.max=Math.max(0,model.dates.length-1);time.value=state.index;time.disabled=model.dates.length<2;
  $('[data-date]').textContent=model.dates[state.index]??'日付なし';
  $('[data-play]').disabled=model.dates.length<2;
  renderList();detail();
 }
 function choose(term){
  term=term.trim();if(!term)return;stopPlay();state.term=term;state.matches=getHits(model.books,term);state.index=Math.max(0,model.dates.length-1);
  state.selected=null;state.zoom=1;state.panX=state.panY=0;$('#traces-term').value=term;presetState();updateMetrics();request();
 }
 function presetState(){for(const btn of $('.traces-presets').children)btn.setAttribute('aria-pressed',String(btn.textContent===state.term))}
 function modeState(){for(const btn of $('.traces-modes').children)btn.setAttribute('aria-pressed',String(!state.compare&&btn.dataset.mode===state.mode));$('[data-compare]').setAttribute('aria-pressed',String(state.compare))}
 function position(canvas,e){
  const r=canvas.getBoundingClientRect(),f=canvas._transform;if(!f)return null;
  const x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;
  return {x:((x-f.ox)/f.s-W/2-state.panX)/state.zoom+W/2,y:((y-f.oy)/f.s-H/2-state.panY)/state.zoom+H/2};
 }
 function pick(canvas,e){
  const p=position(canvas,e);if(!p)return;
  const list=canvas.markData??[];for(let i=list.length-1;i>=0;i--){const m=list[i],dx=p.x-m.x,dy=p.y-m.y;
   if(Math.abs(dx*Math.cos(m.rot)+dy*Math.sin(m.rot))<=m.width/2+4&&Math.abs(-dx*Math.sin(m.rot)+dy*Math.cos(m.rot))<=m.height/2+4){select(m.id);return}}
 }
 function setupCanvas(canvas){
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,px:state.panX,py:state.panY,moved:false};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;
   if(drag.moved){const factor=W/canvas.getBoundingClientRect().width;state.panX=clamp(drag.px+dx*factor,-W*state.zoom,W*state.zoom);state.panY=clamp(drag.py+dy*factor,-H*state.zoom,H*state.zoom);schedule()}});
  canvas.addEventListener('pointerup',e=>{if(drag&&!drag.moved)pick(canvas,e);drag=null});canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.15:1/1.15)},{passive:false});
 }
 function zoom(v){state.zoom=clamp(state.zoom*v,1,6);if(state.zoom===1)state.panX=state.panY=0;schedule()}
 function createPanels(){
  observer?.disconnect();art.replaceChildren();art.classList.toggle('compare',state.compare);canvases=[];
  for(const m of state.compare?MODES:MODES.filter(x=>x.id===state.mode)){
   const figure=el('figure'),canvas=el('canvas'),cap=el('figcaption','',m.label);
   canvas.setAttribute('role','img');canvas.setAttribute('aria-label',m.label+'の生成絵画。記事一覧からも選択できます。');
   canvas.dataset.mode=m.id;figure.append(canvas,cap);art.append(figure);canvases.push({canvas,mode:m.id});setupCanvas(canvas);observer?.observe(canvas)
  }
  modeState();request();
 }
 // Complete each material before revealing it; all comparison panels commit together.
 async function request(){
  stopJob();if(!active||active.aborted)return;
  const local=new AbortController();job=local;
  readyScenes=new Map();art.dataset.tracesReady='false';art.setAttribute('aria-busy','true');status.textContent='生成中…';redraw();
  const started=performance.now(),{term,index,visible}=state;
  try{
   const result=new Map();
   for(const {mode} of canvases){const rendered=await renderer.sceneFor(mode,term,index,model.dates,visible,local.signal);result.set(mode,rendered)}
   if(local.signal.aborted||active?.aborted||job!==local)return;
   readyScenes=result;redraw();art.dataset.tracesReady='true';art.dataset.renderMs=(performance.now()-started).toFixed(1);art.setAttribute('aria-busy','false');
   status.textContent=state.visible.length?MODES.find(x=>x.id===state.mode).desc:'この日付・語彙に一致する記事はありません。語彙や日付を変更してください。';
  }catch(e){
   if(local.signal.aborted)return;art.setAttribute('aria-busy','false');status.textContent='絵画を生成できませんでした。描くボタンで再試行できます。';console.error('traces render failed',e);stopPlay();
  }
  if(job===local)job=null;
  if(playing&&active&&!active.aborted){if(state.index>=model.dates.length-1)stopPlay();else playTimer=view.setTimeout(()=>{state.index++;updateMetrics();request()},380)}
 }
 for(const t of SUGGESTIONS){const btn=el('button','',t);btn.onclick=()=>choose(t);$('.traces-presets').append(btn)}
 for(const m of MODES){const btn=el('button','',m.label);btn.dataset.mode=m.id;btn.onclick=()=>{stopPlay();state.mode=m.id;state.compare=false;createPanels()};$('.traces-modes').append(btn)}
 $('form').onsubmit=e=>{e.preventDefault();choose($('#traces-term').value)};
 $('[data-compare]').onclick=()=>{stopPlay();state.compare=!state.compare;createPanels()};
 $('[data-zoom-in]').onclick=()=>zoom(1.3);$('[data-zoom-out]').onclick=()=>zoom(1/1.3);$('[data-reset]').onclick=()=>{state.zoom=1;state.panX=state.panY=0;schedule()};
 $('[data-list]').onclick=()=>{const node=$('.traces-list');node.hidden=!node.hidden;$('[data-list]').setAttribute('aria-expanded',String(!node.hidden));renderList()};
 time.oninput=()=>{stopPlay();state.index=Number(time.value);updateMetrics();request()};
 $('[data-play]').onclick=()=>{if(playing){stopPlay();return}playing=true;$('[data-play]').textContent='Ⅱ';$('[data-play]').setAttribute('aria-label','一時停止');$('[data-play]').title='一時停止';
   if(state.index>=model.dates.length-1)state.index=0;updateMetrics();request()};
 attachFullscreen({scene,head:$('.traces-head'),root,signal,lifecycle,label:'痕',sheet:false,onChange:schedule});
 state.matches=getHits(model.books,state.term);$('#traces-term').value=state.term;presetState();updateMetrics();
 lifecycle.onActivate(activeSignal=>{
  active=activeSignal;observer=new view.ResizeObserver(schedule);
  const visibility=()=>{if(doc.hidden){stopPlay();stopJob()}else request()};
  doc.addEventListener('visibilitychange',visibility,{signal:activeSignal});
  activeSignal.addEventListener('abort',()=>{stopJob();stopPlay();observer?.disconnect();observer=null;frames.cancelAll();frame=0;active=null},{once:true});
  createPanels();
 });
 signal.addEventListener('abort',()=>{stopJob();stopPlay();renderer.clear()},{once:true});
}
