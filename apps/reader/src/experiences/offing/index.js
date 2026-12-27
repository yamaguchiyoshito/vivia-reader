// 沖合 (prototype): built-up towns on rocks, seen from offshore (DESIGN.md, 沖合). The islands
// are those of the map; each lies off at the distance that the time since its own last page
// gives. The reader looks round by dragging, comes to an island by pressing it, and from a
// room goes out to the page. The band of time looks back to the end of an earlier day.
// The model builds the towns, render.js paints them, and this module sets them on the sea.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {buildTown,offingIslands,islandAt,offingDays,offingText,offingLinks,linkAt,reefRocks,dayEnd,dayText,FAR_HOURS,OFF} from './model.js?v=offing4';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {renderTown,reflectTown} from './render.js?v=offing4';
import {createSea} from './sea.js?v=offing4';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M9 6.5v11l9-5.5z"/><path class="halt" d="M9 7v10M15 7v10"/></svg>';
const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const MIST='220,228,212',HORIZON=.4,KEY='vivia-offing-far2';
// How pale an island is at its depth: the haze is the time. Past ten days it pales only a little more.
const hazeOf=deep=>.78*Math.pow(Math.max(0,Math.min(1,deep)),1.25)+.1*Math.max(0,Math.min(1,deep-1));
const smooth=t=>t*t*(3-2*t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function rng(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
// One soft body of aerated water, with no edge; spray is built of many of these laid over each
// other, never of round dots. Its tone is the sky's cream toward pale green, not white.
function puff(doc,tone='238,240,228',firm=0){
  const c=doc.createElement('canvas');c.width=c.height=64;
  const g=c.getContext('2d'),fall=g.createRadialGradient(32,32,0,32,32,32);
  fall.addColorStop(0,'rgba('+tone+',1)');if(firm)fall.addColorStop(.5,'rgba('+tone+',.8)');else fall.addColorStop(.45,'rgba('+tone+',.5)');fall.addColorStop(1,'rgba('+tone+',0)');
  g.fillStyle=fall;g.fillRect(0,0,64,64);return c;
}
const GRAVITY=9.8,SPRAY_LIFE=8.5;   // metres a second squared; seconds until the last foam is gone
// A wave breaking on the rock at one stretch of shore. `size` 1 throws water about a house and
// a half high, and a large one (every third, while the town moves) four or five houses. Everything is in metres from the stretch's middle.
function breakWave(random,size){
  // The wall of water runs along the shore: it stands up from one end to the other.
  // Water is thrown and falls; it does not swell and fade. Three sizes: a few heavy bodies,
  // many drops, and the fine mist that comes off only after the top.
  const half=(3.2+4.2*random())*Math.pow(size,.7),parts=[],from=random()<.5?-1:1,sweep=.28*Math.sqrt(size),root=Math.sqrt(size),large=size>2.2,throwUp=large?1.32:1,more=large?1.6:1;   // the large one goes four or five houses up, and is thicker for it
  const fingers=Array.from({length:3+Math.round(2*root)},()=>({at:random()*2-1,lift:.75+.25*random()}));
  const reach=along=>{let best=.5;for(const f of fingers)best=Math.max(best,f.lift*Math.exp(-Math.pow((along-f.at)/.16,2)));return best*(1-.35*along*along)};
  for(let i=0,n=Math.round((26+20*size)*more);i<n;i++){   // heavy bodies: the root of the wall, firm at the edge, green underneath
    const along=random()*2-1;
    parts.push({x:along*half,vx:along*1.2+(random()-.5)*.8,vy:(5+3.5*random())*root*throwUp*(.55+.45*reach(along))*(.35+.4*random()),wait:(along*from+1)*sweep+random()*.1,r:(.28+.5*random()*random())*root*(large?1.25:1),a:.75+.25*random(),kind:random()<.55?2:0,torn:1,heavy:1});
  }
  for(let i=0,n=Math.round((80+90*size)*more);i<n;i++){   // drops: thrown up in fingers, drawn out along the way they fly, they come down
    const along=random()*2-1,up=.35+.65*random();
    parts.push({x:along*half,vx:along*1.8+(random()-.5)*1.6,vy:(5.5+4.5*random())*root*throwUp*reach(along)*up,wait:(along*from+1)*sweep+random()*.18,r:(.1+.34*random()*random()*random())*root,a:.55+.4*random(),kind:up<.55&&random()<.5?2:1,torn:1});
  }
  for(let i=0,n=Math.round(5+5*size);i<n;i++){   // mist: off the top, down the wind
    const vy=(5+3*random())*root*throwUp;
    parts.push({x:(random()*2-1)*half*.7,vx:1.6+1.8*random(),vy,wait:sweep+vy/GRAVITY*.9+random()*.3,r:(1+1.1*random())*root,a:.06+.04*random(),mist:1});
  }
  // The air takes the speed out of the water: fastest as it leaves, soon dull; the smaller the
  // drop, the sooner. Only the heavy water falls near a parabola. The throw allows for it, so
  // that the height it reaches stays what it was. Along the shore the wall is highest where
  // the wave struck first and lower toward the end it runs to.
  for(const part of parts){
    if(part.mist)continue;
    const k=part.k=clamp(.1/(part.r/root),.22,1.15),want=Math.pow(part.vy*(1-.3*(part.x/half*from+1)/2),2)/(2*GRAVITY);
    let low=part.vy*.5,high=part.vy*4;
    for(let i=0;i<14;i++){const v=(low+high)/2;if(v/k-GRAVITY/(k*k)*Math.log(1+k*v/GRAVITY)<want)low=v;else high=v}
    part.vy=(low+high)/2;
  }
  return {half,parts,size};
}

const css=`
:host{display:block}
.offing{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.offing *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.offing-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.offing-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.offing-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.offing-info{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.offing-info svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.offing-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.offing-stage{position:relative;width:100%;aspect-ratio:1440/680;border-radius:6px;overflow:hidden;background:#DCE4D4;touch-action:pan-y;cursor:grab;-webkit-user-select:none;user-select:none}
.offing-stage.held{cursor:grabbing}
.offing-stage:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.offing.narrow .offing-stage{aspect-ratio:3/4}
.offing-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.offing-legend[hidden],.offing-card[hidden],.offing-time[hidden]{display:none}
.offing-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(400px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(38,61,48,.94);color:#F1EEE5;font:12px/1.6 system-ui,sans-serif;cursor:auto}
.offing-legend dt{font-weight:600;white-space:nowrap}
.offing-legend dd{margin:0;color:#B9C8AE}
/* A room's small card: the title, when it was written, and the way out to the page. */
.offing-card{position:absolute;z-index:2;left:0;top:0;width:max-content;max-width:min(300px,calc(100% - 24px));padding:10px 14px 4px;border-radius:8px;background:rgba(38,61,48,.94);color:#F1EEE5;font:12px/1.6 system-ui,sans-serif;cursor:auto}
.offing-card b{display:block;font:500 15px/1.45 "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif;overflow-wrap:anywhere}
.offing-card span{display:block;color:#B9C8AE;font-variant-numeric:tabular-nums}
.offing-card a{display:inline-flex;align-items:center;min-height:44px;color:#F1EEE5;text-underline-offset:3px}
.offing.narrow .offing-card{width:calc(100% - 24px);max-width:none}
.offing-card a:focus-visible{outline:2px solid #F1EEE5;outline-offset:2px;border-radius:2px}
/* Time is a band of light, brighter where more pages were written. The native range lies over it unseen. */
.offing-time{position:absolute;z-index:1;left:12px;right:12px;bottom:10px;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:0 12px;align-items:center;min-height:44px;padding:0 18px 0 0;border-radius:22px;background:rgba(38,61,48,.5);color:#F1EEE5;font:12px/1.5 system-ui,sans-serif;cursor:auto}
.offing-time output{min-width:4.5em;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
/* Playing the days through is the reader's to start: an icon, no words. */
.offing-play{display:grid;place-items:center;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:none;color:#F1EEE5;cursor:pointer}
.offing-play svg{width:22px;height:22px;fill:currentColor;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.offing-play .halt,.offing-play[aria-pressed="true"] .go{display:none}
.offing-play[aria-pressed="true"] .halt{display:inline}
.offing-play:focus-visible{outline:2px solid #F1EEE5;outline-offset:-4px}
.offing-track{position:relative;height:44px}
.offing-track:has(input:focus-visible){outline:2px solid #F1EEE5;outline-offset:2px;border-radius:4px}
.offing-track input{position:absolute;top:0;left:-8px;width:calc(100% + 16px);height:44px;margin:0;opacity:0;cursor:pointer}
.offing-band,.offing-thumb{position:absolute;pointer-events:none}
.offing-band{left:0;right:0;top:21px;height:2px;border-radius:1px;background:var(--band)}
.offing-band+.offing-band{top:18px;height:8px;border-radius:4px;filter:blur(3px);opacity:.7;clip-path:inset(-12px calc(100% - var(--at)) -12px -12px)}
.offing-thumb{left:var(--at);top:9px;width:1.5px;height:26px;translate:-50% 0;background:#F1EEE5}
@media(forced-colors:active){.offing-info:focus-visible,.offing-stage:focus-visible{outline-color:Highlight}.offing-band{background:CanvasText}.offing-thumb{background:Highlight}}
`;

// {books,rail,landscape}: the shelf, and the link index and the map when they could be read.
export function mountOffing(panel,{books,rail,landscape},{signal,lifecycle,now=()=>Date.now()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-offing';host.setAttribute('aria-label','沖合');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','offing'),head=el('header','offing-head'),line=el('p'),info=el('button','offing-info');
  const stage=el('div','offing-stage'),canvas=el('canvas'),legend=el('dl','offing-legend');
  const card=el('div','offing-card'),cardTitle=el('b'),cardWhen=el('span'),cardLink=el('a','','原文をひらく');
  const time=el('div','offing-time'),track=el('div','offing-track'),slider=el('input'),told=el('output'),player=el('button','offing-play');
  canvas.setAttribute('aria-hidden','true');line.setAttribute('aria-live','polite');
  info.type='button';info.innerHTML=INFO;info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');
  legend.hidden=true;legend.setAttribute('aria-label','凡例');
  card.hidden=true;card.setAttribute('role','group');card.setAttribute('aria-label','選んだ部屋');cardLink.target='_blank';cardLink.rel='noopener';card.append(cardTitle,cardWhen,cardLink);
  slider.type='range';slider.min='0';slider.step='1';slider.setAttribute('aria-label','日付');
  player.type='button';player.innerHTML=PLAY;player.setAttribute('aria-pressed','false');player.setAttribute('aria-label','最初の日から再生');
  track.append(el('span','offing-band'),el('span','offing-band'),el('span','offing-thumb'),slider);time.append(player,track,told);time.hidden=true;

  // The islands, and each one's place on the water.
  const islands=offingIslands(books,landscape),single=islands.length===1&&islands[0].kind==='all';
  const recs=islands.map(island=>({island,state:null,sunk:0,shown:1,tween:null,there:0,pic:null,hi:null,scratch:null,key:'',a:0,aFrom:0,aTo:0,d:1,spot:null,place:null,heave:0,roll:0,phi:island.bearing,stagger:0,staggerTo:0,v:0,pv:0,swing:0,mass:clamp(Math.sqrt(island.books.length/260),.35,1.5),own:rng(island.seed*977+13)()}));
  // The reefs: low rocks between neighbouring islands that hold pages in common.
  const byKey=new Map(recs.map(rec=>[rec.island.key,rec]));
  const links=single?[]:offingLinks(islands).map(link=>({link,a:byKey.get(link.a),b:byKey.get(link.b),rocks:0,scratch:null})).filter(x=>x.a&&x.b);
  const days=offingDays(books,now()),lastDay=days.length-1;
  let day=null;   // an index into days, or null for now
  const at=()=>day===null?now():dayEnd(days[day].day);
  const mapCount=islands.filter(x=>x.kind==='map').length;
  legend.replaceChildren(...(single?[
    ['遠さ','最後にページを書いてからの時間です。書くと近づき、書かないと霞んで水平線へ遠ざかります。'+FAR_HOURS/24+'日で水平線に着き、その先は同じ遠さです。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。部屋を押すと、題名と原文への出口が出ます。'],
    ['外階段','リンクでつながる二つのページのあいだに掛かります。'],
    ['時間','下の帯で、過去の日の終わりへ戻れます。日が進むと、その日に書いた部屋が書いた順に建ちます。帯の明るさは、その日に書いたページの数です。左の印を押すと、日を順に送ります。自分からは始まりません。'],
    ['景色','岩、海、波、飛沫、屋根、窓、色は景色で、データではありません。']
  ]:[
    ['島','地図の '+mapCount+' つの島です。島ごとに、その島で最後にページを書いてからの時間だけ沖にあります。書くと近づき、書かないと小さく霞んで沖へ遠ざかります。'+FAR_HOURS/24+'日でいちばん霞み、その先も日がたつほど遠くなります。ほぼ同じ時刻に書いた島は、前後にずらして置いています（ずれの大きさは景色です）。島どうしは重なりません。'],
    ['小島','地図の島に入っていないページを、書いた日ごとに載せた岩です。'],
    ['並び','ページを多く共有する島ほど、隣に近く置いています。小島の左右の位置は景色です。'],
    ['礁','隣りあう二つの島が同じページを持つとき、そのあいだに並ぶ低い岩です。同じページが多いほど岩が増えます（七つまで）。同じページで近づく島は、連なって動きます。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。外階段は、リンクでつながる二つのページのあいだに掛かります。'],
    ['舟','横に引くと見回せます。島を押すと舟が寄ります。寄っても霞は晴れません。霞は時間で、大きさはあなたのいる場所です。寄った島の部屋を押すと、題名と原文への出口が出ます。海を押すと離れます。'],
    ['時間','下の帯で、過去の日の終わりへ戻れます。島はその日の遠さへ動き、その日までに書いた部屋だけが建っています。日が進むと、その日に書いた部屋が書いた順に建ち、建ったばかりの部屋はしばらく明るく見えます。帯の明るさは、その日に書いたページの数です。左の印を押すと、日を順に送ります。もう一度押すと止まります。自分からは始まりません。'],
    ['景色','岩、海、波、飛沫、屋根、窓、色は景色で、データではありません。']
  ]).flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  stage.tabIndex=0;stage.setAttribute('role','group');
  stage.setAttribute('aria-label',single?'沖の街。Enter で部屋を選び、上下の矢印で部屋を移ります。':'沖の島々。左右の矢印で島へ寄り、Enter で部屋を選び、上下の矢印で部屋を移ります。Escape で離れます。');
  stage.append(canvas,card,time,legend);head.append(el('h2','','沖合'),line,info);wrap.append(head,stage);root.replaceChildren(style,wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'沖合',doc});

  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('offing',signal,()=>lifecycle?.active!==false);
  let narrow=false,wide=0,settled=false,built=false,playing=false,playTimer=0,reefs=null,to=null,look=0,lookFrom=0,lookTo=0,sailBegan=0,sailSpan=0,chosen=null,spots=[];
  let raf=0,previous=0,clock=0,wall=0,back=null,sea=null,seaCanvas=null,small=null,shoreRow=null,seaAt='',stir=0,heading=1,body=null,soft=null,dark=null,firm=null,shade=null,lean=0,cost=0,counted=0;
  const breaks=[],echoes=[],jobs=[],chance=rng(4211);let count=0;
  const present=()=>recs.filter(rec=>rec.state);
  const nearest=()=>present().reduce((m,rec)=>!m||rec.state.hours<m.state.hours?rec:m,null);
  function say(){
    line.textContent=offingText(present().map(rec=>({island:rec.island,state:rec.state})),to?.island??null,day===null?null:days[day].day);
    const near=nearest();
    stage.dataset.far=(near?near.state.far:1).toFixed(3);stage.dataset.shown=(near?near.shown:1).toFixed(3);
    stage.dataset.islands=String(present().length);stage.dataset.to=to?to.island.key:'';stage.dataset.day=day===null?'':String(days[day].day);
  }
  const size=()=>{const box=stage.getBoundingClientRect(),ratio=Math.min(2,view.devicePixelRatio||1);return {W:Math.round(box.width*ratio),H:Math.round(box.height*ratio),ratio,css:box.width}};
  // Pixels to a unit of a town standing alongside, before the reader has come any nearer.
  const unitFor=W=>W*(narrow?.0075:.0038)*(single?(narrow?1.5:1.7):1);
  const put=p=>{const c=doc.createElement('canvas');c.width=p.width;c.height=Math.max(1,p.height);
    if(p.height)c.getContext('2d').putImageData(new view.ImageData(p.data,p.width,p.height),0,0);return c};
  // A town painted for the pages written by `until`, at `per` pixels to a unit.
  function picture(rec,per,until,owners=true){
    const town=buildTown(rec.island.books,rail,landscape,rec.island.seed,{grid:rec.island.grid,until});
    const p=renderTown(town.quads,0,{per,owners,shadowSize:clamp(Math.round(per*rec.island.grid.x*1.7),256,2048)});
    if(!p.width)return null;
    return {canvas:put(p),edge:reflectTown(p).shore,per:p.per,count:town.rooms,owner:p.owner??null,ids:town.ids,width:p.width,height:p.height};
  }
  // A little finer than it is seen at rest, so that it stays clear when the reader comes to its neighbour.
  const wanted=rec=>1.35*unitFor(size().W)/(1+2.6*Math.max(.03,rec.state?rec.state.deep:1));
  // How much nearer the reader comes to an island: until it fills about half the stage.
  function reach(rec){
    const {W}=size(),src=rec.pic;if(!src)return 1;
    const dn=Math.max(.03,(rec.state?.deep??1)*.2),wide=src.width/src.per*unitFor(W)/(1+2.6*dn);
    return clamp(W*(narrow?.86:.5)/wide,1,single?1.6:3.4);
  }
  function close(rec){   // the island the reader has come to, painted finer, with who owns each pixel
    if(!rec.state)return;
    const {W}=size(),dn=Math.max(.03,rec.state.deep*.2),per=Math.min(16,unitFor(W)*reach(rec)/(1+2.6*dn));
    if(rec.hi&&rec.hi.count===rec.state.count&&Math.abs(rec.hi.want-per)<.01)return;
    const p=picture(rec,per,at(),true);if(p){p.want=per;if(rec.hi)follow(p,rec.hi);rec.hi=p;rec.key=''}
  }
  // A town's picture comes after the picture it replaces. Where the day has gone on and rooms
  // were added, they are built: each new room, in the order it was written, rises from its foot
  // and is pale for a moment, as new work is; then the rest of the picture (shadows, stairs)
  // settles in. Going back in time, or with nothing new, the pictures only change over.
  function follow(next,old){
    if(!old||reduce.matches||!built)return;
    old.from=null;next.from={old,fade:0,grow:null};
    if(!next.owner||next.count<=old.count||next.count-old.count>400)return;
    const first=old.count,n=next.count-first,w=next.width,h=next.height,owner=next.owner;
    const low=new Int32Array(n).fill(-1),high=new Int32Array(n).fill(h),cells=[];
    for(let i=0;i<owner.length;i++){const o=owner[i]-first;if(o<0||o>=n)continue;const y=Math.floor(i/w);if(y>low[o])low[o]=y;if(y<high[o])high[o]=y;cells.push(i)}
    if(!cells.length)return;
    const c=doc.createElement('canvas');c.width=w;c.height=h;
    const span=clamp(.35+.16*n,.5,2.6);
    next.from.grow={canvas:c,cells:Int32Array.from(cells),low,high,first,n,span,began:clock,stamp:0,done:false,
      source:next.canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,out:c.getContext('2d').createImageData(w,h)};
  }
  const RISE=.55,FRESH=1.5;   // seconds a room takes to stand up, and to lose the paleness of new work
  function build(pic){
    const grow=pic.from.grow,t=clock-grow.began,{cells,low,high,first,n,source}=grow,out=grow.out.data,owner=pic.owner,w=pic.width;
    for(let c=0;c<cells.length;c++){
      const i=cells[c],o=owner[i]-first,age=t-(n>1?o/(n-1):0)*grow.span,q=i*4;
      if(age<=0){out[q+3]=0;continue}
      const up=smooth(clamp(age/RISE,0,1)),tall=low[o]-high[o]+1,y=Math.floor(i/w);
      if(low[o]-y>up*tall){out[q+3]=0;continue}
      const pale=.62*(1-smooth(clamp(age/FRESH,0,1)));
      out[q]=source[q]+(241-source[q])*pale;out[q+1]=source[q+1]+(238-source[q+1])*pale;out[q+2]=source[q+2]+(229-source[q+2])*pale;out[q+3]=source[q+3];
    }
    grow.canvas.getContext('2d').putImageData(grow.out,0,0);grow.stamp++;
    if(t>=grow.span+FRESH)grow.done=true;
  }
  // Each island whose town is not the town of the time shown is painted again, one a frame;
  // they are changed together when all are ready, so that no half-made picture is shown.
  function plan(){
    jobs.length=0;
    for(const rec of recs){
      rec.next=null;
      if(!rec.state)continue;
      const per=wanted(rec);
      if(!rec.pic||rec.pic.count!==rec.state.count||per/rec.pic.per>1.4||rec.pic.per/per>3)jobs.push(rec);
    }
    jobs.sort((a,b)=>a.state.deep-b.state.deep);
  }
  function work(all=false){
    if(!jobs.pending&&!jobs.length)return;
    jobs.pending=true;
    do{const rec=jobs.shift();if(rec&&rec.state)rec.next=picture(rec,wanted(rec),at())}while(all&&jobs.length);
    if(jobs.length)return;
    jobs.pending=false;
    for(const rec of recs)if(rec.next){follow(rec.next,rec.pic);rec.pic=rec.next;rec.next=null;rec.key=''}
    if(to&&to.state){close(to)}
  }
  // Where every island is at the time shown, and the way there from where it is drawn now.
  function aim(opening=false){
    const moment=at();
    for(const rec of recs){
      rec.state=islandAt(rec.island,moment);
      // An island whose first page is written comes in from far out; one not yet there goes off
      // the same way. Neither fades: nothing on this sea is seen through.
      if(rec.state&&!rec.there&&built&&!reduce.matches){rec.shown=OFF;rec.there=1}
      if(!rec.state&&!rec.there){rec.tween=null;continue}
      const want=rec.state?rec.state.deep:OFF,way=Math.abs(want-rec.shown);
      if(reduce.matches||!built||way<(opening?.02:.004)){rec.shown=want;rec.tween=null;rec.v=0;rec.swing=0}
      // An island is not led along a curve drawn for it. It is a heavy body on water, drawn to
      // its place: the pull comes on slowly, the larger island answers more slowly, the water
      // holds it back the faster it goes, and it comes in on a bend, to one side or the other.
      // What it does on the way (the drawing back, the run past, the rocking) follows from that.
      else{
        const again=rec.tween,bend=(rec.own<.5?-1:1)*(.035+.07*Math.min(1,way))*(.6+.8*((rec.own*7)%1));
        rec.tween={from:rec.shown,to:want,way,began:0,lag:again?0:(playing?0:140+520*((rec.own*13)%1)),rise:again?.35:(opening?1.4:.8)+.5*Math.min(1,way),
          omega:(opening?1.25:1.7)/(1+.55*Math.min(1.4,way))/(.75+.35*rec.mass),zeta:.62+.1*((rec.own*29)%1),bend:again?again.bend:bend,kicked:!!again||playing};
      }
    }
    // Islands brought nearer by the same page go as things coupled go: the largest first, the
    // next a moment after, and each that follows runs a little farther past before it rests.
    if(!playing){
      const trains=new Map();
      for(const rec of recs)if(rec.tween&&rec.state&&rec.island.kind==='map'&&rec.tween.to<rec.tween.from){const k=rec.state.last;if(!trains.has(k))trains.set(k,[]);trains.get(k).push(rec)}
      for(const train of trains.values()){
        if(train.length<2)continue;
        const lead=train.reduce((m,r)=>r.island.books.length>m.island.books.length?r:m);
        train.sort((p,q)=>Math.abs(p.island.bearing-lead.island.bearing)-Math.abs(q.island.bearing-lead.island.bearing));
        train.forEach((rec,k)=>{rec.tween.lag=k*460});
      }
    }
    // Islands written on at about the same time would lie at one depth, in a row. They are set
    // before and behind each other; by how much is scenery.
    const byDepth=recs.filter(rec=>rec.state).sort((p,q)=>p.state.deep-q.state.deep),ties=[];
    for(const rec of recs)rec.staggerTo=0;
    for(const rec of byDepth){const tie=ties.at(-1);if(tie&&rec.state.deep-tie.at(-1).state.deep<.05)tie.push(rec);else ties.push([rec])}
    for(const tie of ties){
      if(tie.length<2)continue;
      tie.sort((p,q)=>p.island.bearing-q.island.bearing);
      tie.forEach((rec,k)=>{rec.staggerTo=((k%2?1:-1)*.13+(rng(rec.island.seed*53+7)()-.5)*.2)*(.6+rec.state.deep)});
    }
    if(!built||reduce.matches)for(const rec of recs)rec.stagger=rec.staggerTo;
    for(const x of links)x.rocks=x.a.state&&x.b.state?reefRocks(linkAt(x.link,moment)):0;
    if(to&&!to.state)leave();
    if(chosen&&(!to||!to.state||books.find(b=>b.id===chosen.id)?.created*1000>moment))pick(null);
    plan();say();
  }
  // Sky and sea for one size, drawn once.
  function backdrop(width,height){
    const c=doc.createElement('canvas');c.width=width;c.height=height;
    const g=c.getContext('2d'),hz=height*HORIZON,sky=g.createLinearGradient(0,0,0,hz),water=g.createLinearGradient(0,hz,0,height);
    sky.addColorStop(0,'#C3CBB9');sky.addColorStop(.7,'#E6EADD');sky.addColorStop(1,'#F1EEE5');
    water.addColorStop(0,'#D9E0D1');water.addColorStop(.35,'#B9C8AE');water.addColorStop(1,'#84977B');
    g.fillStyle=sky;g.fillRect(0,0,width,hz);g.fillStyle=water;g.fillRect(0,hz,width,height-hz);
    return c;
  }
  // One island at the size it is seen, paled toward the mist by its time, feet and all. Coming
  // nearer does not clear the haze: the haze is the time, the size is where the reader is.
  function tint(rec,src,w,h,haze,from,to){
    const mist=hazeOf(rec.shown),mark=chosen&&rec===to&&src===rec.hi?chosen.index:-1;
    const was=src.from,key=[src.width,src.count,w,h,mist.toFixed(3),was?was.fade.toFixed(2)+'/'+(was.grow?.stamp??''):'',mark,haze.toFixed(3),Math.round(from)].join(':');
    if(rec.key===key&&rec.scratch)return;
    const c=rec.scratch??(rec.scratch=doc.createElement('canvas'));
    if(c.width!==w||c.height!==h){c.width=w;c.height=h}
    const g=c.getContext('2d');g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,w,h);g.imageSmoothingQuality='high';
    if(was){const old=was.old,k=src.per/old.per,oh=old.height*k*(h/src.height);g.drawImage(old.canvas,0,h-oh,old.width*k*(w/src.width),oh);if(was.grow)g.drawImage(was.grow.canvas,0,0,w,h);g.globalAlpha=was.fade}
    g.drawImage(src.canvas,0,0,w,h);g.globalAlpha=1;
    if(mark>=0){   // the chosen room is lighter: light, not a line round it
      if(!rec.lit||rec.lit.index!==mark||rec.lit.of!==src){
        const lc=doc.createElement('canvas');lc.width=src.width;lc.height=src.height;const lg=lc.getContext('2d'),img=lg.createImageData(src.width,src.height);
        for(let i=0;i<src.owner.length;i++)if(src.owner[i]===mark){img.data[i*4]=241;img.data[i*4+1]=238;img.data[i*4+2]=229;img.data[i*4+3]=150}
        lg.putImageData(img,0,0);rec.lit={index:mark,of:src,canvas:lc};
      }
      g.drawImage(rec.lit.canvas,0,0,w,h);
    }
    g.globalCompositeOperation='source-atop';g.fillStyle='rgba('+MIST+','+mist+')';g.fillRect(0,0,w,h);
    // Over an island the haze of the horizon lies only as far as it is away, so a near one is not cut by it.
    if(haze>.004){const fall=g.createLinearGradient(0,from,0,to);fall.addColorStop(0,'rgba('+MIST+',0)');fall.addColorStop(.55,'rgba('+MIST+','+haze+')');fall.addColorStop(1,'rgba('+MIST+',0)');g.fillStyle=fall;g.fillRect(0,from,w,to-from)}
    rec.key=key;
  }
  function paint(){
    const {W,H}=size();if(!W)return;
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;back=null}
    if(!back)back=backdrop(W,H);
    const g=canvas.getContext('2d'),hz=H*HORIZON,unit=unitFor(W);
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.drawImage(back,0,0);
    const band=alpha=>{const fall=g.createLinearGradient(0,hz-H*.09,0,hz+H*.07);
      fall.addColorStop(0,'rgba('+MIST+',0)');fall.addColorStop(.55,'rgba('+MIST+','+alpha+')');fall.addColorStop(1,'rgba('+MIST+',0)');return fall};
    // The sea is worked out small and drawn large; the towns it mirrors are handed to it at the same size.
    const sw=Math.round((narrow?280:560)*(lean>1?.5:lean?.72:1)),sh=Math.round(sw*(H-hz)/W*(narrow?.62:1)),across=(W/sw)/((H-hz)/sh);
    if(!sea||sea.width!==sw||sea.height!==sh){
      sea=createSea(sw,sh,across);seaCanvas=doc.createElement('canvas');seaCanvas.width=sw;seaCanvas.height=sh;
      const full=Math.round(sh/(1-HORIZON));small=doc.createElement('canvas');small.width=sw;small.height=full;shoreRow=new Float32Array(sw);seaAt='';
    }
    // Where each island stands: nearer ones lower and larger, and farther apart as the reader comes in.
    let zoom=1,come=0;for(const rec of recs)if(rec.a>0&&rec.pic){zoom+=rec.a*(rec.reach-1);come+=rec.a}
    const spread=single?0:W*(narrow?1.1:.62);
    spots=[];
    for(const rec of recs){
      rec.spot=rec.place=null;
      if(!rec.pic||rec.there<=.004)continue;
      const d=rec.d=clamp((rec.shown+rec.stagger*(1-rec.a))*(1-.8*rec.a),.03,OFF+.3),src=rec.hi&&(rec.a>.02||single)&&rec.hi.count===rec.pic.count?rec.hi:rec.pic;
      const per=unit/(1+2.6*d)*(1+(zoom-1)*(.25+.75*rec.a)),scale=per/src.per,w=Math.max(1,Math.round(src.width*scale)),h=Math.max(1,Math.round(src.height*scale));
      // The sea is a plane seen from a little above: an island twice as far is half the size and half as far below the horizon, so depth is read on the water, not along a line.
      const foot=hz+(H-hz)*(single?.62:.78)*1.078/(1+2.6*d)*(1+.06*rec.a),x=Math.round(W/2+(rec.phi+rec.swing+.006*Math.sin(clock*(.09+.05*rec.own)+rec.own*40)-look)*spread*zoom-w/2);
      const down=0,hidden=false;
      rec.place={cx:x+w/2,foot,per,d,hidden};
      if(x>W||x+w<0)continue;
      // While the water is stirred the town rides it a little.
      // An island past the horizon stands lower behind it: up to two thirds of it is under the
      // line of the sea. Coming to it brings it back up over the horizon.
      const top=(hidden?hz+h*.06-h*(1-.68*down):foot-h)+(rec===body?Math.sin(clock*.85)*stir*stir*h*.012:0)+(rec.heave+.0045*Math.sin(clock*(.5+.25*rec.own)+rec.own*17)*(1-rec.a))*h;
      tint(rec,src,w,h,d>.04?.75*Math.pow(Math.min(1,d),1.6):0,hz-H*.09-top,hz+H*.07-top);
      spots.push(rec.spot={rec,src,x,top,w,h,scale,per,d,hidden});
    }
    spots.sort((p,q)=>q.d-p.d);
    const focus=(stir>.02&&body?.spot)||to?.spot||spots[spots.length-1]||null;
    const key=[clock.toFixed(3),look.toFixed(4),zoom.toFixed(3),spots.length,...spots.map(p=>p.x+','+p.top.toFixed(1)+','+p.w+','+p.rec.key)].join(':');
    if(seaAt!==key){
      let mirrored=null;
      if(focus){
        const sg=small.getContext('2d',{willReadFrequently:true}),ky=small.height/H,kx=sw/W;
        sg.clearRect(0,0,sw,small.height);sg.imageSmoothingQuality='high';shoreRow.fill(-1);
        for(const p of spots){
          if(p.hidden)continue;   // behind the horizon: the sea does not mirror it
          sg.globalAlpha=p.rec.there;sg.drawImage(p.rec.scratch,p.x*kx,p.top*ky,p.w*kx,p.h*ky);
          const edge=p.src.edge,first=Math.max(0,Math.floor(p.x*kx)),end=Math.min(sw,Math.ceil((p.x+p.w)*kx));
          for(let i=first;i<end;i++){const lx=((i+.5)/kx-p.x)/p.scale;if(lx>=0&&lx<edge.length){const row=(p.top+edge[Math.floor(lx)]*p.scale)*ky;if(row>shoreRow[i])shoreRow[i]=row}}
        }
        sg.globalAlpha=1;
        const moving=stir>.004&&body?.spot?body.spot:focus;
        mirrored={data:sg.getImageData(0,0,sw,small.height).data,width:sw,height:small.height,horizon:small.height-sh,
          size:clamp(focus.h*ky/(small.height*.5),.12,1),seen:1-hazeOf(focus.rec.shown),
          stir:moving===body?.spot?stir:0,heading,centre:(moving.x+moving.w/2)*kx,half:moving.w*kx/2,foot:(moving.top+moving.h*.93)*ky};
      }
      // The reader's own way over the water: the waves stay where they are and pass by.
      sea.draw(clock,mirrored,shoreRow,{x:look*260,z:-come*140});
      seaCanvas.getContext('2d').putImageData(new view.ImageData(sea.data,sw,sh),0,0);seaAt=key;
    }
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    g.drawImage(seaCanvas,0,hz,W,H-hz);
    // The haze lying on the horizon, behind the islands.
    g.fillStyle=band(.7);g.fillRect(0,hz-H*.09,W,H*.16);
    reef(g,W);
    for(const p of spots){
      g.globalAlpha=p.rec.there;
      if(p.hidden){const seen=Math.max(0,Math.min(p.h,hz-p.top));if(seen>0)g.drawImage(p.rec.scratch,0,0,p.w,seen,p.x,p.top,p.w,seen)}
      else if(Math.abs(p.rec.roll)>2e-4){const cx=p.x+p.w/2,cy=p.top+p.h*.94;g.save();g.translate(cx,cy);g.rotate(p.rec.roll);g.drawImage(p.rec.scratch,-p.w/2,-p.h*.94);g.restore()}
      else g.drawImage(p.rec.scratch,p.x,p.top);
      g.globalAlpha=1;
      if(!p.hidden){wash(g,p);spray(g,p)}
    }
    place();
    stage.dataset.stir=stir.toFixed(3);stage.dataset.breaks=String(breaks.length);stage.dataset.clock=clock.toFixed(2);stage.dataset.settled=String(settled);
    const near=nearest();if(near)stage.dataset.shown=near.shown.toFixed(3);
  }
  // The reef between two neighbouring islands that hold pages in common: low rocks awash, set
  // along the way from one to the other, each as far off and as pale as its place between them.
  function reef(g,W){
    if(!links.length)return;
    for(const x of links){
      const a=x.a.place,b=x.b.place;if(!x.rocks||!a||!b||a.hidden||b.hidden)continue;
      if(Math.max(a.cx,b.cx)<-W*.2||Math.min(a.cx,b.cx)>W*1.2)continue;
      if(!reefs)reefs=[0,1,2].map(k=>{const p=renderTown(buildTown([],null,null,91+k,{grid:{x:13+5*k,y:8}}).quads,0,{per:7,shadowSize:256});return p.width?{canvas:put(p),width:p.width,height:p.height,per:p.per}:null}).filter(Boolean);
      if(!reefs.length)return;
      const scratch=x.scratch??(x.scratch=doc.createElement('canvas')),sg=scratch.getContext('2d'),alpha=Math.min(x.a.there,x.b.there),random=rng(x.a.island.seed*131+x.b.island.seed);
      for(let i=0;i<x.rocks;i++){
        const f=.24+.52*((i+.2+.6*random())/x.rocks),pic=reefs[Math.floor(random()*reefs.length)],big=.55+.6*random(),drop=random();
        const per=a.per+(b.per-a.per)*f,shown=x.a.shown+(x.b.shown-x.a.shown)*f,w=Math.max(2,Math.round(pic.width/pic.per*per*big)),h=Math.max(1,Math.round(pic.height/pic.per*per*big*.5));
        const cx=a.cx+(b.cx-a.cx)*f,foot=a.foot+(b.foot-a.foot)*f+(drop-.5)*per*16+Math.sin(clock*.6+i*1.7)*per*.12;
        if(cx+w<0||cx-w>W)continue;
        if(scratch.width<w||scratch.height<h){scratch.width=Math.max(scratch.width,w);scratch.height=Math.max(scratch.height,h)}
        sg.globalCompositeOperation='source-over';sg.clearRect(0,0,w,h);sg.imageSmoothingQuality='high';sg.drawImage(pic.canvas,0,0,w,h);
        sg.globalCompositeOperation='source-atop';sg.fillStyle='rgba('+MIST+','+clamp(.78*Math.pow(Math.max(0,shown),1.25)+.1,0,1)+')';sg.fillRect(0,0,w,h);
        g.globalAlpha=alpha;g.drawImage(scratch,0,0,w,h,Math.round(cx-w/2),Math.round(foot-h*.82),w,h);
      }
    }
    g.globalAlpha=1;
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&!host.closest('[hidden]');
  // The islands on their way, the reader on the way to an island, and a town changing into the town of another day.
  function move(time,dt){
    let busy=false,fastest=0;
    for(const rec of recs){
      const before=rec.shown;
      let push=0;
      if(rec.tween){
        const t=rec.tween;if(!t.began)t.began=time+t.lag;
        const e=(time-t.began)/1000;
        if(e>=0){
          // It draws back a little as the pull comes on, as a boat does when the line tightens.
          if(!t.kicked){t.kicked=true;rec.v-=Math.sign(t.to-t.from)*.09*Math.min(1,t.way)*t.omega}
          push=(t.to-rec.shown)*t.omega*t.omega*smooth(clamp(e/t.rise,0,1))-2*t.zeta*t.omega*rec.v-1.6*rec.v*Math.abs(rec.v);
          rec.v+=push*dt;rec.shown=clamp(rec.shown+rec.v*dt,0,OFF+.2);
          const made=clamp(1-Math.abs(t.to-rec.shown)/Math.max(t.way,1e-3),0,1);
          rec.swing+=(t.bend*Math.sin(Math.PI*made)-rec.swing)*Math.min(1,dt*2.5);
          if(e>t.rise&&Math.abs(t.to-rec.shown)<.0012&&Math.abs(rec.v)<.0025&&Math.abs(rec.swing)<.002){rec.shown=t.to;rec.v=0;rec.swing=0;rec.tween=null}
        }
        if(rec.tween)busy=true;
      }
      // It leans into the way it is pushed and rides up as it is checked; both die away by themselves.
      const lift=clamp(-push*.03,-.02,.02),lean=clamp(rec.pv*.5+push*.012*(rec.own<.5?-1:1),-.022,.022);
      rec.heave+=(lift-rec.heave)*Math.min(1,dt*3);rec.roll+=(lean-rec.roll)*Math.min(1,dt*2.2);
      if(Math.abs(rec.heave)<2e-4&&!rec.tween)rec.heave=0;if(Math.abs(rec.roll)<2e-4&&!rec.tween)rec.roll=0;
      if(!rec.there){rec.pv=0;rec.heave=rec.roll=0}
      if(rec.heave||rec.roll)busy=true;
      if(rec.state)rec.there=1;else if(!rec.tween)rec.there=0;
      if(rec.stagger!==rec.staggerTo){rec.stagger+=(rec.staggerTo-rec.stagger)*Math.min(1,dt*1.6);if(Math.abs(rec.staggerTo-rec.stagger)<.002)rec.stagger=rec.staggerTo;else busy=true}
      for(const pic of [rec.pic,rec.hi]){
        const was=pic?.from;if(!was)continue;
        if(was.grow&&!was.grow.done)build(pic);
        else{was.fade=Math.min(1,was.fade+dt/(was.grow?.45:.6));if(was.fade>=1)pic.from=null}
        busy=true;
      }
      const speed=Math.abs(rec.shown-before)/Math.max(dt,1e-3)*(rec.spot?rec.spot.w:0);
      if(speed>fastest&&rec.shown!==before){fastest=speed;body=rec;heading=rec.shown<before?1:-1}
      rec.speed=Math.abs(rec.shown-before)/Math.max(dt,1e-3);
    }
    if(apart(dt))busy=true;
    if(sailSpan){
      if(!sailBegan)sailBegan=time;
      const k=clamp((time-sailBegan)/sailSpan,0,1),e=smooth(Math.pow(k,1.3));   // the boat gathers way slowly and glides in
      for(const rec of recs)rec.a=rec.aFrom+(rec.aTo-rec.aFrom)*e;
      look=lookFrom+(lookTo-lookFrom)*e;
      if(k>=1)sailSpan=0;else busy=true;
    }
    // How hard the moving island stirs the water: it rises with its speed and dies away slowly
    // after it stops, so the waves it made go on past it and settle.
    const want=clamp((body?.speed??0)*14,0,1);
    stir+=(want-stir)*Math.min(1,dt/(want>stir?.9:4.5));
    if(stir<.004&&!want)stir=0;
    if(jobs.length||jobs.pending){work();busy=true}
    settled=built&&!busy;
  }
  // No island stands in another. Two that lie at about the same depth and would overlap are
  // moved apart along the horizon, the smaller one more; one well behind another may be hidden
  // by it, as a far shore is. They are eased to their places, so that none jumps.
  function apart(dt){
    if(single)return false;
    const {W}=size(),unit=unitFor(W),spread=W*(narrow?1.1:.62),list=recs.filter(rec=>rec.pic&&rec.there);
    for(const rec of list){const d=clamp(rec.shown+rec.stagger,.03,OFF+.3);rec.at=rec.island.bearing;rec.deepNow=d;rec.half=rec.pic.width/rec.pic.per*unit/(1+2.6*d)/spread*.5}
    for(let round=0;round<8;round++)for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const p=list[i],q=list[j];
      if(Math.abs(p.deepNow-q.deepNow)>.2*(1+Math.min(p.deepNow,q.deepNow)))continue;
      const need=(p.half+q.half)*1.08,gap=q.at-p.at,short=need-Math.abs(gap);if(short<=0)continue;
      const side=gap>0||(gap===0&&q.island.seed>p.island.seed)?1:-1,mp=p.half*p.half,mq=q.half*q.half;
      p.at-=side*short*mq/(mp+mq);q.at+=side*short*mp/(mp+mq);
    }
    let moving=false;
    for(const rec of list){
      if(!built||reduce.matches||!dt){rec.phi=rec.at;rec.pv=0;continue}
      rec.pv+=((rec.at-rec.phi)*7/(.7+.5*rec.mass)-4.4*rec.pv)*dt;rec.phi+=rec.pv*dt;   // pushed aside as a floating thing is: it gives way, and the larger one gives way less and later
      if(Math.abs(rec.at-rec.phi)>.0015||Math.abs(rec.pv)>.004)moving=true;else{rec.phi=rec.at;rec.pv=0}
    }
    return moving;
  }
  // Spray: where a wave breaks on the rock, water stands up along the shore, its upper edge
  // tears into drops, and a fine mist is carried off; what falls back lies on the sea as foam
  // for a few seconds. It is thrown up only now and then when the island is still, and along
  // the side it moves toward while it moves. A few stretches at once, no more, and on one
  // island: the one that moves, or else the one the reader is at, or else the nearest.
  function surf(dt){
    for(let i=breaks.length-1;i>=0;i--){breaks[i].age+=dt;if(breaks[i].age>SPRAY_LIFE||!breaks[i].rec.spot||breaks[i].rec.spot.hidden)breaks.splice(i,1)}
    const on=(stir>.02&&body?.spot&&!body.spot.hidden?body:null)??(to?.spot&&!to.spot.hidden?to:null)??spots.filter(p=>!p.hidden).at(-1)?.rec??null;
    // What a large wave leaves comes back twice, smaller each time, and is quiet.
    for(let i=echoes.length-1;i>=0;i--)if(clock>=echoes[i].at){const e=echoes.splice(i,1)[0];if(e.rec.spot&&!e.rec.spot.hidden)breaks.push({rec:e.rec,along:e.along,age:0,...breakWave(chance,e.size)})}
    if(!on||breaks.length>=8)return;
    const rate=.2+6.8*stir*(heading>0?1:.3);
    if(chance()>rate*dt)return;
    const along=.06+.88*chance();
    if(breaks.some(b=>b.rec===on&&Math.abs(b.along-along)<.12&&b.age<1.6))return;
    // A few small breaks, then a large one: a house and a half for the small, four or five for the large.
    // Seen from close by, a break is the size it is against the houses, not against the stage: smaller, and the large one only while the island really moves.
    const large=++count%3===0&&stir>.2,size=(1+.5*chance())*(1+.5*stir)*(large?1+1.5*smooth(clamp(stir*1.5,0,1)):1)/(1+.9*(on.a??0));
    if(size>2.2){echoes.push({rec:on,along,at:clock+2.1,size:size*.42},{rec:on,along,at:clock+3.9,size:size*.18})}
    breaks.push({rec:on,along,age:0,...breakWave(chance,size)});
  }
  // The wash along the foot of the rock: a thin pale edge where the swell runs up and falls
  // back, uneven along the shore and never still. It is there whether or not a wave breaks.
  function wash(g,spot){
    if(spot.d>.7||spot.w<40)return;
    if(!soft){soft=puff(doc);dark=puff(doc,'38,61,48');firm=puff(doc,'240,242,232',1);shade=puff(doc,'128,156,142',1)}
    const edge=spot.src.edge,seen=(1-hazeOf(spot.rec.shown))*spot.rec.there,stepPx=Math.max(3,spot.w/160),metre=spot.per*2.17,seed=spot.rec.island.seed;
    for(let px=0;px<spot.w;px+=stepPx){
      const column=clamp(Math.floor(px/spot.scale),0,edge.length-1),row=edge[column];if(!(row>0))continue;
      const along=px/metre,run=Math.sin(clock*1.15-along*.21+seed)+.6*Math.sin(clock*.63+along*.47+seed*2.3)+.4*Math.sin(clock*1.9-along*1.3),up=clamp(.5+.32*run,0,1);
      if(up<.08)continue;
      const w=stepPx*1.7,h=Math.max(1.2,metre*(.1+.22*up));
      g.globalAlpha=.5*up*seen;g.drawImage(firm,spot.x+px-w,spot.top+row*spot.scale-h*(.5+.5*up),w*2,h*2);
    }
    g.globalAlpha=1;
  }
  function spray(g,spot){
    if(!breaks.length||!breaks.some(b=>b.rec===spot.rec))return;
    if(!soft){soft=puff(doc);dark=puff(doc,'38,61,48');firm=puff(doc,'240,242,232',1);shade=puff(doc,'128,156,142',1)}
    const metre=spot.per*2.17,seen=(1-hazeOf(spot.rec.shown))*spot.rec.there,edge=spot.src.edge,fine=clamp(metre/7,1,3.4),thin=Math.pow(fine,-.55),veiled=Math.pow(fine,-1.15);   // close by, the water is seen as drops, not as a cloud   // screen pixels to a metre: a room is about three and a half metres high
    for(const b of breaks){
      if(b.rec!==spot.rec)continue;
      const column=clamp(Math.floor(b.along*edge.length),0,edge.length-1),ox=spot.x+column*spot.scale,oy=spot.top+edge[column]*spot.scale;
      // The foam it leaves on the water: it spreads, drifts with the swell and thins.
      const foam=smooth(clamp((b.age-.9)/1.2,0,1))*(1-smooth(clamp((b.age-2.2)/(SPRAY_LIFE-2.2),0,1)));
      if(foam>0)for(let k=0;k<3;k++){
        const w=b.half*(.7+.3*k)*(1+.1*b.age)*metre,h=Math.max(1.5,w*.05);
        g.globalAlpha=.42*foam*seen;g.drawImage(firm,ox-w+(k-1)*b.half*.3*metre+Math.sin(clock*.7+k)*metre*.3,oy+(.25+k*.5)*metre-h*.5,w*2,h*2);
      }
      // The rock it fell on is wet and dark for a while, and the water runs back down it in pale threads.
      const wet=smooth(clamp((b.age-.7)/.8,0,1))*(1-smooth(clamp((b.age-2.5)/(SPRAY_LIFE-2.5),0,1)));
      if(wet>0){
        const w=b.half*1.1*metre,h=2.6*b.size*metre;
        g.globalAlpha=.34*wet*seen;g.drawImage(dark,ox-w,oy-h*1.25,w*2,h*1.6);
        const run=clamp((b.age-1)/2.2,0,1);
        if(run<1)for(let k=0;k<5;k++){
          const rx=ox+(k/4-.5)*b.half*1.5*metre+Math.sin(k*7.3+column)*metre,top=oy-h*(.95-.25*(k%2))*(1-run*.8),long=h*(.35+.25*(k%3));
          g.globalAlpha=.3*(1-run)*smooth(clamp((b.age-1)/.3,0,1))*seen;g.drawImage(soft,rx-metre*.28,top,metre*.56,Math.min(long,oy-top));
        }
      }
      let index=0;
      for(const part of b.parts){
        if(lean>1&&!part.mist&&(index++&1))continue;
        const t=b.age-part.wait;if(t<=0)continue;
        let x=part.x,y=0,alpha=part.a,r=part.r;
        if(part.mist){   // carried off: it hangs where the top was, drifts and thins
          const top=part.vy*part.vy/(2*GRAVITY);
          x+=part.vx*t;y=top*.85-.3*t;x+=.5*t*t*.12;
          alpha*=smooth(clamp(t/.6,0,1))*(1-smooth(clamp((t-1)/4,0,1)));r*=1+.3*t;
          if(alpha<=.004)continue;
          g.globalAlpha=alpha*seen/fine;g.drawImage(soft,ox+(x-r)*metre,oy-(y+r)*metre,r*metre*2,r*metre*2);continue;
        }
        const k=part.k,gone=1-Math.exp(-k*t),fallSpeed=GRAVITY/k;
        x+=part.vx*gone/k+(k>1?.5*(k-1)*t:0);y=(part.vy+fallSpeed)*gone/k-fallSpeed*t;
        if(y<0)continue;   // it ends where it lands, on the water or the rock
        const vy=(part.vy+fallSpeed)*(1-gone)-fallSpeed,vx=part.vx*(1-gone),sprite=part.kind===2?shade:firm;
        // Thick and white at the root, finer and paler the higher it is; and as it falls it
        // comes apart into finer water and thins.
        const fallen=Math.max(0,t-Math.log(1+k*part.vy/GRAVITY)/k),high=clamp(y/(11*Math.sqrt(b.size)),0,1);
        alpha*=smooth(clamp(t/.1,0,1))*(1-.45*high)/(1+(part.heavy?.9:1.8)*fallen);r*=(1-.3*high)/(1+.45*fallen)*thin;
        g.globalAlpha=alpha*seen;
        if(part.torn){   // a drop drawn out along the way it flies: longest as it falls
          const angle=Math.atan2(-vy,vx),long=r*(part.heavy?1.3+Math.hypot(vx,vy)*.07:1.1+Math.hypot(vx,vy)*.075);
          // the fine water between the drops, so that they read as one body torn at its edge
          const veil=r*3.2;g.globalAlpha=alpha*seen*(b.size>2.2?.085:.13)*veiled;g.drawImage(soft,ox+(x-veil)*metre,oy-(y+veil)*metre,veil*metre*2,veil*metre*2);g.globalAlpha=alpha*seen;
          g.save();g.translate(ox+x*metre,oy-y*metre);g.rotate(angle);const slim=1/Math.sqrt(fine),drawn=long*(1+.3*(fine-1));g.drawImage(sprite,-drawn*metre,-r*metre*.6*slim,drawn*metre*2,r*metre*1.2*slim);g.restore();
        }else{   // a heavy body, taller than wide while it rises
          const tall=r*(1+Math.abs(vy)*.07);
          g.drawImage(sprite,ox+(x-r)*metre,oy-(y+tall)*metre,r*metre*2,tall*metre*2);
        }
      }
    }
    g.globalAlpha=1;
  }
  function frame(time){
    if(!canMove()){raf=0;previous=0;rest();return}
    if(!previous)previous=time;
    else if(time-previous>=1000/30-1){
      const dt=Math.min(.1,(time-previous)/1000);clock+=dt;previous=time;move(time,dt);surf(dt);
      // A slow machine works the sea out smaller (and at the last step throws half the drops),
      // so that the page stays answerable; the picture is the same picture, softer.
      const began=view.performance.now();paint();
      cost+=(view.performance.now()-began-cost)*.25;
      if(++counted>=8&&cost>48&&lean<2){lean++;counted=0;cost=0;stage.dataset.lean=String(lean)}
    }
    raf=frames.request(frame);
  }
  // Reduced motion, or a view that is not shown: everything is where it stops and the water is still.
  function still(){
    for(const rec of recs){if(rec.tween){rec.shown=rec.tween.to;rec.tween=null}rec.v=0;rec.swing=0;rec.there=rec.state?1:0;rec.stagger=rec.staggerTo;rec.heave=rec.roll=0;if(rec.pic)rec.pic.from=null;if(rec.hi)rec.hi.from=null;rec.key='';rec.a=rec.aTo;rec.speed=0}
    if(sailSpan){look=lookTo;sailSpan=0}
    work(true);apart(0);stir=0;body=null;breaks.length=0;echoes.length=0;settled=built;
  }
  function rest(){if(built&&reduce.matches){still();clock=0;paint()}}
  function run(){
    frames.cancel(raf);raf=previous=0;
    rest();
    if(canMove())raf=frames.request(frame);else paint();
  }
  // With no frames running (reduced motion), a change is put in place at once.
  const settle=()=>{if(!raf){still();paint()}};
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    const {W}=size(),changed=next!==narrow||Math.abs(W-wide)>W*.2;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    if(changed){wide=size().W;if(built){plan();work(true);for(const rec of recs)rec.reach=reach(rec);if(to)close(to);if(single&&recs[0]?.state)close(recs[0])}}
    paint();
  }

  // ---- The reader's hand ---------------------------------------------------------------
  // Coming to an island, and leaving it. The way takes a few seconds: a large far thing is slow.
  function sail(rec){
    if(rec===to||!rec?.state||!rec.pic)return;
    pick(null);close(rec);
    to=rec;lookFrom=look;lookTo=rec.at??rec.phi;
    for(const r of recs){r.aFrom=r.a;r.aTo=r===rec?1:0;if(r===rec)r.reach=reach(r)}
    sailBegan=0;sailSpan=reduce.matches?0:2800;if(!sailSpan){for(const r of recs)r.a=r.aTo;look=lookTo}
    say();settle();
  }
  function leave(){
    if(!to)return;
    pick(null);to=null;lookFrom=lookTo=look;
    for(const r of recs){r.aFrom=r.a;r.aTo=0}
    sailBegan=0;sailSpan=reduce.matches?0:2200;if(!sailSpan)for(const r of recs)r.a=0;
    say();settle();
  }
  const arrived=rec=>rec&&rec===to&&rec.a>.97&&rec.hi?.owner;
  const stamp=seconds=>{const d=new Date(seconds*1000+9*3600000),two=n=>String(n).padStart(2,'0');return d.getUTCFullYear()+'年'+(d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日 '+two(d.getUTCHours())+':'+two(d.getUTCMinutes())};
  // A room is chosen: {id,index} of its page, and where it is in the island's picture.
  function pick(index){
    const rec=single?recs[0]:to;
    if(index===null||index===undefined||!rec?.hi?.owner){if(chosen){chosen=null;card.hidden=true;if(rec)rec.key='';stage.dataset.room=''}return}
    const hi=rec.hi,id=hi.ids[index],book=rec.island.books.find(b=>b.id===id);if(!book)return;
    let sx=0,sy=0,n=0;for(let i=0;i<hi.owner.length;i++)if(hi.owner[i]===index){sx+=i%hi.width;sy+=Math.floor(i/hi.width);n++}
    chosen={id,index,u:n?sx/n:hi.width/2,v:n?sy/n:hi.height/2,seen:n>0};
    cardTitle.textContent=book.title;cardWhen.textContent=stamp(book.created)+(n?'':'　ほかの部屋の陰です');cardLink.href=sourceURL(book.title);
    cardLink.setAttribute('aria-label','「'+book.title+'」の原文をひらく');
    card.hidden=false;rec.key='';stage.dataset.room=id;
  }
  // The card stays beside its room as the view moves.
  function place(){
    if(!chosen||card.hidden)return;
    const spot=(single?recs[0]:to)?.spot;if(!spot||spot.src!==spot.rec.hi)return;
    const {ratio}=size(),box=stage.getBoundingClientRect(),cw=card.offsetWidth,ch=card.offsetHeight;
    const rx=(spot.x+chosen.u*spot.scale)/ratio,ry=(spot.top+chosen.v*spot.scale)/ratio;
    let x=rx+18,y=ry-ch-10;
    if(narrow){x=12;y=12}   // on a narrow stage the card lies along the top, clear of its island; the lit room says which it is
    else if(x+cw>box.width-12)x=rx-cw-18;
    x=clamp(x,12,Math.max(12,box.width-cw-12));y=clamp(y,12,Math.max(12,box.height-ch-(time.hidden?12:66)));
    card.style.transform='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
  }
  // What lies under a point of the stage: an island, and on the island the reader is at, a room.
  function under(clientX,clientY){
    const box=stage.getBoundingClientRect(),{ratio}=size(),px=(clientX-box.left)*ratio,py=(clientY-box.top)*ratio;
    let loose=null,gap=Infinity;
    for(let i=spots.length-1;i>=0;i--){
      const p=spots[i];if(!p.rec.state)continue;
      const u=Math.floor((px-p.x)/p.scale),v=Math.floor((py-p.top)/p.scale),src=p.src;
      if(p.hidden&&py>canvas.height*HORIZON+22*ratio)continue;
      if(u>=0&&v>=0&&u<src.width&&v<src.height&&src.canvas.getContext('2d',{willReadFrequently:true}).getImageData(u,v,1,1).data[3])return {rec:p.rec,spot:p,u,v};
      // A small far island is still a target a finger can meet: 44 pixels at least.
      const reach=22*ratio,dx=Math.max(p.x-px,0,px-p.x-p.w),dy=Math.max(p.top-py,0,py-p.top-p.h),off=Math.hypot(dx,dy);
      if(off<=reach&&off<gap){gap=off;loose={rec:p.rec,spot:p,u:clamp(u,0,src.width-1),v:clamp(v,0,src.height-1)}}
    }
    return loose;
  }
  function roomAt(hit){
    const src=hit.spot.src;if(!src.owner)return -1;
    const here=src.owner[hit.v*src.width+hit.u];if(here>=0)return here;
    const span=Math.max(2,Math.round(22*size().ratio/hit.spot.scale));let best=-1,gap=Infinity;
    for(let dv=-span;dv<=span;dv+=1)for(let du=-span;du<=span;du+=1){
      const u=hit.u+du,v=hit.v+dv;if(u<0||v<0||u>=src.width||v>=src.height)continue;
      const o=src.owner[v*src.width+u],far=du*du+dv*dv;if(o>=0&&far<gap){gap=far;best=o}
    }
    return gap<=span*span?best:-1;
  }
  function press(clientX,clientY){
    const hit=under(clientX,clientY);
    if(!hit){if(chosen)pick(null);else leave();settle();return}
    if(single||arrived(hit.rec)){
      if(single&&!recs[0].hi)close(recs[0]);
      const room=hit.spot.src.owner?roomAt(hit):-1;
      if(room>=0)pick(chosen?.index===room?null:room);else pick(null);
      settle();return;
    }
    if(hit.rec===to)return;
    sail(hit.rec);
  }
  let held=null;
  stage.addEventListener('pointerdown',event=>{
    if(event.button||event.target!==canvas)return;
    held={id:event.pointerId,x:event.clientX,y:event.clientY,look,moved:false};
  },{signal});
  stage.addEventListener('pointermove',event=>{
    if(!held||event.pointerId!==held.id)return;
    const dx=event.clientX-held.x,dy=event.clientY-held.y;
    if(!held.moved){
      if(Math.hypot(dx,dy)<6)return;
      if(Math.abs(dy)>Math.abs(dx)||single){held=null;return}   // an up-and-down drag is the page's own scroll
      held.moved=true;stage.classList.add('held');try{stage.setPointerCapture(event.pointerId)}catch{}
    }
    const {css}=size();let zoom=1;for(const rec of recs)zoom+=rec.a*((rec.reach??1)-1);
    look=clamp(held.look-dx/(css*(narrow?.8:.4)*1.3*zoom),-1.35,1.35);lookTo=lookFrom=look;
    if(!raf)paint();
  },{signal});
  const release=event=>{
    if(!held||event.pointerId!==held.id)return;
    const tap=!held.moved&&event.type==='pointerup';held=null;stage.classList.remove('held');
    if(tap)press(event.clientX,event.clientY);
  };
  stage.addEventListener('pointerup',release,{signal});stage.addEventListener('pointercancel',release,{signal});
  // The keyboard goes the same ways: left and right to the next island, Enter to a room, up and
  // down through the rooms from the newest, Escape back out.
  stage.addEventListener('keydown',event=>{
    if(event.target!==stage)return;
    const rec=single?recs[0]:to;
    if((event.key==='ArrowLeft'||event.key==='ArrowRight')&&!single){
      const order=present().filter(r=>r.pic).sort((a,b)=>a.island.bearing-b.island.bearing);if(!order.length)return;
      const step=event.key==='ArrowLeft'?-1:1;let i=order.indexOf(to);
      if(i<0){let best=0;order.forEach((r,k)=>{if(Math.abs(r.island.bearing-look)<Math.abs(order[best].island.bearing-look))best=k});i=best-step}
      sail(order[clamp(i+step,0,order.length-1)]);event.preventDefault();
    }else if(event.key==='Enter'||event.key===' '){
      if(!rec?.state)return;
      if(single&&!rec.hi)close(rec);
      if(!rec.hi?.owner||(!single&&rec.a<.97))return;
      if(!chosen)pick(roomsOf(rec).at(-1));
      settle();event.preventDefault();
    }else if((event.key==='ArrowUp'||event.key==='ArrowDown')&&chosen&&rec){
      const rooms=roomsOf(rec),i=rooms.indexOf(chosen.index),next=rooms[clamp(i+(event.key==='ArrowUp'?1:-1),0,rooms.length-1)];
      if(next!==undefined&&next!==chosen.index)pick(next);
      settle();event.preventDefault();
    }else if(event.key==='Escape'){
      if(chosen){pick(null);settle();event.stopPropagation()}
      else if(to){leave();event.stopPropagation()}
    }
  },{signal});
  // The rooms of an island at the time shown, oldest first (the town's pages are in the order they were written).
  const roomsOf=rec=>{const out=[];for(let i=0;i<rec.state.count&&i<rec.hi.ids.length;i++)out.push(i);return out};

  // ---- Time ----------------------------------------------------------------------------
  function showDay(){
    const value=day===null?lastDay:day,label=day===null?'いま':dayText(days[day].day);
    slider.value=String(value);slider.setAttribute('aria-valuetext',day===null?'いま':label+'の終わり');
    told.textContent=label;track.style.setProperty('--at',(lastDay?value/lastDay*100:100)+'%');
  }
  if(lastDay>=1){
    const most=Math.max(1,...days.map(d=>d.count));
    track.style.setProperty('--band','linear-gradient(to right,'+days.map((d,i)=>'rgba(241,238,229,'+(.14+.78*Math.sqrt(d.count/most)).toFixed(3)+') '+(i/lastDay*100).toFixed(2)+'%').join(',')+')');
    slider.max=String(lastDay);time.hidden=false;showDay();
    slider.addEventListener('input',()=>{
      const value=Math.round(Number(slider.value)),next=value>=lastDay?null:clamp(value,0,lastDay);
      play(false);
      if(next===day)return;
      day=next;showDay();aim();settle();
    },{signal});
    // Playing the days through, one after another up to now. The reader starts it and stops it;
    // it never starts of itself. A day waits until the towns of the day before are painted.
    const step=()=>{
      playTimer=0;if(!playing||signal?.aborted)return;
      if(jobs.length||jobs.pending||recs.some(rec=>rec.pic?.from?.grow&&!rec.pic.from.grow.done&&clock-rec.pic.from.grow.began<.5)){playTimer=view.setTimeout(step,120);return}
      if(day===null){play(false);return}
      day=day+1>=lastDay?null:day+1;showDay();aim();settle();
      if(day===null){play(false);return}
      playTimer=view.setTimeout(step,reduce.matches?1800:1150);
    };
    function play(on){
      if(on===playing)return;
      playing=on;view.clearTimeout(playTimer);playTimer=0;
      player.setAttribute('aria-pressed',String(on));player.setAttribute('aria-label',on?'再生を止める':day===null?'最初の日から再生':'この日から再生');stage.dataset.playing=String(on);
      if(!on)return;
      if(day===null){day=0;showDay();aim();settle()}
      playTimer=view.setTimeout(step,reduce.matches?1800:1150);
    }
    player.addEventListener('click',()=>play(!playing),{signal});
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)play(false)},{signal});
  }

  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open))};
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  wrap.addEventListener('keydown',event=>{if(event.key==='Escape'&&!legend.hidden){showLegend(false);info.focus()}},{signal});
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',run,{signal});
  doc.addEventListener('visibilitychange',run,{signal});
  // The distances are read again each minute: an island goes off as slowly as the time passes.
  const tick=view.setInterval(()=>{if(day!==null||!built)return;
    for(const rec of recs){rec.state=islandAt(rec.island,now());if(rec.state&&!rec.tween)rec.shown=rec.state.deep}
    say();if(!raf)paint()},60000);
  for(const rec of recs)rec.state=islandAt(rec.island,now());
  say();
  // Painting the towns takes a moment, so the sea is shown first.
  const later=view.setTimeout(()=>{
    if(signal?.aborted)return;
    // From where each was when last seen; the first time, from the horizon. A distance that has
    // not changed enough to see is not acted out.
    let seen={};try{seen=JSON.parse(view.localStorage.getItem(KEY)??'{}')??{}}catch{}
    for(const rec of recs){const was=Number(seen?.[rec.island.key]);rec.shown=was>=0&&was<=OFF?was:Math.min(OFF,(rec.state?.deep??1)+.6+rng(rec.island.seed*17+3)()*.9);rec.there=rec.state?1:0}
    plan();work(true);
    for(const rec of recs)rec.reach=reach(rec);
    if(single&&recs[0]?.state)close(recs[0]);
    apart(0);built=true;aim(true);
    if(narrow&&!single){const near=present().filter(r=>r.island.kind==='map').reduce((m,r)=>!m||r.state.hours<m.state.hours?r:m,null);if(near)look=lookFrom=lookTo=near.phi}
    try{view.localStorage.setItem(KEY,JSON.stringify(Object.fromEntries(present().map(rec=>[rec.island.key,Number(rec.state.deep.toFixed(4))]))))}catch{}
    run();
  },30);
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf);view.clearInterval(tick);view.clearTimeout(later);view.clearTimeout(playTimer)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>run());
}
