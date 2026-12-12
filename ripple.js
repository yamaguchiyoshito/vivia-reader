import {RIPPLE_SPEC as spec,buildGraph,planRipple,formatPath,pickPair} from './ripple-model.js?v=vds040';
import {atmosphericState,createAmbientClock,AMBIENT_SPEC} from './ambient.js?v=vds030';
import {sourceURL} from './articles.js';

const styles=`
:host{display:block;--paper:#F5F5ED;--sage:#DCE4D4;--ink:#263D30;--muted:#46614C;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:var(--ink);font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.wrap{padding:clamp(12px,2vw,24px)}
h2,h3,p{margin:0}
.intro{display:flex;gap:16px;align-items:baseline;flex-wrap:wrap;margin-bottom:16px}
.intro h2{font:400 24px/1.4 var(--serif);letter-spacing:.06em}
.intro p,.notes{font:13px/1.6 var(--sans);color:var(--muted)}
button,select,a{font:inherit;color:inherit}button,select{min-height:44px}
button{cursor:pointer;border:0;background:var(--sage);border-radius:999px;padding:8px 16px;font-weight:500}
button:hover:not(:disabled){background:#C8D8C4}button:disabled{opacity:.45;cursor:default}
button:focus-visible,select:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--muted);outline-offset:3px}
a{text-underline-offset:4px}
select{background:var(--paper);border:1px solid var(--muted);border-radius:8px;padding:7px 10px;max-width:100%;width:100%;font-size:13px}
.toolbar{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:12px;align-items:end;padding-bottom:16px}
.field{min-width:0}.field label{display:block;font-size:12px;color:var(--muted);margin-bottom:4px}
.primary{background:#354C3D;color:white}.primary:hover:not(:disabled){background:#263D30}
.tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.icon{width:44px;height:44px;min-width:44px;padding:0;display:grid;place-items:center}
.icon svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(240px,270px);gap:16px;align-items:start}
.layout>div{min-width:0}
.pond{position:relative;height:clamp(430px,64dvh,690px);min-width:0;border-radius:16px;overflow:hidden;isolation:isolate;background:#D0E1D8}
.pond canvas,.labels{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.waterstatus{position:absolute;top:12px;left:14px;right:14px;display:flex;justify-content:space-between;gap:8px;pointer-events:none;z-index:2;color:#294C40;font-size:11px}
.waterstatus span{background:#EEF3EACC;border-radius:999px;padding:4px 9px}
.node{position:absolute;transform:translate(-50%,-50%);pointer-events:auto;min-height:44px;max-width:clamp(100px,19%,175px);padding:5px 10px;background:#F5F5ED64;border:1px solid transparent;border-radius:16px;font:400 15px/1.5 var(--serif);white-space:normal;overflow-wrap:anywhere;text-align:center;text-shadow:0 0 8px #F5F5ED;opacity:0;visibility:hidden;transition:opacity 1.1s,background .16s}
.node.visible{visibility:visible;opacity:1}.node:disabled{opacity:0}
.node:hover,.node[aria-pressed=true]{background:#FFFEFA;border-color:var(--muted)}
.node .name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.node small{display:block;font:11px/1.4 var(--sans);color:var(--muted);margin-top:2px}
.node.origin{background:#354C3D;color:white;text-shadow:none;max-width:clamp(112px,23%,220px);padding:8px 12px;border-radius:20px}
.node.origin small{color:#E9EEE3}.node.origin:hover,.node.origin[aria-pressed=true]{background:#263D30;border-color:#F5F5ED}
.node.shared{background:#F6F5E9;border-color:#829688;box-shadow:0 0 24px #FFFBE7AA}.node.shared small{font-weight:600}
.node.deep{background:#F0F3E958}
.side{background:#E9EEE3;border-radius:16px;padding:20px;min-width:0}
.eyebrow{font-size:11px;letter-spacing:.08em;color:var(--muted)}
.side h3{font:400 20px/1.5 var(--serif);margin:8px 0 12px;overflow-wrap:anywhere}
.side p{font-size:13px;overflow-wrap:anywhere}
.evidence{border-top:1px solid #C6D3C3;margin-top:16px;padding-top:16px}.evidence p+p{margin-top:10px}
.path{font-size:12px;color:var(--muted);line-height:1.75}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.actions button{font-size:12px;padding-inline:12px}
.source{display:inline-block;margin-top:14px;font-size:13px;color:var(--muted)}
.notes{margin-top:16px;font-size:12px}
.legend{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:10px;font-size:12px;color:var(--muted)}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#354C3D;margin-right:5px}.dot.shared{background:#F5F5ED;border:1px solid var(--muted)}.dot.deep{background:#A1B6A8}
.history{margin-top:24px;padding-top:12px;border-top:1px solid #C6D3C3}
.history h3{font:500 16px/1.5 var(--sans)}
.historyhead{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.historyhead button{font-size:12px;background:transparent;text-decoration:underline}
.historyitems{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.historyitems button{background:var(--paper);border:1px solid #849889;font-size:12px;padding:7px 13px;max-width:100%;overflow-wrap:anywhere;text-align:start}
.foot{font-size:12px;color:var(--muted);margin-top:18px;line-height:1.8}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media(max-width:900px){.layout{grid-template-columns:minmax(0,1fr)}.side{padding:16px}.pond{height:clamp(460px,65dvh,630px)}.toolbar{grid-template-columns:1fr 1fr}.tools{grid-column:1/-1}.node{font-size:14px;max-width:24%}}
@media(max-width:540px){.wrap{padding:10px}.intro{gap:4px;margin-bottom:12px;display:block}.intro p{font-size:12px;margin-top:4px}.toolbar{gap:8px;padding-bottom:12px}.tools{gap:6px}.primary{padding-inline:12px}.pond{height:550px}.node{font-size:13px;max-width:32%;padding:5px 7px}.node.origin{max-width:42%}.waterstatus{left:8px;right:8px;font-size:10px}.waterstatus span{padding:3px 7px}.node small{font-size:10px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
const markup=`<div class="wrap">
<div class="intro"><h2>波紋</h2><p>一つの思考が、別の思考を揺らしていく。</p></div>
<div class="toolbar">
<div class="field"><label for="a">起点 A</label><select id="a"></select></div>
<div class="field"><label for="b">起点 B — 任意</label><select id="b"></select></div>
<div class="tools"><button class="primary" id="start">波紋を広げる</button><button class="icon" id="pause"></button><button class="icon" id="random" aria-label="起点を入れ替える" title="起点を入れ替える"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h3c4 0 8 12 12 12h3m-4-4 4 4-4 4M3 18h3c4 0 8-12 12-12h3m-4-4 4 4-4 4"/></svg></button><button class="icon" id="skip" aria-label="発見をすべて表示" title="発見をすべて表示"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 10 7-10 7zM19 5v14"/></svg></button></div>
</div>
<div class="layout"><div>
<div class="pond" id="pond" aria-label="波紋が広がる知識の水面"><canvas id="water" aria-hidden="true"></canvas><div class="waterstatus"><span id="phase">静寂</span><span id="count">0件の発見</span></div><div class="labels" id="labels"></div></div>
<div class="legend"><span><i class="dot"></i>起点</span><span><i class="dot shared"></i>共通の直接接続</span><span><i class="dot deep"></i>1〜2リンク先</span></div>
</div><aside class="side" aria-label="選択記事と接続根拠"><div class="eyebrow" id="kind">FIELD NOTE</div><h3 id="detail-title">波紋のあとに、言葉が残る。</h3><p id="detail-body">水面に現れた言葉を選ぶと、起点との接続根拠を確認できます。</p><div class="evidence" id="evidence"></div>
<div class="actions" id="actions" hidden><button id="makeA">Aにする</button><button id="makeB">Bにする</button></div>
<a id="source" class="source" target="_blank" rel="noopener noreferrer" hidden>元の記事を読む ↗</a><p class="notes" id="scope"></p>
<details id="all" class="evidence"><summary id="all-summary">到達候補をすべて見る</summary><div id="all-items" class="historyitems"></div></details></aside></div>
<section class="history"><div class="historyhead"><h3>余韻 — これまでに見つけた記事</h3><button id="clear">履歴を消去</button></div><div class="historyitems" id="history"></div></section>
<p class="foot" id="foot"></p><div class="sr" role="status" aria-live="polite" id="announce"></div></div>`;

export function mountRipple(panel,pages,connections,signal){
 const graph=buildGraph(pages,connections);
 if(!graph.byId.size)throw Error('記事がありません');
 const host=document.createElement('div');const root=host.attachShadow({mode:'open'});
 root.innerHTML='<style>'+styles+'</style>'+markup;panel.replaceChildren(host);
 const $=id=>root.getElementById(id);
 const pond=$('pond'),labels=$('labels'),canvas=$('water'),ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Canvas unavailable');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const timeline=spec.timingSeconds,duration=timeline.residue,wave=spec.wave;
 const history=new Map(),clock=createAmbientClock();
 let plan=null,selected=null,elapsed=0,paused=reduced.matches,visible=false,raf=0,last=null,lastDraw=-Infinity;
 let W=0,H=0,rw=0,rh=0,pixels=null;
 const title=id=>graph.byId.get(id)?.title??'';
 const option=(id,label)=>{const o=document.createElement('option');o.value=id;o.textContent=label;return o};
 $('b').append(option('','起点 B を使わない'));
 for(const p of [...graph.byId.values()].sort((a,b)=>a.title.localeCompare(b.title,'ja'))){
  $('a').append(option(p.id,p.title));$('b').append(option(p.id,p.title));
 }
 const initialA=pages.find(p=>p.title==='Intelligent UI')?.id;
 const initialB=pages.find(p=>p.title==='表現形式間の変換の例')?.id;
 const initial=initialA&&initialB?[initialA,initialB]:pickPair(graph);
 $('a').value=initial[0];$('b').value=initial[1]??'';
 $('foot').textContent='保存済みデータ：'+graph.byId.size+'記事・'+graph.edgeCount+'有向リンク（接続あり '+graph.linkedCount+'記事）。リンクを双方向に最大'+spec.maxHops+'段階たどります。共通接続は両起点との直接リンクのみ。位置・距離・波の強さは類似度・重要度・因果を表しません。履歴はこのページを開いている間だけ最大'+spec.display.historyMax+'件保持し、再読み込みまたは履歴消去で消えます。';
 function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
 function remember(n){
  if(!n||n.origin)return;
  history.delete(n.id);history.set(n.id,{...n,a:plan.a,b:plan.b});
  while(history.size>spec.display.historyMax)history.delete(history.keys().next().value);
 }
 function refreshHistory(){
  const box=$('history');box.replaceChildren();
  for(const [id,n] of [...history].reverse()){
   const b=element('button','',title(id));b.type='button';b.onclick=()=>select(id,n);box.append(b)
  }
  if(!history.size)box.append(element('span','notes','発見した記事がここに残ります。'));
  $('clear').disabled=!history.size;
 }
 function select(id,record=null){
  selected=id;
  for(const n of plan?.nodes??[])n.el.setAttribute('aria-pressed',String(n.id===id));
  const current=plan?.candidates.find(n=>n.id===id);
  const n=record||current;const a=record?.a??plan?.a,b=record?record.b:plan?.b;
  const isA=id===a,isB=id===b;
  $('kind').textContent=record?'RESIDUE / 以前の発見':isA?'ORIGIN A':isB?'ORIGIN B':n?.shared?'INTERFERENCE / 共通接続':'FIELD NOTE / 発見';
  $('detail-title').textContent=title(id);
  const excerpt=graph.byId.get(id)?.excerpt;
  $('detail-body').textContent=excerpt?excerpt.slice(0,220)+(excerpt.length>220?'…':''):isA||isB?'この言葉が波紋の起点です。':'保存済みリンクから到達できる記事です。';
  const evidence=$('evidence');evidence.replaceChildren();
  if(n?.shared)evidence.append(element('p','path','両方の起点との直接リンクを確認。意味の同一性を示すものではありません。'));
  for(const [label,path] of [['A',n?.pathA],['B',n?.pathB]])if(path?.length>1)evidence.append(element('p','path',label+'：'+formatPath(graph,path)));
  if(!evidence.children.length)evidence.append(element('p','path','現在の起点です。'));
  $('actions').hidden=false;$('source').hidden=false;$('source').href=sourceURL(title(id));
  $('makeA').disabled=id===plan?.a;$('makeB').disabled=id===plan?.b||id===plan?.a;
 }
 function layoutNodes(){
  if(!plan||!W||!H)return;
  const small=W<spec.display.mobileBreakpoint,dual=plan.b!==null,max=small?spec.display.mobileMax:spec.display.desktopMax;
  const shared=plan.common.slice(0,small?2:3);
  const others=plan.candidates.filter(n=>!n.shared);
  const A=others.filter(n=>n.pathA&&(n.pathA.length<=(n.pathB?.length??Infinity)));
  const B=others.filter(n=>!A.includes(n));
  const slots=dual?(small?{a:[[.24,.27],[.24,.68],[.19,.82]],b:[[.76,.27],[.76,.68],[.81,.82]],s:[[.5,.13],[.5,.9]]}:{a:[[.18,.24],[.14,.74],[.32,.88],[.33,.10]],b:[[.82,.24],[.86,.74],[.68,.88],[.67,.10]],s:[[.50,.34],[.50,.70],[.50,.13]]}):(small?{a:[[.25,.18],[.76,.18],[.22,.78],[.78,.78],[.23,.56],[.77,.56]]}:{a:[[.20,.22],[.50,.14],[.80,.22],[.20,.75],[.50,.85],[.80,.75],[.12,.48],[.88,.48]]});
  const origins=[{id:plan.a,x:dual?.26:.5,y:.49,origin:'A',at:0}];
  if(dual)origins.push({id:plan.b,x:.74,y:.49,origin:'B',at:0});
  const items=[];
  const add=(arr,ss)=>{
   const chosen=arr.slice(0,ss.length);
   const deep=arr.find(n=>n.distance===2);
   if(deep&&chosen.length>2&&!chosen.includes(deep))chosen[chosen.length-1]=deep;
   chosen.forEach((n,i)=>{
    const begin=n.shared?timeline.sharedStart:n.distance===1?timeline.directStart:timeline.secondaryStart;
    const end=n.shared?timeline.sharedEnd:n.distance===1?timeline.directEnd:timeline.secondaryEnd;
    items.push({...n,x:ss[i][0],y:ss[i][1],at:begin+(end-begin)*i/Math.max(1,ss.length-1)});
   });
  };
  if(dual){add(shared,slots.s);add(A,slots.a);add(B,slots.b)}else add(others,slots.a);
  labels.replaceChildren();
  plan.nodes=[...origins,...items.slice(0,max)];
  for(const n of plan.nodes){
   const el=element('button','node'+(n.origin?' origin':n.shared?' shared':n.distance===2?' deep':''));
   el.type='button';el.style.left=n.x*100+'%';el.style.top=n.y*100+'%';el.title=title(n.id);
   const tag=n.origin?'起点 '+n.origin:n.shared?'共通接続':n.distance+'リンク先';
   el.setAttribute('aria-label',title(n.id)+'、'+tag);el.setAttribute('aria-pressed',String(selected===n.id));
   el.append(element('span','name',title(n.id)),element('small','',tag));
   el.onclick=()=>select(n.id);labels.append(el);n.el=el;
  }
  const taken=[],bounds=pond.getBoundingClientRect();
  const overlaps=(a,b)=>a.left<b.right+6&&a.right>b.left-6&&a.top<b.bottom+5&&a.bottom>b.top-5;
  plan.nodes=plan.nodes.filter(n=>{
   const baseX=n.x,baseY=n.y,shifts=n.origin?[[0,0]]:[[0,0],[0,.07],[0,-.07],[.06,0],[-.06,0],[.05,.10],[-.05,.10],[.05,-.10],[-.05,-.10],[0,.16],[0,-.16]];
   for(const [dx,dy] of shifts){
    n.el.style.left=(baseX+dx)*100+'%';n.el.style.top=(baseY+dy)*100+'%';
    const r=n.el.getBoundingClientRect();
    if(n.origin||(r.left>=bounds.left+6&&r.right<=bounds.right-6&&r.top>=bounds.top+38&&r.bottom<=bounds.bottom-6&&!taken.some(t=>overlaps(t,r)))){
     n.x=baseX+dx;n.y=baseY+dy;taken.push(r);return true
    }
   }
   n.el.remove();return false
  });
  $('scope').textContent='水面 '+plan.nodes.filter(n=>!n.origin).length+'件／到達候補 '+plan.candidates.length+'件（共通直接接続 '+plan.common.length+'件）'+(dual&&!plan.common.length?'。共通の直接接続はありません。':'。');
  reveal();
 }
 function reveal(){
  if(!plan)return;
  let changed=false;
  for(const n of plan.nodes){
   const show=!!n.origin||elapsed>=n.at;
   n.el.classList.toggle('visible',show);n.el.disabled=!show;
   if(show&&!n.origin&&!plan.revealed.has(n.id)){plan.revealed.add(n.id);remember(n);changed=true}
  }
  if(changed){refreshHistory();$('announce').textContent=plan.revealed.size+'件の記事が水面に現れました'}
  $('count').textContent=plan.revealed.size+'件の発見';
  $('phase').textContent=elapsed>=duration?'余韻':elapsed<timeline.impact?'着水':elapsed<timeline.sharedStart?'伝播':'発見';
  $('skip').disabled=elapsed>=duration;
 }
 function listCandidates(){
  const list=$('all-items');list.replaceChildren();
  $('all-summary').textContent='到達候補をすべて見る（'+plan.candidates.length+'件）';
  if(!plan.candidates.length)list.append(element('p','notes','保存済みリンクから到達できる記事はありません。別の起点を選べます。'));
  for(const n of plan.candidates){
   const b=element('button','',title(n.id)+(n.shared?' · 共通接続':' · '+n.distance+'リンク先'));
   b.type='button';b.onclick=()=>{remember(n);refreshHistory();select(n.id)};list.append(b)
  }
 }
 function start(){
  if($('a').value===$('b').value)$('b').value='';
  plan=planRipple(graph,$('a').value,$('b').value||null);
  plan.nodes=[];plan.revealed=new Set();selected=plan.a;
  elapsed=reduced.matches?duration:0;last=null;
  $('all').open=false;listCandidates();layoutNodes();select(plan.a);reveal();draw();
  $('announce').textContent='起点を設定しました。到達候補 '+plan.candidates.length+'件';
 }
 function setPause(value){
  paused=value;last=null;clock.pause();
  const b=$('pause');b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paused?'M8 5l11 7-11 7z':'M9 5v14M15 5v14')+'"/></svg>';
  b.title=paused?'再生':'一時停止';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(paused));
  draw();run();
 }
 $('start').onclick=start;
 $('a').onchange=()=>{if($('a').value===$('b').value)$('b').value=''};
 $('b').onchange=()=>{if($('a').value===$('b').value)$('b').value=''};
 $('makeA').onclick=()=>{if(selected){$('a').value=selected;if($('b').value===selected)$('b').value='';start()}};
 $('makeB').onclick=()=>{if(selected&&selected!==plan.a){$('b').value=selected;start()}};
 $('random').onclick=()=>{const [a,b]=pickPair(graph,[plan?.a,plan?.b]);$('a').value=a;$('b').value=b??'';start()};
 $('pause').onclick=()=>setPause(!paused);
 $('skip').onclick=()=>{elapsed=duration;reveal();draw();$('all').open=true};
 $('clear').onclick=()=>{history.clear();refreshHistory()};
 function resize(){
  const r=pond.getBoundingClientRect();if(!r.width||!r.height)return;
  W=r.width;H=r.height;rw=Math.max(2,Math.min(440,Math.round(W*.58)));rh=Math.max(2,Math.round(rw*H/W));
  canvas.width=rw;canvas.height=rh;pixels=ctx.createImageData(rw,rh);
  layoutNodes();draw();
 }
 const clamp=x=>Math.max(0,Math.min(255,x));
 const smooth=(a,b,t)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)};
 function draw(){
  if(!pixels)return;
  const out=pixels.data,t=clock.seconds,m=atmosphericState(t),sky=(m.tone-.5)*2,light=m.x;
  const active=plan?.nodes.filter(n=>n.origin)||[],waveTime=elapsed;
  const sx=rw/Math.max(rw,rh),sy=rh/Math.max(rw,rh);let p=0;
  for(let j=0;j<rh;j++){
   const y=j/(rh-1);
   for(let i=0;i<rw;i++){
    const x=i/(rw-1);let nx=0,ny=0;
    for(let k=0;k<active.length;k++){
     const o=active[k],age=waveTime-k*wave.originDelay;if(age<=0||age>duration)continue;
     const dx=(x-o.x)*sx,dy=(y-o.y)*sy,d=Math.sqrt(dx*dx+dy*dy),front=age*wave.frontSpeed,behind=front-d;
     if(behind<0||behind>wave.packetWidth)continue;
     const envelope=Math.sin(Math.PI*behind/wave.packetWidth)**2*Math.exp(-d*wave.attenuation)*(1-smooth(wave.fadeStart,duration,age));
     const w=Math.sin(behind*wave.phase)*envelope;
     nx+=w*dx/Math.max(.012,d);ny+=w*dy/Math.max(.012,d)
    }
    const broad=Math.exp(-((x-light)**2/.16+(y-.21)**2/.65));
    const texture=Math.sin(x*25+y*18+Math.sin(y*23)*.35+t*.008)*1.2+Math.sin(y*71+x*11)*.65;
    const glint=11*nx-26*ny+7*Math.max(0,nx-ny)**2;
    const shade=broad*(18+24*m.light)-y*18+texture+glint+m.fog*4;
    out[p++]=clamp(181+shade+sky*2);out[p++]=clamp(207+shade+sky*2);out[p++]=clamp(196+shade+sky*4);out[p++]=255;
   }
  }
  ctx.putImageData(pixels,0,0);
 }
 function canRun(){return !signal.aborted&&visible&&!document.hidden&&!panel.hidden&&!paused&&!reduced.matches}
 function frame(now){
  raf=0;if(!canRun()){last=null;clock.pause();return}
  if(last!==null)elapsed=Math.min(duration,elapsed+Math.min(.1,(now-last)/1000));
  last=now;clock.tick(now);
  if(now-lastDraw>=(elapsed>=duration?AMBIENT_SPEC.updateIntervalMs:50)){draw();reveal();lastDraw=now}
  raf=requestAnimationFrame(frame)
 }
 function run(){
  if(raf)cancelAnimationFrame(raf);raf=0;last=null;clock.pause();
  if(canRun())raf=requestAnimationFrame(frame)
 }
 const io=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;run()});
 const ro=new ResizeObserver(()=>{if(!signal.aborted)resize()});
 document.addEventListener('visibilitychange',run,{signal});
 reduced.addEventListener('change',e=>{if(e.matches){elapsed=duration;reveal();setPause(true)}else run()},{signal});
 signal.addEventListener('abort',()=>{if(raf)cancelAnimationFrame(raf);io.disconnect();ro.disconnect();clock.pause()},{once:true});
 refreshHistory();resize();start();setPause(paused);ro.observe(pond);io.observe(pond);
}
