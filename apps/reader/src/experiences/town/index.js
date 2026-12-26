// 町 (prototype): the town across the water at night (DESIGN.md, 町). The model places the
// houses; this module paints them once for a size and puts one button on each lit window.
// By day a city is its lines; at night no outline is drawn and the lights imply the houses.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {townLamps,townLayout,litHouses,lampWhen,rng,LIGHT_HOURS} from './model.js?v=town1';

const rgb=(c,a=1)=>'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+a+')';
const scale=(c,f)=>c.map(v=>Math.max(0,Math.min(255,v*f)));
// Cream, a little to the warm side of the paper. Gold is kept for candidates and is not used.
const WARM=[250,240,214],COOL=[232,240,224],GLOW=[214,206,168],DEEP=[8,15,12];

function ridgePath(g,line,step,bottom){
  g.beginPath();g.moveTo(0,bottom);
  line.forEach((y,i)=>g.lineTo(i*step,y));
  g.lineTo((line.length-1)*step,bottom);g.closePath();
}
function drawHouse(g,h){
  const {x,y,w,s}=h,base=[9+9*h.depth,16+13*h.depth,13+11*h.depth];
  const wall=rgb(scale(base,h.tone*.8)),roof=rgb(scale(base,h.tone*1.45+.08)),side=rgb(scale(base,h.tone*1.12));
  const poly=(fill,points)=>{g.fillStyle=fill;g.beginPath();points.forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));g.closePath();g.fill()};
  if(h.form==='side'){
    g.fillStyle=wall;g.fillRect(x-w/2,y-h.h,w,h.h);
    poly(roof,[[x-w/2-1.5*s,y-h.h],[x+w/2+1.5*s,y-h.h],[x+w/2-2.5*s+h.skew,y-h.h-h.roof],[x-w/2+2.5*s+h.skew,y-h.h-h.roof]]);
  }else if(h.form==='gable'){
    const gw=w*.7,rf=h.roof*1.25,edge=x+(h.deep>0?gw/2:-gw/2);
    poly(wall,[[x-gw/2,y],[x-gw/2,y-h.h],[x,y-h.h-rf],[x+gw/2,y-h.h],[x+gw/2,y]]);
    poly(roof,[[edge,y-h.h],[x,y-h.h-rf],[x+h.deep,y-h.h-rf-s],[edge+h.deep,y-h.h-s]]);
    poly(h.deep>0?side:rgb(scale(base,h.tone*.62)),[[edge,y-h.h],[edge+h.deep,y-h.h-s],[edge+h.deep,y-s],[edge,y]]);
  }else{
    g.fillStyle=wall;g.fillRect(x-w/2,y-h.h,w,h.h);
    poly(roof,[[x-w/2-1.5*s,y-h.h],[x+w/2+1.5*s,y-h.h],[x+w/2-3*s,y-h.h-h.roof*.8],[x-w/2+3*s,y-h.h-h.roof*.8]]);
    const lw=w*h.wing,lx=x+h.wingSide*(w/2+lw/2-1),top=y-h.h*.55;
    g.fillStyle=rgb(scale(base,h.tone*.7));g.fillRect(lx-lw/2,top,lw,h.h*.55);
    poly(side,[[lx-lw/2-s,top],[lx+lw/2+s,top],[lx+lw/2,top-3*s],[lx-lw/2,top-3*s]]);
  }
}
function drawTree(g,t){
  g.fillStyle=rgb([6+5*t.depth,11+8*t.depth,9+6*t.depth]);
  g.beginPath();g.moveTo(t.x-t.foot,t.y);
  const c=t.crown;
  for(let i=0;i<c.length;i++){
    const [px,py]=c[i],[nx,ny]=c[Math.min(c.length-1,i+1)];
    g.quadraticCurveTo(t.x+px,t.y+py,t.x+(px+nx)/2,t.y+(py+ny)/2);
  }
  g.lineTo(t.x+t.foot,t.y);g.closePath();g.fill();
}
// A light as light: a soft round fall-off, added to what is under it. No square edge.
function glow(g,x,y,radius,alpha,colour=GLOW){
  const fall=g.createRadialGradient(x,y,0,x,y,radius);
  fall.addColorStop(0,rgb(colour,alpha));fall.addColorStop(.35,rgb(colour,alpha*.42));fall.addColorStop(1,rgb(colour,0));
  g.fillStyle=fall;g.fillRect(x-radius,y-radius,radius*2,radius*2);
}
function drawLamp(g,lit){
  const {x,y,w,h,power,house}=lit,s=house.s,win=house.window;
  const colour=WARM.map((v,i)=>v+(COOL[i]-v)*win.warm*.8);
  g.globalCompositeOperation='lighter';
  glow(g,x,y,7*s+w,power*.5);glow(g,x,y,30*s,power*.2);glow(g,x,y,95*s,power*.07);
  if(lit.lamp.level===1&&win.spill)glow(g,x,y+h+3*s,6*s+w*.6,power*.12);
  g.globalCompositeOperation='source-over';
  if(win.soft){   // behind a curtain: the window itself has no edge
    g.save();g.translate(x,y);g.scale(1,h/w*1.25);glow(g,0,0,w*.9,power*.95,colour);g.restore();
  }else{
    g.fillStyle=rgb(colour,.55+.45*power);g.fillRect(x-w/2,y-h/2,w,h);
    if(win.wide){g.fillStyle=rgb(DEEP,.5);g.fillRect(x-.4*s,y-h/2,.8*s,h)}
  }
}

// The whole scene for one size, drawn once. Nothing in it moves.
function sceneImage(L,lit,width,doc){
  const {W,H,water,step}=L.frame,k=width/W,canvas=doc.createElement('canvas');
  canvas.width=width;canvas.height=Math.round(H*k);
  const g=canvas.getContext('2d');g.setTransform(k,0,0,k,0,0);
  // Sky: dark above, with the light that is left lying along the ridge.
  const sky=g.createLinearGradient(0,0,0,water);
  sky.addColorStop(0,'#16241f');sky.addColorStop(.42,'#22352e');sky.addColorStop(.74,'#3f5a4d');sky.addColorStop(1,'#73917b');
  g.fillStyle=sky;g.fillRect(0,0,W,water);
  g.globalCompositeOperation='lighter';
  g.save();g.translate(W*.76,water-H*.04);g.scale(1,.42);glow(g,0,0,W*.5,.2,[150,170,128]);g.restore();
  g.globalCompositeOperation='source-over';
  const r=rng(77);
  for(let i=0;i<7;i++){   // long thin cloud, darker than the light behind it
    const cx=r()*W,cy=water*(.3+.5*r()),rx=W*(.16+.2*r());
    g.save();g.translate(cx,cy);g.scale(1,.05+.04*r());glow(g,0,0,rx,.26,[14,24,20]);g.restore();
  }
  ridgePath(g,L.far,step,water);g.fillStyle='#2c4036';g.fill();
  const haze=g.createLinearGradient(0,water-H*.1,0,water);
  haze.addColorStop(0,'rgba(108,138,116,0)');haze.addColorStop(1,'rgba(108,138,116,.2)');
  g.fillStyle=haze;g.fillRect(0,water-H*.1,W,H*.1);
  ridgePath(g,L.near,step,water);g.fillStyle='#0d1612';g.fill();
  for(const item of L.items)item.kind==='tree'?drawTree(g,item):drawHouse(g,item);
  // Water: the dark town above, turned over and softened by drawing it small and large again.
  // It is taken before the lights are lit, so that each light reaches the water only as a broken streak.
  const depth=H-water,small=doc.createElement('canvas');
  small.width=Math.max(1,Math.round(width/10));small.height=Math.max(1,Math.round(depth*k/10));
  const sg=small.getContext('2d');
  sg.translate(0,small.height);sg.scale(1,-1);
  sg.drawImage(canvas,0,Math.round((water-depth)*k),width,Math.round(depth*k),0,0,small.width,small.height);
  // The lights after the houses, so a nearer roof does not put one out.
  for(const one of lit)drawLamp(g,one);
  // Once more, smaller still, so that the turned-over ridge has no hard edge in the water.
  const soft=doc.createElement('canvas');soft.width=Math.max(1,Math.round(small.width/3));soft.height=Math.max(1,Math.round(small.height/3));
  const fg=soft.getContext('2d');fg.imageSmoothingQuality='high';fg.drawImage(small,0,0,soft.width,soft.height);
  sg.setTransform(1,0,0,1,0,0);sg.imageSmoothingQuality='high';sg.drawImage(soft,0,0,small.width,small.height);
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  g.drawImage(small,0,water,W,depth);
  const deep=g.createLinearGradient(0,water,0,H);
  deep.addColorStop(0,rgb(DEEP,.3));deep.addColorStop(1,rgb(DEEP,.72));
  g.fillStyle=deep;g.fillRect(0,water,W,depth);
  const w=rng(301);
  for(let i=0,count=Math.round(1300*W/1440);i<count;i++){   // ripples, as short lifts and falls of tone
    const d=Math.pow(w(),1.6),y=water+depth*d,x=w()*W,len=(10+60*w())*(.4+d*1.6);
    g.fillStyle=w()<.5?'rgba(150,180,160,'+(.02+.05*w())+')':'rgba(0,0,0,'+(.05+.12*w())+')';
    g.fillRect(x,y,len,.6+d);
  }
  g.globalCompositeOperation='lighter';
  for(const one of lit){   // each light broken down the water
    const q=rng(Math.round(one.x*13+one.y*7)),s=one.house.s,length=(85+180*one.power)*(.55+.45*s);
    for(let d=(water-one.house.y)*.14;d<length&&d<depth-2;d+=(1+2.5*q())*(1+d/length*2)){
      const f=d/length,a=one.power*Math.pow(1-f,1.5)*(.45+.55*s)*(.25+.75*q()),wide=(2+3*q())*(1+f*2.4)*s+1.5;
      g.fillStyle=rgb([236,228,200],a*.85);
      g.fillRect(one.x+(q()-.5)*(3+f*18)-wide/2,water+d,wide,.8+f*1.3);
    }
    g.save();g.translate(one.x,water);g.scale(1,3.2);glow(g,0,0,26*s,one.power*.06);g.restore();
  }
  g.globalCompositeOperation='source-over';
  g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,water-.75,W,1.5);
  const edge=g.createRadialGradient(W/2,H*.55,H*.35,W/2,H*.55,Math.hypot(W/2,H*.6));
  edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,0,0,.3)');
  g.fillStyle=edge;g.fillRect(0,0,W,H);
  return canvas;
}

const css=`
:host{display:block}
.town{max-width:1440px;margin:0 auto;padding:var(--vv-padding,clamp(12px,2vw,26px));color:var(--vv-ink)}
.town *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.town-head{display:flex;align-items:center;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.town-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.town-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.town-stage{position:relative;width:100%;aspect-ratio:var(--aspect,1440/900);border-radius:6px;overflow:hidden;background:#0d1612}
.town-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.town-lamps{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.town-lamps button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-50%)}
.town-lamps button:focus-visible,.town-card a:focus-visible,.town-card button:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.town-card{position:absolute;z-index:2;max-width:min(320px,calc(100% - 24px));padding:12px 44px 12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5}
.town-card[hidden]{display:none}
.town-card b{display:block;font:500 16px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.town-card span{display:block;margin-top:2px;font-size:12px;line-height:1.5;color:#B9C8AE;font-variant-numeric:tabular-nums}
.town-card a{display:inline-block;margin-top:6px;min-height:24px;font-size:12px;line-height:24px;color:#B9C8AE;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.town-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#B9C8AE;cursor:pointer}
.town-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.town-key{margin:10px 0 0;font-size:12px;line-height:1.6;color:var(--vv-subtle)}
@media(forced-colors:active){.town-lamps button:focus-visible{outline-color:Highlight}}
`;

// landscape: the map snapshot. history: the view-counter intervals, or null when they could
// not be read — the town is still drawn, with no light in it.
export function mountTown(panel,{landscape,history},{signal,now=Date.now()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-town';host.setAttribute('aria-label','町');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','town'),head=el('header','town-head'),total=el('p');
  const stage=el('div','town-stage'),canvas=el('canvas'),list=el('ul','town-lamps'),card=el('div','town-card'),key=el('p','town-key');
  canvas.setAttribute('aria-hidden','true');card.hidden=true;card.setAttribute('role','status');
  head.append(el('h2','','町'),total);stage.append(canvas,list,card);wrap.append(head,stage,key);root.replaceChildren(style,wrap);

  const lamps=townLamps(history,now),days=LIGHT_HOURS/24;
  let L=null,lit=[],narrow=null,chosen=null,scene=null;
  key.textContent='家はページ、家のまとまりは地図の話題です。灯りは、この'+days+'日に閲覧数が増えたページで、日がたつと暗くなり、'+days+'日で消えます。だれが開いたかは分かりません。山、空、水、木は景色で、データではありません。';
  function say(){
    const one=lit.find(l=>l.house.id===chosen);
    for(const button of list.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.id===chosen));
    if(!one){card.hidden=true;return}
    const {W,H}=L.frame,link=el('a','','原文を開く'),close=el('button');
    link.href=sourceURL(one.house.title);link.target='_blank';link.rel='noopener';
    close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
    close.addEventListener('click',()=>{chosen=null;say();list.querySelector('button[data-id="'+one.house.id+'"]')?.focus()});
    card.replaceChildren(el('b','',one.house.title),el('span','',lampWhen(one.lamp)+'開かれました · この'+days+'日で'+one.lamp.count+'回'),link,close);
    card.hidden=false;
    // Beside the light, on the side with more room, and above it; in a narrow view, below the town.
    const right=one.x<W*.5,high=one.y/H;
    card.style.cssText=narrow?'left:12px;right:12px;bottom:12px':(right?'left:'+(one.x/W*100+1.4)+'%':'right:'+((1-one.x/W)*100+1.4)+'%')+';bottom:'+((1-high)*100+2.5)+'%';
  }
  function paint(){
    const box=stage.getBoundingClientRect();if(!box.width||!L)return;
    const {W,H}=L.frame,ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),height=Math.round(width*H/W);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    if(scene?.width!==width||scene.layout!==L){scene=sceneImage(L,lit,width,doc);scene.layout=L}
    const g=canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);g.drawImage(scene,0,0);
    const one=lit.find(l=>l.house.id===chosen);
    if(one){   // the chosen light is a little fuller; no ring is drawn round it
      g.setTransform(width/W,0,0,width/W,0,0);g.globalCompositeOperation='lighter';
      glow(g,one.x,one.y,44*one.house.s,.3);g.globalCompositeOperation='source-over';
    }
    say();
  }
  // The town is laid out for a width class; only a change of class lays it out again.
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow||!L){
      narrow=next;L=townLayout(landscape,narrow);lit=litHouses(L,lamps);
      const {W,H}=L.frame;stage.style.setProperty('--aspect',W+'/'+H);
      total.textContent=!L.houses.length?'地図のページがありません。':history?lit.length+'の部屋に灯り · この'+days+'日に、だれかが開いたページ':'閲覧の記録を読めないため、灯りは描いていません';
      // Brightest first for reading order; each button names the page and when it was opened.
      list.replaceChildren(...[...lit].sort((a,b)=>b.power-a.power).map(one=>{
        const item=el('li'),button=el('button','',one.house.title+'、'+lampWhen(one.lamp)+'開かれました');
        button.type='button';button.dataset.id=one.house.id;button.title=one.house.title;
        button.style.cssText='left:'+(one.x/W*100)+'%;top:'+(one.y/H*100)+'%';
        item.append(button);return item}));
    }
    paint();
  }
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    chosen=chosen===button.dataset.id?null:button.dataset.id;paint();
  },{signal});
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape'&&chosen){chosen=null;paint()}},{signal});
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  signal?.addEventListener('abort',()=>observer.disconnect(),{once:true});
  compose();
}
