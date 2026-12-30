import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {buildGraph,formatPath} from './model/graph.js?v=vds040';
import {POND_SPEC as spec,REACH_SPEC as REACH,DAWN_SPEC as DS,reachIndex,linkedCompanion,clamp,smooth,project,unproject,nextAutoDelay} from './model/pond.js?v=vds050-reach1';
import {createAmbientClock} from '../../runtime/animation/ambient.js?v=vds030-diurnal1';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {SEED_SPEC,createSeedSelector} from '../../../../../packages/knowledge/seeds/model.js?v=vds0140';
import {FRAGMENT_SPEC as fragmentSpec,fragmentHold,fragmentLifetime,fragmentOpacity} from '../../../../../packages/knowledge/fragments/index.js?v=vds080-recovery1';
import {createDisturbanceScheduler,paintDisturbance} from './rendering/disturbance.js?v=vds0100';
import {peripheralInsets,paintPeripheralWater,paintPeripheralForeground} from './rendering/peripheral.js?v=vds0120-diurnal2';
import {bindFullscreen} from '../../runtime/fullscreen/index.js?v=r04d2b2';
import {cutupPrompt} from './model/cutup.js?v=cutup1';

const styles=`
:host{display:block;--paper:#F5F5ED;--bg:#E9EEE3;--ink:#263D30;--muted:#46614C;--serif:var(--vds-interface-profiles-contemplative-font,Georgia,"Yu Mincho","Hiragino Mincho ProN",serif);--sans:var(--vds-interface-profiles-exploratory-font,system-ui,sans-serif);color:var(--ink);font:14px/1.6 var(--sans)}
*{box-sizing:border-box}[hidden]{display:none!important}
.pond{position:relative;isolation:isolate;overflow:hidden;border-radius:16px;min-height:380px;height:clamp(380px,calc(100dvh - var(--pond-offset,152px)),1000px);background:#DBE6DB;cursor:crosshair;touch-action:manipulation}
#scene{display:block;min-width:0}
#expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:#DBE6DB;overflow:hidden;overscroll-behavior:contain}
#expanded::backdrop{background:#DBE6DB}
#scene.big{width:100%;height:100%;min-height:0;margin:0;box-sizing:border-box;background:#DBE6DB;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
#scene.big .pond{height:100%;min-height:0;max-height:none;border-radius:0}
#scene.big .surface:focus-visible{border-radius:0}
.surface{position:absolute;inset:0;width:100%;height:100%;border:0;background:none;cursor:crosshair;z-index:1}
.surface:focus-visible{outline:2px solid var(--muted);outline-offset:-5px;border-radius:16px}
.pond canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
 .water{z-index:0}.disturbance-water{z-index:1}.rings{z-index:2}.disturbance-air{z-index:2}.words{position:absolute;inset:0;z-index:3;pointer-events:none}
.word{position:absolute;transform:translate(-50%,-50%);width:max-content;max-width:min(340px,56%);min-width:44px;min-height:44px;display:grid;place-items:center;text-align:center;padding:8px 10px;border:0;background:none;color:var(--ink);font:400 var(--size,16px)/1.7 var(--serif);letter-spacing:.025em;overflow-wrap:anywhere;cursor:pointer;pointer-events:auto;opacity:0;visibility:hidden}
.word span{display:block;line-break:strict;overflow-wrap:anywhere;text-wrap:pretty}
.word:hover,.word:focus-visible,.word.pinned{color:#192822;text-decoration:underline;text-decoration-color:#46614C88;text-decoration-thickness:1px;text-underline-offset:6px}
.word:focus-visible{outline:2px solid var(--muted);border-radius:12px;outline-offset:2px}
.word:disabled{pointer-events:none;cursor:default}
.controls{position:absolute;right:16px;top:16px;z-index:6;display:flex;gap:6px}
.icon{width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:50%;color:var(--muted);background:#F5F5ED9C;cursor:pointer}
.icon:hover:not(:disabled){background:var(--paper)}.icon:disabled{opacity:.6;cursor:default}
.icon svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
button:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid var(--muted);outline-offset:3px}
.hint{position:absolute;top:18px;left:max(22px, var(--pond-word-inset, 22px));max-width:calc(100% - 184px);color:var(--muted);font:400 12px/1.6 var(--sans);opacity:.85;z-index:5;pointer-events:none;transition:opacity 1.4s}
.hint.dismissed{opacity:0}
.near{position:absolute;z-index:5;max-width:min(300px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;width:max-content;border-radius:12px;background:#F5F5EDF2;padding:8px 12px;box-shadow:0 2px 12px #263D3008;color:var(--ink);font:12px/1.6 var(--sans);cursor:default}
.near a{color:var(--muted);display:inline-flex;min-height:44px;align-items:center;text-underline-offset:3px}
.near details{max-width:260px}.near summary{cursor:pointer;color:var(--muted);min-height:44px;display:flex;align-items:center;text-decoration:underline;text-underline-offset:3px}
.near p{margin:4px 0;overflow-wrap:anywhere}
.near button{border:0;background:none;color:var(--muted);font:inherit;cursor:pointer;min-height:44px;padding:0 8px}
.near .actions{display:flex;align-items:center;gap:10px;justify-content:space-between}
.full-title{font:400 13px/1.6 var(--serif);max-width:260px;overflow-wrap:anywhere}
.dialog{box-sizing:border-box;width:min(440px,calc(100% - 30px));max-height:75dvh;overflow:auto;border:0;border-radius:20px;padding:24px;background:var(--paper);color:var(--ink);font:14px/1.7 var(--sans)}
.dialog::backdrop{background:#263D3033}.dialog h2{font:400 22px/1.4 var(--serif);margin:0}
.dialog header{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px}
.dialog p{font-size:13px;color:var(--muted)}
.trace{display:grid;gap:6px}
.trace button{border:0;border-radius:8px;text-align:left;background:var(--bg);min-height:44px;font:400 15px/1.6 var(--serif);padding:8px 12px;color:var(--ink);cursor:pointer;overflow-wrap:anywhere}
.trace button:hover{background:#DCE4D4}.trace small{display:block;color:var(--muted);font:12px/1.5 var(--sans)}
.dialog .clear{margin-top:12px;font:13px var(--sans);color:var(--muted);background:none;border:0;min-height:44px;cursor:pointer;text-decoration:underline}.dialog .clear:disabled{opacity:.45}
.dialog a{color:var(--muted);text-underline-offset:3px}
.dialog #cutup-status{margin:0}.dialog #cutup-status:empty{display:none}
.dialog textarea{display:block;box-sizing:border-box;width:100%;height:160px;margin-top:8px;padding:8px;border:1px solid var(--muted);border-radius:8px;background:var(--bg);color:var(--ink);font:13px/1.6 var(--sans)}
.sr{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media(max-width:540px){.controls{top:10px;right:10px}.hint{left:12px;top:21px;font-size:11px}.word{max-width:min(340px,calc(78% - 14px));padding:6px 8px}.near{font-size:12px}.dialog{padding:18px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}


:host-context([data-appearance=dark]){--paper:var(--vv-paper);--bg:var(--vv-bg);--ink:var(--vv-ink);--muted:var(--vv-muted);color-scheme:dark}
:host-context([data-appearance=dark]) .pond,
:host-context([data-appearance=dark]) #expanded,
:host-context([data-appearance=dark]) #expanded::backdrop,
:host-context([data-appearance=dark]) #scene.big{background:var(--vv-bg)}
:host-context([data-appearance=dark]) .word:hover,
:host-context([data-appearance=dark]) .word:focus-visible,
:host-context([data-appearance=dark]) .word.pinned{color:var(--vv-ink);background:var(--vv-paper);text-decoration-color:var(--vv-focus)}
:host-context([data-appearance=dark]) .icon,
:host-context([data-appearance=dark]) .near{background:var(--vv-paper);color:var(--vv-ink)}
:host-context([data-appearance=dark]) .trace button:hover{background:var(--vv-sage)}
:host-context([data-appearance=dark]) :focus-visible{outline-color:var(--vv-focus)}

`;
const markup=`<dialog id="expanded" aria-label="波紋の全画面表示"></dialog><div id="scene"><div class="pond" id="pond" aria-label="池の水面"><canvas class="water" id="water" aria-hidden="true"></canvas><canvas class="disturbance-water" id="disturbance-water" aria-hidden="true"></canvas><button class="surface" id="surface" aria-label="水面に触れて新しい波紋を起こす"></button><canvas class="rings" id="rings" aria-hidden="true"></canvas><canvas class="disturbance-air" id="disturbance-air" aria-hidden="true"></canvas><div class="words" id="words"></div><div class="controls"><button class="icon" id="pause" aria-label="一時停止" title="一時停止"></button><button class="icon" id="memory" aria-label="余韻をたどる" title="余韻をたどる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M6 12h12M9 17h6"/><circle cx="12" cy="21" r=".7"/></svg></button><button class="icon" id="full" aria-label="全画面表示" title="全画面表示"></button></div><div class="hint" id="hint">水面に、触れる。</div><div class="near" id="near" hidden><p class="full-title" id="full-title" hidden></p><div class="actions"><a id="source" target="_blank" rel="noopener noreferrer">記事を読む ↗</a><button id="release" aria-label="選んだ言葉を離す">閉じる</button></div><details id="reason"><summary>出典・つながり</summary><div id="why"></div></details></div><span class="sr" role="status" id="announce"></span></div><dialog id="dialog" class="dialog" aria-labelledby="dialog-title"><header><h2 id="dialog-title">余韻</h2><button id="close" class="icon" aria-label="閉じる"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header><p>消えた言葉にも、もう一度触れられます。このページ内だけで最大42文保持します。未表示の候補も含みます。</p><div class="trace" id="trace"></div><button class="clear" id="cutup">カットアップ用プロンプトをコピー</button><p id="cutup-status" role="status"></p><textarea id="cutup-manual" readonly hidden aria-label="カットアップ用プロンプト"></textarea><button class="clear" id="clear">余韻を消去</button><p id="scope"></p><a href="https://github.com/yamaguchiyoshito/vivia-reader/blob/main/editorial/README.md" target="_blank" rel="noopener noreferrer">種子の収集規則 ↗</a></dialog></div>`;

export function mountRipple(panel,index,signal,lifecycle){
 const frames=frameScheduler.client('ripple',signal,()=>lifecycle?.active!==false);
 const graph=buildGraph(index.pages,index.connections);
 const selector=createSeedSelector(index,graph),reach=reachIndex(index.seeds);
 const host=document.createElement('div'),root=host.attachShadow({mode:'open'});
 root.innerHTML='<style>'+styles+'</style>'+markup;panel.replaceChildren(host);
 const $=id=>root.getElementById(id),pond=$('pond'),water=$('water'),rings=$('rings'),words=$('words');
 const waterCtx=water.getContext('2d'),ringCtx=rings.getContext('2d');
 const disturbanceWater=$('disturbance-water'),disturbanceAir=$('disturbance-air');
 const disturbanceWaterCtx=disturbanceWater.getContext('2d'),disturbanceAirCtx=disturbanceAir.getContext('2d');
 if(!waterCtx||!ringCtx||!disturbanceWaterCtx||!disturbanceAirCtx)throw Error('Canvas unavailable');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)'),T=spec.timingSeconds,D=spec.display,R=spec.wave,P=spec.projection,E=spec.environment;
 const darkAppearance=()=>document.documentElement.dataset.appearance==='dark';
 const F=fragmentSpec.display,FT=fragmentSpec.timingSeconds;
 const clock=createAmbientClock(),ringLife=T.ringDuration+REACH.swellTail;
 const history=new Map(),recent=[],recentArticles=[],recentKinds=[];
 const disturbance=createDisturbanceScheduler();let outside=null,wasOutside=false;
 let W=0,H=0,dpr=1,t=0,last=null,raf=0,visible=false,paused=reduce.matches,events=[],nodes=[],pin=null,nextAuto=T.initialAuto,lastBg=-Infinity;
 const title=id=>graph.byId.get(selector.byId.get(id)?.articleId)?.title??'';
 const random=(a,b)=>a+Math.random()*(b-a);
 // At night the water lies under the far shore of the lake at dawn, so it is seen from that shore's eye level.
 const lens=()=>darkAppearance()?DS.projection:P;
 const projectAt=(x,z)=>project(W,H,x,z,lens()),unprojectAt=(x,y)=>unproject(W,H,x,y,lens());
 const limit=()=>W<F.mobileBreakpoint?F.mobileMax:F.desktopMax;
 function noteSeed(seed){
  for(const [arr,value,cap] of [[recent,seed.id,SEED_SPEC.selection.avoidRecent],[recentArticles,seed.articleId,3],[recentKinds,seed.kind,2]]){
   arr.push(value);if(arr.length>cap)arr.shift();
  }
 }
 function provenance(seed){
  const kind=seed.origin==='seeding'?'意図的な播種':'原文の採集';
  if(seed.source==='stored-excerpt')return kind+' · 固定抜粋（全文位置未確認）';
  const source=seed.source==='synced-body'?'同期本文':'固定本文';
  const stamp=Number.isFinite(seed.sourceUpdated)?' · 更新 '+new Date(seed.sourceUpdated*1000).toLocaleDateString('ja-JP'):'';
  return kind+' · '+source+' '+(seed.line+1)+'行目'+stamp;
 }
 function element(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
 $('scope').textContent=(index.mirror?'同一の公開版の予備データを使用。':'')+(index.mode==='bootstrap'?'初回同期前の固定スナップショット：':'Scrapbox同期版：')+index.pages.length+'記事・'+index.seeds.length+'文。基準日 '+new Date(index.asOf*1000).toLocaleDateString('ja-JP')+'。原文採集と明示播種のみ。波が届くのは、記事どうしが直接リンクでつながる文だけです。リンクは文章間の意味や因果を示しません。';

 // Environment: broad, low-contrast color washes only, on an independent clock.
 function hash(i){let v=Math.imul(i+1,0x9e3779b1);v=Math.imul(v^(v>>>16),0x7feb352d);return ((v^(v>>>15))>>>0)/4294967295}
 function noise(s,k){const n=Math.floor(s),f=smooth(s-n);return hash(n+k*1009)*(1-f)+hash(n+1+k*1009)*f}
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 function color(a,b,v){return 'rgb('+rgb(a).map((n,i)=>Math.round(n+(rgb(b)[i]-n)*v)).join(',')+')'}
 function background(force=false){
  const now=clock.seconds;if(!W||!H||(!force&&(now-lastBg)*1000<E.updateMs))return;
  if(darkAppearance()){lastBg=now;if(force)waterCtx.clearRect(0,0,W,H);return}
  lastBg=now;const p=waterCtx,phase=noise(now/E.toneSeconds+3,7),light=noise(now/E.lightSeconds+2,9);
  const grad=p.createLinearGradient(0,0,0,H);
  const dark=darkAppearance();
  grad.addColorStop(0,color(dark?'#263D30':E.topWarm,dark?'#203329':E.topCool,phase));grad.addColorStop(.46,color(dark?'#203329':E.midWarm,dark?'#192822':E.midCool,phase));grad.addColorStop(1,color(dark?'#192822':E.bottomWarm,dark?'#101C16':E.bottomCool,phase));
  p.fillStyle=grad;p.fillRect(0,0,W,H);
  function glow(x,y,rx,ry,c){p.save();p.translate(x*W,y*H);p.scale(rx*W,ry*H);const g=p.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,c);g.addColorStop(1,'rgba(255,255,255,0)');p.fillStyle=g;p.fillRect(-1,-1,2,2);p.restore()}
  glow(.63+light*.08,.10,.57,.46,dark?'rgba(185,200,174,.10)':'rgba(255,253,234,.30)');
  glow(.24,.06,.24,.24,'rgba(68,102,79,.10)');glow(.08,.27,.20,.53,'rgba(66,99,84,.08)');
  glow(.88,.20,.26,.31,'rgba(83,120,104,.07)');glow(.51,.81,.62,.40,dark?'rgba(141,165,142,.07)':'rgba(244,249,232,.15)');
  for(let i=0;i<7;i++)glow(hash(i+42),.05+i*.143,.17+hash(i+83)*.46,.012+hash(i+103)*.025,i%2?(dark?'rgba(185,200,174,.025)':'rgba(255,255,240,.045)'):'rgba(75,110,88,.035)');
  paintPeripheralWater(p,W,H,phase,dark);
 }
 // Physical layer: project actual circles on the water plane, not ellipses attached to text.
 function drawDisturbances(force=false){
  if(!W||!H)return;
  if(darkAppearance()){if(force){disturbanceWaterCtx.clearRect(0,0,W,H);disturbanceAirCtx.clearRect(0,0,W,H)}wasOutside=false;return}
  if(force||outside||wasOutside){
   const state=reduce.matches?null:outside;
   paintDisturbance(disturbanceWaterCtx,disturbanceAirCtx,W,H,state,{stillGrass:false,drawGrass:false});
   paintPeripheralForeground(disturbanceAirCtx,W,H,state,darkAppearance());
  }
  wasOutside=!!outside;
 }
 // Physical layer: the swell is the slope of the water facing a low far light. No outline is drawn;
 // the bright and the dark side appear where the surface tilts, and fade where it runs along the light.
 let shade=null;
 function shadeGrid(){
  const q=darkAppearance()?DS.cell:REACH.shadeCell,cw=Math.ceil(W/q),ch=Math.ceil(H/q);
  if(shade&&shade.q===q&&shade.cw===cw&&shade.ch===ch&&shade.W===W&&shade.H===H)return shade;
  const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(cw,ch),xs=new Float32Array(cw*ch),zs=new Float32Array(cw*ch),za=new Float32Array(cw*ch);
  // za: the depth the lake's own small waves are drawn in. It keeps the pond's gentler scale, because at the
  // far shore the true depth packs those waves finer than one cell.
  for(let j=0;j<ch;j++)for(let i=0;i<cw;i++){const u=unprojectAt((i+.5)*q,(j+.5)*q);xs[j*cw+i]=u.x;zs[j*cw+i]=u.z;za[j*cw+i]=unproject(W,H,(i+.5)*q,(j+.5)*q).z}
  return shade={canvas,ctx,image,xs,zs,za,cw,ch,W,H,q};
 }
 const frontRadius=age=>R.initialRadius+age*R.radiusPerSecond;

 // The lake at dawn. It starts black: only moving water is there at all. Each touch opens the dawn a little,
 // black → ink grey → green → dull indigo. Nothing has an outline; things appear as differences of tone,
 // lie on the water as reflections, and a passing swell breaks them.
 const dawn={touch:0,lights:0,d:0,last:null,reveal:null,scene:null,sceneH:0,sceneD:-1};
 const mixc=(a,b,v)=>[a[0]+(b[0]-a[0])*v,a[1]+(b[1]-a[1])*v,a[2]+(b[2]-a[2])*v];
 const grayOf=c=>{const y=.3*c[0]+.59*c[1]+.11*c[2];return[y*.98,y,y*.99]};
 const HZ=DS.horizon;
 const farRidge=u=>.128-.034*Math.sin(u*2.3+2.2)-.016*Math.sin(u*5.9+.7)-.008*Math.sin(u*13.1);
 const midRidge=u=>.186-.036*Math.sin(u*3.1+.6)-.018*Math.sin(u*7.3+1.9)-.009*Math.sin(u*15.7+.4)-.022*smooth((u-.6)/.4);
 // The near shore of the inlet: one continuous dark stand of trees, uneven in height, only its upper edge broken.
 function shoreTop(u){
  const reach=smooth((.52-u)/.42);if(reach<=0)return 9;
  return HZ-(.008+.026+.04*noise(u*7.3,31)+.014*noise(u*61,17)+.007*noise(u*147,5))*Math.pow(reach,.7);
 }
 function dawnScene(g,C){
  const cw=g.cw,sh=Math.ceil(g.ch*(HZ+.02)),buf=dawn.scene&&dawn.scene.length===cw*sh*3?dawn.scene:new Float32Array(cw*sh*3);
  for(let j=0,o=0;j<sh;j++){const v=Math.min(HZ,(j+.5)/g.ch);for(let i=0;i<cw;i++,o+=3){
   const u=(i+.5)/cw,east=smooth((u-.35)/.65);
   const sky=mixc(C.skyTop,mixc(C.skyLow,[C.skyLow[0]+22,C.skyLow[1]+20,C.skyLow[2]+12],east*C.chroma),Math.pow(Math.min(1,v/HZ),1.6));
   let c=mixc(DS.ink,sky,C.skyV);
   c=mixc(c,mixc(DS.ink,mixc(C.mtn,C.skyLow,.62),C.farV),smooth((v-farRidge(u))/(.03+.012*Math.sin(u*17))));
   const haze=smooth((v-(HZ-.08))/.08)*.5*C.mistV;
   c=mixc(c,mixc(DS.ink,mixc(C.mtn,C.far,haze),C.mtnV),smooth((v-midRidge(u))/(.03+.012*Math.sin(u*23+v*9))));
   const st=shoreTop(u);
   if(st<1)c=mixc(c,mixc(DS.ink,[C.mtn[0]*.55,C.mtn[1]*.6,C.mtn[2]*.58],C.shoreV),smooth((v-st+.004)/.014)*smooth((.52-u)/.06));
   buf[o]=c[0];buf[o+1]=c[1];buf[o+2]=c[2];
  }}
  dawn.scene=buf;dawn.sceneH=sh;
 }
 function dawnDraw(){
  if(!W||!H)return;const p=ringCtx,g=shadeGrid(),d8=g.image.data,cw=g.cw,ch=g.ch,now=clock.seconds,still=reduce.matches;
  if(!dawn.reveal||dawn.reveal.length!==cw*ch){dawn.reveal=new Float32Array(cw*ch);dawn.sceneD=-1}
  const dt=dawn.last==null?0:Math.min(.1,Math.max(0,now-dawn.last));dawn.last=now;
  const target=Math.min(1,dawn.touch/DS.touches);
  // With reduced motion nothing eases and no swell reveals the water, so the lake is never left in the dark.
  dawn.d=still?Math.max(DS.reducedMotionFloor,target):dawn.d+(target-dawn.d)*Math.min(1,dt*DS.easePerSecond);
  const d=dawn.d,P=DS.indigo,G=DS.green,decay=Math.exp(-dt/DS.revealSeconds);
  const chroma=smooth((d-.62)/.36),gM=smooth((d-.26)/.3),gW=smooth((d-.34)/.3),gS=.55*smooth((d-.42)/.3);
  const tone=(c,gr,gc,k)=>mixc(mixc(grayOf(gc),gc,gr),c,chroma*k);
  const C={chroma,skyV:.04+.96*smooth((d-.14)/.6),mtnV:.02+.98*smooth((d-.2)/.6),farV:.02+.98*smooth((d-.3)/.6),shoreV:.02+.98*smooth((d-.36)/.55),mistV:smooth((d-.3)/.5),
   skyTop:tone(P.skyTop,gS,G.skyTop,.85),skyLow:tone(P.skyLow,gS,G.skyLow,.9),mtn:tone(P.mtn,gM,G.mtn,.4),far:tone(P.far,gW,G.far,.65)};
  const wat=tone(P.water,gW,G.water,.6),far=C.far,waterV=.03+.6*smooth((d-.3)/.7),skyLow=C.skyLow,mistTone=Math.max(C.skyV,C.mtnV);
  if(dawn.sceneD<0||Math.abs(d-dawn.sceneD)>.002){dawnScene(g,C);dawn.sceneD=d}
  const sc=dawn.scene,sh=dawn.sceneH,rev=dawn.reveal,j0=Math.max(0,Math.floor((HZ-.035)*ch));
  const fronts=still?[]:events.filter(e=>t>=e.born&&t-e.born<ringLife).map(e=>{const age=t-e.born;return{e,front:frontRadius(age),life:smooth(age/.7)*(1-smooth((age-3)/T.ringDuration))}});
  // Scalars only below: this loop runs for every cell of every frame.
  const I0=DS.ink[0],I1=DS.ink[1],I2=DS.ink[2],wn0=wat[0],wn1=wat[1],wn2=wat[2],fr0=far[0],fr1=far[1],fr2=far[2];
  const m0=I0+(far[0]+22-I0)*mistTone,m1=I1+(far[1]+24-I1)*mistTone,m2=I2+(far[2]+24-I2)*mistTone,tint=.25*Math.max(chroma,gW),glintGain=.07+.20*d,revGain=.34+.3*d;
  const D0=DS.dull[0],D1=DS.dull[1],D2=DS.dull[2],M0=DS.moon[0]-D0,M1=DS.moon[1]-D1,M2=DS.moon[2]-D2;
  for(let j=0,n=0,o=0;j<ch;j++){
   const v=(j+.5)/ch,inScene=j<sh,inWater=j>=j0,nearLine=Math.abs(v-HZ)<.13;
   const depth=1-smooth((v-HZ)/.75),below=smooth((v-HZ+.03)/.075),rwBase=smooth((HZ+.34-v)/.34)*.72,glintDepth=glintGain*(.3+.7*depth);
   for(let i=0;i<cw;i++,n++,o+=4){
    let c0=0,c1=0,c2=0;
    if(inScene){const q3=(j*cw+i)*3;c0=sc[q3];c1=sc[q3+1];c2=sc[q3+2]}
    if(inWater){
     const x=g.xs[n],z=g.zs[n];let slope=0,pass=0;
     for(let k=0;k<fronts.length;k++){
      const f=fronts[k],dx=x-f.e.x,dz=z-f.e.z,r=Math.sqrt(dx*dx+dz*dz)+1e-4,wide=1+r/REACH.broadenRadius,sig=REACH.packetWidth*wide,a=(r-f.front+sig)/sig;
      if(a<-2.3||a>2.3)continue;
      const toward=(dz/r*.9+dx/r*.3)/.95,facing=REACH.lee+(1-REACH.lee)*Math.pow(.5+.5*toward,1.6);
      const packet=Math.exp(-a*a)*f.life/Math.sqrt((1+r/REACH.spreadRadius)*wide);
      if(packet>pass)pass=packet;
      slope+=packet*Math.sin(2*Math.PI*(r-f.front)/(REACH.wavelength*wide))*facing*(.70+.30*Math.sin(Math.atan2(dz,dx)*3+f.e.born*1.7));
     }
     const rv0=rev[n]*decay,rvn=pass*3.2>rv0?Math.min(1,pass*3.2):rv0;rev[n]=rvn;
     // The lake's own small waves never stop: that the water moves is how it is known to be there.
     const zw=g.za[n],amb=.6*Math.sin(zw*38-now*.5+Math.sin(x*6+now*.13)*2.2)+.4*Math.sin(zw*71+x*5-now*.33+Math.sin(x*11-now*.09)*1.4);
     const glint=amb>0?Math.pow(amb,2.2)*glintDepth:0;
     // What stands on the far side lies on the water; a swell that passes breaks it.
     const rv=HZ-(v-HZ)*.72-amb*.006-slope*.085,ru=(i+.5)/cw+slope*.03+amb*.002;
     let rj=Math.floor(rv*ch),ri=Math.floor(ru*cw);if(rj<0)rj=0;else if(rj>=sh)rj=sh-1;if(ri<0)ri=0;else if(ri>=cw)ri=cw-1;
     const q3=(rj*cw+ri)*3,seen=Math.min(1,waterV+rvn*revGain),rw=rv>0?rwBase*(.55+.45*Math.min(1,waterV*1.6+rvn)):0,dm=depth*.5;
     let w0=I0+(wn0+(fr0-wn0)*dm-I0)*seen,w1=I1+(wn1+(fr1-wn1)*dm-I1)*seen,w2=I2+(wn2+(fr2-wn2)*dm-I2)*seen;
     w0+=(sc[q3]-w0)*rw;w1+=(sc[q3+1]-w1)*rw;w2+=(sc[q3+2]-w2)*rw;
     if(slope<0){const sd=Math.min(.8,-slope*.9);w0+=(I0-w0)*sd;w1+=(I1-w1)*sd;w2+=(I2-w2)*sd}
     const lit=Math.min(1,(slope>0?slope*.62:0)+glint);
     if(lit>.002){
      // Silver is never one colour: from a dull light to moon white with the tilt of the wave.
      const sn=Math.sin(now*.37+x*31+z*19),sv=Math.min(1,Math.abs(slope)*2.6+.35*sn*sn);
      let s0=D0+M0*sv,s1=D1+M1*sv,s2=D2+M2*sv;s0+=(skyLow[0]-s0)*tint;s1+=(skyLow[1]-s1)*tint;s2+=(skyLow[2]-s2)*tint;
      w0+=(s0-w0)*lit;w1+=(s1-w1)*lit;w2+=(s2-w2)*lit;
     }
     if(inScene){c0+=(w0-c0)*below;c1+=(w1-c1)*below;c2+=(w2-c2)*below}else{c0=w0;c1=w1;c2=w2}
    }
    if(nearLine){
     // Mist lies on the waterline and drifts.
     const u=(i+.5)/cw,e=(v-HZ-.004)/(.034+.014*Math.sin(u*5+now*.02)),mist=Math.exp(-e*e)*(.30+.22*Math.sin(u*9-now*.035+Math.sin(u*3.3)*2))*C.mistV;
     if(mist>.004){c0+=(m0-c0)*mist;c1+=(m1-c1)*mist;c2+=(m2-c2)*mist}
    }
    d8[o]=c0;d8[o+1]=c1;d8[o+2]=c2;d8[o+3]=255;
   }
  }
  g.ctx.putImageData(g.image,0,0);p.globalAlpha=1;p.imageSmoothingEnabled=true;p.imageSmoothingQuality='high';p.drawImage(g.canvas,0,0,g.cw*g.q,g.ch*g.q);
  // Far-shore lights: one for each sentence a swell has reached in this visit. The only thing here that counts something.
  const paper=DS.paper.join(','),la=dawn.lights?.5+.5*smooth((d-.3)/.5):0;
  for(let i=0;i<Math.min(DS.maxLights,dawn.lights);i++){
   const x=(.5+.42*hash(i*7+3))*W,y=(HZ-.004-.01*hash(i+50))*H,a=la*(.42+.3*(still?.5:.5+.5*Math.sin(now*.6+i*2.1)));
   const gr=p.createRadialGradient(x,y,0,x,y,7);gr.addColorStop(0,'rgba('+paper+','+a+')');gr.addColorStop(1,'rgba('+paper+',0)');p.fillStyle=gr;p.fillRect(x-7,y-7,14,14);
   p.save();p.translate(x,y+16);p.scale(2.2,1);const g2=p.createRadialGradient(0,0,0,0,0,12);g2.addColorStop(0,'rgba('+paper+','+a*.2+')');g2.addColorStop(1,'rgba('+paper+',0)');p.fillStyle=g2;p.fillRect(-12,-12,24,24);p.restore();
  }
  // A large bird low over the water, rarely. It means nothing.
  const ph=((now+DS.birdEverySeconds*.6)%DS.birdEverySeconds)/DS.birdCrossSeconds;
  if(!still&&d>.6&&ph<1){
   const bx=(1.06-ph*1.12)*W,by=(HZ+.07+.012*Math.sin(ph*9))*H,flap=Math.sin(now*5.2),sz=Math.max(9,W*.011),al=.5*smooth((d-.6)/.2);
   const blob=(x,y,rx,ry,rot,a)=>{p.save();p.translate(x,y);p.rotate(rot);p.scale(rx,ry);const q=p.createRadialGradient(0,0,0,0,0,1);q.addColorStop(0,'rgba(6,10,10,'+a+')');q.addColorStop(.6,'rgba(6,10,10,'+a*.7+')');q.addColorStop(1,'rgba(6,10,10,0)');p.fillStyle=q;p.fillRect(-1,-1,2,2);p.restore()};
   blob(bx,by,sz*.75,sz*.24,0,al);blob(bx-sz*.1,by-flap*sz*.34,sz*1.05,sz*.2,.5*flap,al);blob(bx+sz*.25,by-flap*sz*.3,sz*.95,sz*.18,-.45*flap,al);blob(bx,by+sz*2.6,sz*1.3,sz*.2,0,al*.25);
  }
 }
 function ringDraw(){if(darkAppearance())dawnDraw();else swellDraw()}
 function swellDraw(){
  if(!W||!H)return;const p=ringCtx;p.clearRect(0,0,W,H);
  const live=events.filter(e=>t>=e.born&&t-e.born<T.ringDuration+REACH.swellTail);if(!live.length)return;
  const g=shadeGrid(),d=g.image.data,dark=darkAppearance();
  const lit=dark?[205,218,196]:[255,255,244],shadow=dark?[6,14,10]:[38,61,48];
  const fronts=live.map(e=>{const age=t-e.born;return{e,front:frontRadius(age),life:smooth(age/.7)*(1-smooth((age-3)/T.ringDuration))}});
  for(let n=0,o=0;n<g.xs.length;n++,o+=4){
   let slope=0;
   for(const f of fronts){
    const dx=g.xs[n]-f.e.x,dz=g.zs[n]-f.e.z,r=Math.hypot(dx,dz)+1e-4;
    // Farther out the swell is broader and paler; the side turned from the light nearly disappears.
    const wide=1+r/REACH.broadenRadius,sig=REACH.packetWidth*wide,a=(r-f.front+sig)/sig;
    if(a<-2.3||a>2.3)continue;
    const toward=(dz/r*.9+dx/r*.3)/.95,facing=REACH.lee+(1-REACH.lee)*Math.pow(.5+.5*toward,1.6);
    const packet=Math.exp(-a*a)*f.life/Math.sqrt(1+r/REACH.spreadRadius)/Math.sqrt(wide);
    slope+=packet*Math.sin(2*Math.PI*(r-f.front)/(REACH.wavelength*wide))*facing*(.70+.30*Math.sin(Math.atan2(dz,dx)*3+f.e.born*1.7));
   }
   const c=slope>0?lit:shadow;
   d[o]=c[0];d[o+1]=c[1];d[o+2]=c[2];d[o+3]=Math.min(255,slope>0?slope*REACH.lightGain:-slope*REACH.shadeGain);
  }
  g.ctx.putImageData(g.image,0,0);p.imageSmoothingEnabled=true;p.imageSmoothingQuality='high';p.drawImage(g.canvas,0,0,g.cw*g.q,g.ch*g.q);
 }
 // Semantic layer and residue. A discovery retains its actual path(s) even when the visible label expires.
 function record(n,seen=false){
  if(!n?.fragment)return;
  const key=n.fragment.id,previous=history.get(key);
  const entry={id:n.id,fragment:n.fragment,paths:n.paths??previous?.paths??[],reason:n.reason??previous?.reason??{mode:'random'},seen:!!(seen||previous?.seen)};
  history.delete(key);history.set(key,entry);
  while(history.size>F.historyMax)history.delete(history.keys().next().value);
 }
 // A linked sentence lies under the surface until the swell reaches it; the second step stays paler.
 function wordOpacity(n){
  if(n.pinned||n.frozen||paused||reduce.matches)return 1;
  const risen=fragmentOpacity(t-n.born,n.fragment.text)*(n.hop===2?REACH.secondStepOpacity:1);
  const sunk=n.hop&&t<n.born+1.2?REACH.sunkOpacity*smooth((t-n.made)/REACH.sinkSeconds):0;
  return Math.max(risen,sunk);
 }
 function place(n){
  const p=projectAt(n.x,n.z);
  n.el.style.left=p.x+'px';n.el.style.top=p.y+'px';
  n.el.style.setProperty('--size',clamp(D.fontMin+(n.z-.25)*4.6,D.fontMin,D.fontMax)+'px');
 }
 const overlaps=(a,b)=>a.left<b.right+12&&a.right>b.left-12&&a.top<b.bottom+8&&a.bottom>b.top-8;
 function fitNode(n,others){
  const origin=projectAt(n.x,n.z),bounds=pond.getBoundingClientRect(),{wordInset}=peripheralInsets(W);
  const shifts=[[0,0],[0,85],[0,-85],[160,0],[-160,0],[140,85],[-140,85],[140,-85],[-140,-85],[0,170],[0,-170]];
  const targets=[...shifts.map(([dx,dy])=>[origin.x+dx,origin.y+dy]),...[.25,.48,.73].flatMap(y=>[.28,.5,.72].map(x=>[W*x,H*y]))];
  place(n);
  for(const [x,y] of targets){
   const marginX=n.el.offsetWidth/2+wordInset,marginY=n.el.offsetHeight/2+10;
   const top=darkAppearance()?Math.max(64,H*DS.wordTop):64;if(W<2*marginX||H<top+2*marginY)continue;
   const pt=unprojectAt(clamp(x,marginX,W-marginX),clamp(y,top+marginY,H-marginY));
   n.x=pt.x;n.z=pt.z;place(n);const rect=n.el.getBoundingClientRect();
   if(rect.left<bounds.left+wordInset-1||rect.right>bounds.right-wordInset+1||rect.top<bounds.top+top||rect.bottom>bounds.bottom-8||others.some(o=>overlaps(rect,o.el.getBoundingClientRect())))continue;
   return true;
  }
  return false;
 }
 const protectedWord=n=>n.pinned||n.frozen||root.activeElement===n.el;
 function removeNode(n){n.el.remove();nodes=nodes.filter(o=>o!==n)}
 function makeRoom(force=false){
  if(!force&&nodes.length<limit())return true;
  const old=nodes.find(n=>!protectedWord(n));
  if(!old)return false;
  removeNode(old);return true;
 }
 function addWord(candidate,point,delay){
  if(!candidate?.fragment)return null;
  if(nodes.some(n=>n.id===candidate.id)){record(candidate,false);return null}
  record(candidate,false);
  if(nodes.length>=limit())return null;
  const el=element('button','word');el.type='button';
  el.setAttribute('aria-label',candidate.fragment.text+'　触れて次の波紋を起こす');el.setAttribute('aria-pressed','false');
  el.append(element('span','',candidate.fragment.text));words.append(el);
  const n={...candidate,x:point.x,z:point.z,born:t+delay,el,frozen:false,pinned:false,recorded:false};
  if(!fitNode(n,nodes)){el.remove();return null}
  el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'&&!el.disabled){n.frozen=true;updateWords()}});
  el.addEventListener('pointerleave',()=>unfreeze(n));el.addEventListener('focus',()=>{n.frozen=true;updateWords()});
  el.addEventListener('blur',()=>unfreeze(n));el.addEventListener('click',()=>touch(n));
  nodes.push(n);return n;
 }
 function unfreeze(n){
  if(root.activeElement===n.el||n.el.matches(':hover'))return;
  if(n.frozen&&!n.pinned){n.born=t-FT.fadeIn-fragmentHold(n.fragment.text)+1.6;n.frozen=false;updateWords()}
 }
 function releasePin(restoreFocus=false){
  const old=pin;
  if(old){old.pinned=false;old.el.classList.remove('pinned');old.el.setAttribute('aria-pressed','false');old.born=t-FT.fadeIn-fragmentHold(old.fragment.text)+1.5;pin=null}
  $('near').hidden=true;
  if(restoreFocus&&old?.el.isConnected)old.el.focus({preventScroll:true});
 }
 function positionPanel(n){
  if(!n||$('near').hidden)return;
  // The panel must not cover a sentence the swell reached: of the four sides, take the one that hides the least.
  const s=projectAt(n.x,n.z),e=$('near'),pw=e.offsetWidth,ph=e.offsetHeight,hw=n.el.offsetWidth/2,hh=n.el.offsetHeight/2;
  const base=$('pond').getBoundingClientRect(),others=nodes.filter(o=>o!==n&&o.el?.isConnected).map(o=>{const r=o.el.getBoundingClientRect();return{l:r.left-base.left,t:r.top-base.top,r:r.right-base.left,b:r.bottom-base.top}});
  const own={l:s.x-hw,t:s.y-hh,r:s.x+hw,b:s.y+hh},hit=(a,o)=>Math.max(0,Math.min(a.r,o.r)-Math.max(a.l,o.l))*Math.max(0,Math.min(a.b,o.b)-Math.max(a.t,o.t));
  let best=null;
  for(const [x,y] of [[s.x-pw/2,s.y+hh+5],[s.x-pw/2,s.y-hh-ph-5],[s.x+hw+8,s.y-ph/2],[s.x-hw-pw-8,s.y-ph/2],[s.x-pw/2,12],[s.x-pw/2,H-ph-12]]){
   const l=clamp(x,12,Math.max(12,W-pw-12)),t0=clamp(y,12,Math.max(12,H-ph-12)),box={l,t:t0,r:l+pw,b:t0+ph};
   const cost=others.reduce((sum,o)=>sum+hit(box,o),0)+hit(box,own)*2;
   if(!best||cost<best.cost-1)best={l,t:t0,cost};
  }
  e.style.top=best.t+'px';e.style.left=best.l+'px';
 }
 function linkPanel(n){
  $('source').href=sourceURL(title(n.id));
  $('full-title').textContent=title(n.id);$('full-title').hidden=false;
  $('reason').open=false;
  const why=$('why');why.replaceChildren();
  const fragment=n.fragment,reason=n.reason??{mode:'random'};
  why.append(element('p','',provenance(fragment)));
  if(reason.mode==='link'){
   why.append(element('p','','選択理由：記事間の直接リンク。文章間の関連・因果を意味しません。'));
   for(const path of n.paths??[])why.append(element('p','',formatPath(graph,path)));
  }else if(reason.mode==='tag'){
   why.append(element('p','','選択理由：共通するタグ・語 '+reason.shared.join('、')+'。意味的関連を断定しません。'));
  }else if(reason.mode==='time'){
   why.append(element('p','','選択理由：記事作成日の隔たり '+reason.gapDays+'日。'));
  }else why.append(element('p','','選択理由：偶然の出会い。関連性を意味しません。'));
  $('near').hidden=false;positionPanel(n);
 }
 function touch(n){
  if(!n||!nodes.includes(n))return;
  if(pin!==n)releasePin();
  pin=n;n.pinned=true;n.frozen=false;n.el.classList.add('pinned');n.el.setAttribute('aria-pressed','true');
  n.el.style.opacity=1;record(n,true);linkPanel(n);
  impact(n.x,n.z,n.id,true,true);$('announce').textContent='この一文を定着しました。出典：'+title(n.id);updateWords();
 }
 function impact(x,z,id=null,selected=false,manual=false){
  if(!W||!H)return;
  if(manual)dawn.touch++;
  const occupied=()=>nodes.map(n=>n.id);
  const origin=selector.byId.get(id)??selector.origin(occupied(),recent,recentArticles,recentKinds);
  if(!origin)return;
  id=origin.id;
  if(!paused&&!reduce.matches){events.push({x,z,id,born:t});if(events.length>12)events=events.slice(-12)}
  const instant=paused||reduce.matches,immediate=-FT.fadeIn;
  if(!selected){
   // A touch needs room for what it reaches as well as for itself; otherwise full water shows no arrival.
   if(manual)for(let i=0,need=1+(W<F.mobileBreakpoint?F.mobileRelated:F.desktopRelated);i<need&&nodes.length>limit()-need;i++)if(!makeRoom(true))break;
   const candidate={id,fragment:origin,reason:{mode:'random'},paths:[]};
   noteSeed(origin);
   if(nodes.length<limit())addWord(candidate,{x,z},instant?immediate:T.originDelay);
   else record(candidate,false);
  }
  const count=Math.min(W<F.mobileBreakpoint?F.mobileRelated:F.desktopRelated,Math.max(0,limit()-nodes.length));
  const blocked=[id,...occupied()];
  // Only an article link carries the swell on. A sentence with no linked article sends out its swell alone.
  let first=null;const turn=random(0,Math.PI*2);
  for(let i=0;i<count;i++){
   let hop=1,choice=null;
   if(i===1&&first){choice=linkedCompanion(reach,graph,first,blocked,[...recentArticles,origin.articleId]);if(choice)hop=2}
   if(!choice)choice=linkedCompanion(reach,graph,origin,blocked,recentArticles);
   if(!choice)break;
   const seed=choice.seed;blocked.push(seed.id);noteSeed(seed);if(i===0)first=seed;
   const a=turn+i*2.3,r=hop===2?REACH.secondStepRadius:REACH.firstStepRadius+i*.05;
   const node=addWord({id:seed.id,fragment:seed,reason:choice.reason,paths:choice.paths,hop},{x:x+Math.cos(a)*r,z:z+Math.sin(a)*r*.8},instant?immediate:0);
   // It rises when the front has travelled the distance to where it was actually placed.
   if(node)dawn.lights++;
   if(node&&!instant){node.made=t;node.ex=x;node.ez=z;node.born=t+clamp((Math.hypot(node.x-x,node.z-z)-R.initialRadius)/R.radiusPerSecond,REACH.minArrival,REACH.maxArrival)}
  }
  updateWords();ringDraw();
 }
 function updateWords(){
  for(const n of [...nodes]){
   if(!paused&&!reduce.matches&&t-n.born>=fragmentLifetime(n.fragment.text)&&!protectedWord(n)){removeNode(n);continue}
   const opacity=wordOpacity(n);
   n.el.style.opacity=opacity;n.el.disabled=opacity<.30&&!protectedWord(n);n.el.style.visibility=opacity<.025?'hidden':'visible';
   if(!n.recorded&&opacity>=.30){n.recorded=true;record(n,true)}
   // The passing swell shifts what lies under it.
   if(n.hop&&n.ex!=null&&!paused&&!reduce.matches){
    const d=Math.hypot(n.x-n.ex,n.z-n.ez)-frontRadius(t-n.made),w=Math.exp(-d*d/.0030);
    n.el.style.translate=(Math.sin(t*5.2)*1.5*w).toFixed(2)+'px '+(Math.cos(t*4.1)*2.4*w).toFixed(2)+'px';
    n.el.style.filter=t<n.born+.6?'blur('+(1-.6*w).toFixed(2)+'px)':'none';
   }else if(n.hop){n.el.style.translate='';n.el.style.filter=''}
  }
  if(pin)positionPanel(pin);
 }
 function auto(){
  if(nodes.length<limit()){
   const p=unprojectAt(random(.18,.82)*W,random(.22,.77)*H);impact(p.x,p.z);
  }
  nextAuto=t+nextAutoDelay();
 }
 function pauseState(v){
  const settle=(v||reduce.matches)&&!paused;
  paused=v||reduce.matches;last=null;clock.pause();
  if(settle)for(const n of nodes)n.born=t-FT.fadeIn;
  updateWords();
  $('pause').innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paused?'M8 5l11 7-11 7z':'M9 5v14M15 5v14')+'"/></svg>';
  const label=reduce.matches?'軽減モーションで停止中':paused?'再生':'一時停止';
  $('pause').title=label;$('pause').setAttribute('aria-label',label);$('pause').setAttribute('aria-pressed',String(paused));$('pause').disabled=reduce.matches;run();
 }
 function canRun(){return !signal.aborted&&lifecycle?.active!==false&&visible&&!panel.hidden&&!document.hidden&&!paused&&!reduce.matches&&!$('dialog').open}
 function frame(now){
  raf=0;if(!canRun()){last=null;clock.pause();return}
  if(last!==null)t+=Math.max(0,Math.min(.1,(now-last)/1000));
  last=now;clock.tick(now);
  if(t>=nextAuto)auto();
  if(t>=T.hint)$('hint').classList.add('dismissed');
  events=events.filter(e=>t-e.born<ringLife);outside=disturbance.advance(clock.seconds);
  background();drawDisturbances();ringDraw();updateWords();raf=frames.request(frame);
 }
 function run(){
  if(raf)frames.cancel(raf);raf=0;last=null;clock.pause();
  if(canRun())raf=frames.request(frame);
 }
 function fit(){
  const header=document.querySelector('.masthead');
  host.style.setProperty('--pond-offset',Math.ceil((header?.getBoundingClientRect().height??112)+28)+'px');
 }
 function resize(){
  const b=pond.getBoundingClientRect();if(!b.width||!b.height)return;
  if(b.width===W&&b.height===H&&Math.min(devicePixelRatio||1,2)===dpr)return;
  W=b.width;H=b.height;dpr=Math.min(devicePixelRatio||1,2);
  pond.style.setProperty('--pond-word-inset',peripheralInsets(W).wordInset+'px');
  for(const c of [water,rings,disturbanceWater,disturbanceAir]){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);c.getContext('2d').setTransform(dpr,0,0,dpr,0,0)}
  const retained=[];
  for(const n of [...nodes].sort((a,b)=>Number(protectedWord(b))-Number(protectedWord(a)))){
   if(retained.length<limit()&&fitNode(n,retained))retained.push(n);
   else if(protectedWord(n)){fitNode(n,[]);retained.push(n)}
   else removeNode(n);
  }
  background(true);drawDisturbances(true);ringDraw();updateWords();
 }
 $('surface').onclick=e=>{
  const r=pond.getBoundingClientRect(),pt=e.detail===0?{x:W*.5,y:H*.48}:{x:e.clientX-r.left,y:e.clientY-r.top};
  const p=unprojectAt(pt.x,pt.y);$('hint').classList.add('dismissed');releasePin();impact(p.x,p.z,null,false,true);
  nextAuto=Math.max(nextAuto,t+T.manualAutoGap);
 };
 $('pause').onclick=()=>pauseState(!paused);
 $('release').onclick=()=>releasePin(true);
 $('reason').addEventListener('toggle',()=>{if(pin)positionPanel(pin)},{signal});
 function restoreRecord(entry){
  $('dialog').close();
  let n=nodes.find(n=>n.fragment.id===entry.fragment.id);
  if(!n){
   releasePin();
   const other=nodes.find(n=>n.id===entry.id&&!protectedWord(n));if(other)removeNode(other);
   makeRoom();
   n=addWord(entry,unprojectAt(W*.5,H*.48),-FT.fadeIn);
   while(!n){
    const old=nodes.find(o=>!protectedWord(o));if(!old)break;
    removeNode(old);n=addWord(entry,unprojectAt(W*.5,H*.48),-FT.fadeIn);
   }
  }
  if(n){
   n.paths=entry.paths;n.reason=entry.reason;touch(n);n.el.focus({preventScroll:true});
  }else{
   $('announce').textContent='水面に配置できませんでした。言葉は余韻に残っています。';
  }
 }
 function refreshHistory(){
  const box=$('trace');box.replaceChildren();
  for(const entry of [...history.values()].reverse()){
   const row=element('div',''),b=element('button','',entry.fragment.text);b.type='button';b.style.width='100%';
   b.append(element('small','',title(entry.id)+' · '+provenance(entry.fragment)));
   if(!entry.seen)b.append(element('small','','未表示の候補'));
   b.onclick=()=>restoreRecord(entry);
   row.append(b);box.append(row);
  }
  if(!history.size)box.append(element('p','','まだ余韻はありません。'));
  $('clear').disabled=!history.size;$('cutup').disabled=!history.size;
  $('cutup-status').textContent='';$('cutup-manual').hidden=true;
 }
 // The residue leaves only as fragments cut loose from their articles: no title, no URL, and an
 // order drawn afresh at every copy. The Reader calls no model and sends or stores nothing; the
 // words go to the observer's clipboard on this explicit action only.
 async function copyCutup(){
  const texts=[...history.values()].map(entry=>entry.fragment.text);if(!texts.length)return;
  const prompt=cutupPrompt(texts),status=$('cutup-status'),manual=$('cutup-manual');
  try{
   await navigator.clipboard.writeText(prompt);
   status.textContent='コピーしました（断片'+texts.length+'片、約'+prompt.length+'字）。ChatGPTに貼り付けてください。';manual.hidden=true;
  }catch{
   status.textContent='コピーできませんでした。下の文面を選択してコピーしてください。';
   manual.value=prompt;manual.hidden=false;manual.focus();manual.select();
  }
 }
 $('cutup').onclick=copyCutup;
 $('memory').onclick=()=>{refreshHistory();$('dialog').showModal();run()};
 $('close').onclick=()=>$('dialog').close();$('dialog').addEventListener('close',run,{signal});
 $('clear').onclick=()=>{history.clear();refreshHistory()};
 const fullscreen=bindFullscreen({scene:$('scene'),root,expanded:$('expanded'),button:$('full'),signal,lifecycle,
  blocked:()=>$('dialog').open,
  onChange:()=>{if(lifecycle?.active!==false){fit();resize();run()}},
  onError:()=>{$('announce').textContent='画面を切り替えられませんでした。'}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!fullscreen.isExpanded()&&!$('dialog').open&&pin){e.preventDefault();releasePin(true)}},{signal});
 let lastReduced=reduce.matches;
 function motionChanged(){
  lastReduced=reduce.matches;
  if(reduce.matches){
   disturbance.cancel(clock.seconds);outside=null;drawDisturbances(true);events=[];for(const n of nodes){n.born=t-FT.fadeIn;n.frozen=false}pauseState(true);updateWords();ringDraw();
  }else{drawDisturbances(true);pauseState(paused)}
 }
 const onActivate=lifecycle?.onActivate??(start=>start(signal));
 function observePond(activeSignal){
  const recolor=()=>{background(true);drawDisturbances(true);ringDraw()};
  window.addEventListener('vivia-appearance-change',recolor,{signal:activeSignal});recolor();
  const ro=new ResizeObserver(()=>{if(!activeSignal.aborted){fit();resize()}});
  const io=new IntersectionObserver(es=>{if(activeSignal.aborted)return;visible=es.at(-1).isIntersecting;run()});
  document.addEventListener('visibilitychange',run,{signal:activeSignal});
  reduce.addEventListener('change',motionChanged,{signal:activeSignal});
  activeSignal.addEventListener('abort',()=>{
   visible=false;run();ro.disconnect();io.disconnect();
   if($('dialog').open)$('dialog').close();
   if(fullscreen.isExpanded()&&!signal.aborted)fullscreen.close();
  },{once:true});
  fit();resize();if(lastReduced!==reduce.matches)motionChanged();
  ro.observe(pond);io.observe(pond);
 }
 signal.addEventListener('abort',()=>{if(raf)frames.cancel(raf);clock.pause();if($('dialog').open)$('dialog').close()},{once:true});
 fit();resize();pauseState(paused);onActivate(observePond);
 if(reduce.matches){const p=unprojectAt(W*.45,H*.47);impact(p.x,p.z)}
}
