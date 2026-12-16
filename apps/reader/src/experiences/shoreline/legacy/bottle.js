import {WORLD_SPEC} from '../../../runtime/world/tokens.js';
import {createBottle} from './bottle-model.js';
import {makeSurface,node,control,drawSky} from '../../../runtime/world/surface.js?v=vds090-full1-r04e2a-diurnal1';
import {mix,clamp} from '../../../runtime/world/encounter.js';
const B=WORLD_SPEC.bottleArrival;
const bottleSvg='<svg viewBox="-29 -55 58 110" aria-hidden="true"><path d="M-8 -43H8V-26Q8 -19 18 -14Q23 -10 23 -2V39Q23 46 15 46H-15Q-23 46 -23 39V-2Q-23 -10 -18 -14Q-8 -19 -8 -26Z" fill="#E1E9D9" fill-opacity=".65" stroke="#668C7C" stroke-width="1.1"/><rect x="-7" y="-51" width="14" height="12" rx="2" fill="#A89B7D"/><rect x="-12" y="-3" width="23" height="37" rx="1" fill="#F1EEE5" stroke="#B9B29A" stroke-width=".6"/><path d="M-7 5H6M-7 11H5M-7 17H6M-7 23H3" stroke="#A89B7D" stroke-width=".6"/><path d="M-18 2V36" stroke="#F1EEE5" stroke-width="1.4"/></svg>';
export function mount(panel,world,signal){
 const ui=makeSurface(panel,'bottle',world,signal),model=createBottle(world);
 const bottle=node('button','world-bottle');bottle.type='button';bottle.setAttribute('aria-label','瓶を開封する');bottle.title='瓶を開封する';bottle.innerHTML=bottleSvg;
 function release(){model.release(ui.clock.seconds,ui.staticMode);ui.paint()}
 function receive(){const article=model.receive();if(!article)return;ui.article(article,bottle,'海へ戻す',release);ui.paint()}
 bottle.addEventListener('click',receive,{signal});ui.words.append(bottle);
 const receiveButton=control('受け取る',null,receive),skip=control('見送る',null,release);ui.bottom.append(receiveButton,skip);
 function draw({ctx,W,H,t,staticMode}){
  if(!staticMode)model.tick(t);
  drawSky(ctx,W,H,t,'#E1E9DF','#B9CEC2');
  ctx.strokeStyle='#668C7C';ctx.lineWidth=.65;
  for(let j=0;j<11;j++){ctx.globalAlpha=.10+j*.016;ctx.beginPath();for(let i=0;i<=80;i++){const x=i/80,y=H*(.04+j*.092+.009*Math.sin(x*8+t*.14+j*.21));(i?ctx.lineTo:ctx.moveTo).call(ctx,W*x,y)}ctx.stroke()}ctx.globalAlpha=1;
  const phase=model.phase,p=model.progress(t),far=phase==='drifting'?p:phase==='releasing'?1-p:1;
  const x=phase==='releasing'?mix(.54,.15,p):mix(.79,.54,p),y=phase==='releasing'?mix(.57,.23,p):mix(.23,.57,p);
  const px=clamp(W*(x+(ui.reduced?0:Math.sin(t*.61)*.008)),50,W-50),py=clamp(H*(y+(ui.reduced?0:Math.sin(t*.88)*.006)),65,H-80);
  const length=mix(B.farLengthPx[0],clamp(W*.16,B.arrivalLengthPx[0],B.arrivalLengthPx[1]),far);
  const available=phase==='drifting'||phase==='arrived';
  const shown=available||phase==='releasing';
  const size=Math.max(44,length);bottle.hidden=!shown;bottle.disabled=!available;bottle.tabIndex=available?0:-1;
  bottle.style.left=px+'px';bottle.style.top=py+'px';bottle.style.width=size+'px';bottle.style.height=size+'px';
  const svg=bottle.firstElementChild;svg.style.width=length+'px';svg.style.height=length+'px';svg.style.transform='rotate('+(55+(ui.reduced?0:Math.sin(t*.52)*B.rotationMaxDeg))+'deg)';
  bottle.style.opacity=phase==='releasing'?String(1-p*.7):'1';
  receiveButton.disabled=!available;skip.disabled=!available;
  if(shown){ctx.strokeStyle='#668C7C';ctx.lineWidth=.65;for(let j=0;j<2;j++){ctx.globalAlpha=(.27-j*.13)*far;ctx.beginPath();ctx.ellipse(px,py+length*.23,length*(.58+j*.22),length*(.10+j*.045),-.1,0,Math.PI*2);ctx.stroke()}}ctx.globalAlpha=1;
 }
 ui.start({render:draw,onStatic:()=>{if(ui.reduced){if(model.phase==='releasing')model.release(ui.clock.seconds,true);model.settle()}}});
}
