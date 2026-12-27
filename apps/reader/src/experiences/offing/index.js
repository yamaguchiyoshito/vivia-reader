// 雲居 (prototype, once 沖合): built-up towns on rocks afloat in the air (DESIGN.md, 沖合). The islands
// are those of the map; each lies off at the distance that the time since its own last page
// gives. The reader looks round by dragging, comes to an island by pressing it, and from a
// room goes out to the page. The band of time looks back to the end of an earlier day.
// The model builds the towns, render.js paints them, and this module sets them in the air.
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {buildTown,offingIslands,islandAt,offingDays,offingText,offingLinks,linkAt,reefRocks,dayEnd,dayText,FAR_HOURS,OFF} from './model.js?v=offing11';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {renderTown} from './render.js?v=offing11';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M9 6.5v11l9-5.5z"/><path class="halt" d="M9 7v10M15 7v10"/></svg>';
const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const MIST='220,228,212',HORIZON=.4,KEY='vivia-offing-far2';
// How pale an island is at its depth: the haze is the time. Past ten days it pales only a little more.
const hazeOf=deep=>.78*Math.pow(Math.max(0,Math.min(1,deep)),1.25)+.1*Math.max(0,Math.min(1,deep-1));
const smooth=t=>t*t*(3-2*t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

function rng(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
// One soft body with no edge; a cloud is built of many of these laid over each other.
function puff(doc,tone='238,240,228',firm=0){
  const c=doc.createElement('canvas');c.width=c.height=64;
  const g=c.getContext('2d'),fall=g.createRadialGradient(32,32,0,32,32,32);
  fall.addColorStop(0,'rgba('+tone+',1)');if(firm)fall.addColorStop(.5,'rgba('+tone+',.8)');else fall.addColorStop(.45,'rgba('+tone+',.5)');fall.addColorStop(1,'rgba('+tone+',0)');
  g.fillStyle=fall;g.fillRect(0,0,64,64);return c;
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
  const host=doc.createElement('section');host.id='vivia-offing';host.setAttribute('aria-label','雲居');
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
    ['遠さ','最後にページを書いてからの時間です。書くと近づき、書かないと小さく霞んで遠ざかります。'+FAR_HOURS/24+'日でいちばん霞み、その先も日がたつほど遠くなります。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。部屋を押すと、題名と原文への出口が出ます。'],
    ['外階段','リンクでつながる二つのページのあいだに掛かります。'],
    ['時間','下の帯で、過去の日の終わりへ戻れます。日が進むと、その日に書いた部屋が書いた順に建ちます。帯の明るさは、その日に書いたページの数です。左の印を押すと、日を順に送ります。自分からは始まりません。'],
    ['景色','浮いた岩、雲の海、雲に落ちる影、屋根、窓、色は景色で、データではありません。']
  ]:[
    ['島','地図の '+mapCount+' つの島が、空に浮いています。島ごとに、その島で最後にページを書いてからの時間だけ遠くにあります。書くと近づき、書かないと小さく霞んで遠ざかります。'+FAR_HOURS/24+'日でいちばん霞み、その先も日がたつほど遠くなります。ほぼ同じ時刻に書いた島は、前後にずらして置いています（ずれの大きさは景色です）。'],
    ['小島','地図の島に入っていないページを、書いた日ごとに載せた岩です。'],
    ['並び','ページを多く共有する島ほど、隣に近く置いています。小島の左右の位置と、島の浮く高さと、ゆっくりした上下は景色です。'],
    ['浮き石','隣りあう二つの島が同じページを持つとき、そのあいだに浮く小さな岩です。同じページが多いほど増えます（七つまで）。同じページで近づく島は、連なって動きます。'],
    ['部屋','ページです。書いた順に、リンクするページのそばへ建て増しています。外階段は、リンクでつながる二つのページのあいだに掛かります。'],
    ['寄る','横に引くと見回せます。島を押すと、その島へ寄ります。寄っても霞は晴れません。霞は時間で、大きさはあなたのいる場所です。寄った島の部屋を押すと、題名と原文への出口が出ます。空を押すと離れます。'],
    ['時間','下の帯で、過去の日の終わりへ戻れます。島はその日の遠さへ動き、その日までに書いた部屋だけが建っています。日が進むと、その日に書いた部屋が書いた順に建ち、建ったばかりの部屋はしばらく明るく見えます。帯の明るさは、その日に書いたページの数です。左の印を押すと、日を順に送ります。もう一度押すと止まります。自分からは始まりません。'],
    ['景色','浮いた岩、雲の海、雲に落ちる影、屋根、窓、色は景色で、データではありません。']
  ]).flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  stage.tabIndex=0;stage.setAttribute('role','group');
  stage.setAttribute('aria-label',single?'空に浮く街。Enter で部屋を選び、上下の矢印で部屋を移ります。':'空に浮く島々。左右の矢印で島へ寄り、Enter で部屋を選び、上下の矢印で部屋を移ります。Escape で離れます。');
  stage.append(canvas,card,time,legend);head.append(el('h2','','雲居'),line,info);wrap.append(head,stage);root.replaceChildren(style,wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'雲居',doc});

  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('offing',signal,()=>lifecycle?.active!==false);
  let narrow=false,wide=0,settled=false,built=false,playing=false,playTimer=0,reefs=null,to=null,look=0,lookFrom=0,lookTo=0,sailBegan=0,sailSpan=0,chosen=null,spots=[];
  let raf=0,previous=0,clock=0,back=null,soft=null,sea=null;
  const jobs=[];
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
    return {canvas:put(p),per:p.per,count:town.rooms,owner:p.owner??null,ids:town.ids,width:p.width,height:p.height};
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
      // the same way. Neither fades: nothing here is seen through.
      if(rec.state&&!rec.there&&built&&!reduce.matches){rec.shown=OFF;rec.there=1}
      if(!rec.state&&!rec.there){rec.tween=null;continue}
      const want=rec.state?rec.state.deep:OFF,way=Math.abs(want-rec.shown);
      if(reduce.matches||!built||way<(opening?.02:.004)){rec.shown=want;rec.tween=null;rec.v=0;rec.swing=0}
      // An island is not led along a curve drawn for it. It is a heavy body afloat, drawn to
      // its place: the pull comes on slowly, the larger island answers more slowly, the air
      // holds it back the faster it goes, and it comes in on a bend, to one side or the other.
      // What it does on the way (the drawing back, the run past, the rocking) follows from that.
      else{
        const again=rec.tween,bend=(rec.own<.5?-1:1)*(.012+.028*Math.min(1,way))*(.6+.8*((rec.own*7)%1));
        rec.tween={from:rec.shown,to:want,way,began:0,lag:again?0:(playing?0:140+520*((rec.own*13)%1)),rise:again?.35:(opening?1.4:.8)+.5*Math.min(1,way),
          omega:(opening?1.25:1.7)/(1+.55*Math.min(1.4,way))/(.75+.35*rec.mass),zeta:.92+.06*((rec.own*29)%1),bend:again?again.bend:bend,kicked:!!again||playing};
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
  // The sky for one size, drawn once: deeper overhead, palest where the far air is, a little
  // deeper again below, where the islands hang over nothing.
  function backdrop(width,height){
    const c=doc.createElement('canvas');c.width=width;c.height=height;
    const g=c.getContext('2d'),sky=g.createLinearGradient(0,0,0,height);
    sky.addColorStop(0,'#AEBBA6');sky.addColorStop(HORIZON*.62,'#DDE3D3');sky.addColorStop(HORIZON,'#F1EEE5');sky.addColorStop(HORIZON+(1-HORIZON)*.5,'#E3E8DA');sky.addColorStop(1,'#C9D3C0');
    g.fillStyle=sky;g.fillRect(0,0,width,height);
    return c;
  }
  // The islands hang over a sea of cloud: a floor of billows that runs to the horizon, large and
  // clear near the reader, small and pale far off, lit from above and shaded below. Each row is
  // drawn once for a size and only slid along; the sea passes very slowly and nothing in it
  // churns. No edge is drawn: a billow is a soft body with a light top. Cloud is scenery.
  const ROWS=11;
  function billow(){
    const c=doc.createElement('canvas');c.width=c.height=96;
    const g=c.getContext('2d'),body=g.createRadialGradient(48,48,0,48,48,48);
    body.addColorStop(0,'rgba(255,255,255,1)');body.addColorStop(.62,'rgba(255,255,255,.96)');body.addColorStop(.86,'rgba(255,255,255,.45)');body.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=body;g.fillRect(0,0,96,96);
    g.globalCompositeOperation='source-in';
    const lit=g.createLinearGradient(0,6,0,90);lit.addColorStop(0,'#FBF9F3');lit.addColorStop(.3,'#F2F2EA');lit.addColorStop(.6,'#D0DACB');lit.addColorStop(1,'#BCC9B9');
    g.fillStyle=lit;g.fillRect(0,0,96,96);
    // The lower half thins away into the body of the row, so that no billow shows a dark belly.
    g.globalCompositeOperation='destination-in';const keep=g.createLinearGradient(0,52,0,94);keep.addColorStop(0,'rgba(0,0,0,1)');keep.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=keep;g.fillRect(0,0,96,96);return c;
  }
  function seaOfCloud(W,H){
    const hz=H*HORIZON,one=billow(),rows=[];
    // Far off, a few heads of cloud stand above the floor, pale as the far air: the sky over the
    // islands is not left bare, and the floor is seen to have a far edge.
    {const size=H*.085,wide=Math.ceil(W*1.6),high=Math.ceil(size*3.4),c=doc.createElement('canvas');c.width=wide;c.height=high;
      const g=c.getContext('2d'),random=rng(7717);
      for(let x=0;x<wide;){
        const r=size*(.5+.7*random()),tall=.5+1.5*random()*random(),base=high-size*.5;
        for(const dx of [0,wide,-wide]){
          g.drawImage(one,x+dx-r*1.3,base-r*.7,r*2.6,r*1.4);
          for(let k=1;k<=Math.round(tall*2);k++)g.drawImage(one,x+dx-r*(1-.16*k)+(random()-.5)*r*.5,base-r*(.7+.42*k),r*(2-.32*k),r*(1.25-.12*k));
        }
        x+=r*(1.6+4.5*random());
      }
      g.globalCompositeOperation='source-atop';g.fillStyle='rgba(236,236,226,.74)';g.fillRect(0,0,wide,high);
      rows.push({canvas:c,t:0,size,wide,y:hz-high+size*.62,start:random()*wide,far:true});}
    for(let k=0;k<ROWS;k++){
      const t=k/(ROWS-1),size=H*(.03+.24*Math.pow(t,1.7)),wide=Math.ceil(W*1.6),lift=size*.95,high=Math.ceil(size*3.1);
      const c=doc.createElement('canvas');c.width=wide;c.height=high;
      const g=c.getContext('2d'),random=rng(4409+k*61);
      const below=g.createLinearGradient(0,lift+size*.8,0,high);below.addColorStop(0,'rgba(200,211,195,0)');below.addColorStop(.3,'rgba(200,211,195,1)');below.addColorStop(1,'rgba(190,202,186,1)');
      g.fillStyle=below;g.fillRect(0,lift+size*.8,wide,high);
      // Heaps of a few sizes: a wide low body, and on some of them a higher head.
      for(let x=-size;x<wide;){
        const r=size*(.5+.65*random()),heap=random()<.42,y=lift+size*(1.02+.16*random());
        for(const dx of [0,wide,-wide]){
          g.drawImage(one,x+dx-r,y-r*.8,r*2,r*1.6);
          if(heap){g.drawImage(one,x+dx-r*.1,y-r*1.25,r*1.3,r*1.15);g.drawImage(one,x+dx+r*.45,y-r*1.6,r*.85,r*.8)}
        }
        x+=r*(.55+.5*random());
      }
      // Far rows are paler, by the same air that pales a far island.
      g.globalCompositeOperation='source-atop';g.fillStyle='rgba(238,238,228,'+(.8*Math.pow(1-t,1.2)).toFixed(3)+')';g.fillRect(0,0,wide,high);
      rows.push({canvas:c,t,size,wide,y:hz+(H-hz)*(.012+1.02*Math.pow(t,1.75))-size-lift,start:random()*wide});
    }
    return rows;
  }
  function cloud(g,W,H){
    if(!sea||sea.W!==W||sea.H!==H){sea=seaOfCloud(W,H);sea.W=W;sea.H=H}
    for(const row of sea){
      const x=-((((row.start+clock*(row.far?.25:.6+2.6*row.t)*W/1440+look*W*(row.far?.04:.08+.5*row.t))%row.wide)+row.wide)%row.wide);
      g.drawImage(row.canvas,x,row.y);if(x+row.wide<W)g.drawImage(row.canvas,x+row.wide,row.y);
    }
  }
  // What an island leaves on the cloud under it. Not a disc: the island's own outline, laid
  // flat, thrown a little to the side the light goes, and so soft from the height it falls that
  // only its weight is left, denser under the middle of the rock. The higher and the farther
  // the island, the wider and fainter. It is how the height is read, not a mark.
  function shadowOf(rec){
    const src=rec.scratch;if(!src||!src.width)return null;
    if(rec.cast&&rec.cast.key===rec.key)return rec.cast.canvas;
    const c=rec.cast?.canvas??doc.createElement('canvas'),w=20,h=Math.max(6,Math.round(20*src.height/src.width));
    c.width=w+8;c.height=h+8;const g=c.getContext('2d');
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(src,4,4,w,h);
    g.globalCompositeOperation='source-in';g.fillStyle='rgb(118,136,122)';g.fillRect(0,0,c.width,c.height);
    rec.cast={key:rec.key,canvas:c};return c;
  }
  function shade(g,W,H){
    if(single)return;
    const hz=H*HORIZON;
    for(const p of spots){
      const rec=p.rec,at=rec.place,cast=at&&shadowOf(rec);if(!cast)continue;
      const y=hz+(H-hz)*1.18/(1+2.6*at.d)+p.h*.1,high=clamp((y-at.foot)/Math.max(1,p.h),0,3);
      const w=p.w*(1.5+.35*high),h=Math.max(6,p.w*(.2+.05*high)/(1+.6*at.d));
      if(y-h>H)continue;
      g.globalAlpha=rec.there*.3/(1+.45*high)*(1-hazeOf(rec.shown));g.drawImage(cast,at.cx-w/2+p.w*.07,y-h/2,w,h);
    }
    g.globalAlpha=1;
  }
  // One island at the size it is seen, paled toward the mist by its time, feet and all. Coming
  // nearer does not clear the haze: the haze is the time, the size is where the reader is.
  function tint(rec,src,w,h){
    const mist=hazeOf(rec.shown),mark=chosen&&rec===to&&src===rec.hi?chosen.index:-1;
    const was=src.from,key=[src.width,src.count,w,h,mist.toFixed(3),was?was.fade.toFixed(2)+'/'+(was.grow?.stamp??''):'',mark].join(':');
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
    rec.key=key;
  }
  function paint(){
    const {W,H}=size();if(!W)return;
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;back=null}
    if(!back)back=backdrop(W,H);
    const g=canvas.getContext('2d'),hz=H*HORIZON,unit=unitFor(W);
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.drawImage(back,0,0);
    // Where each island stands: nearer ones lower and larger, and farther apart as the reader comes in.
    let zoom=1,come=0;for(const rec of recs)if(rec.a>0&&rec.pic){zoom+=rec.a*(rec.reach-1);come+=rec.a}
    const spread=single?0:W*(narrow?1.1:.62);
    spots=[];
    for(const rec of recs){
      rec.spot=rec.place=null;
      if(!rec.pic||rec.there<=.004)continue;
      const d=rec.d=clamp((rec.shown+rec.stagger*(1-rec.a))*(1-.8*rec.a),.03,OFF+.3),src=rec.hi&&(rec.a>.02||single)&&rec.hi.count===rec.pic.count?rec.hi:rec.pic;
      const per=unit/(1+2.6*d)*(1+(zoom-1)*(.25+.75*rec.a)),scale=per/src.per,w=Math.max(1,Math.round(src.width*scale)),h=Math.max(1,Math.round(src.height*scale));
      // The islands hang over a plane seen from a little above: one twice as far is half the size and half as far below the horizon, so depth is read in the air, not along a line.
      // How high an island hangs is scenery: each has its own height, less the farther it is, and it comes level with the reader as the reader comes to it.
      const ground=hz+(H-hz)*(single?.62:.78)*1.078/(1+2.6*d)*(1+.06*rec.a)+(single?0:H*.08-(rec.own-.3)*H*.42/(1+1.5*d)*(1-rec.a)),x=Math.round(W/2+(rec.phi+rec.swing-look)*spread*zoom-w/2);
      // Afloat: each island rises and sinks on its own slow time (two periods that never meet,
      // 24 to 57 s), a light one more than a heavy one, and it is carried a little higher while
      // it travels. Scenery; nothing is said by it.
      const air=H*.013/(1+1.5*d)*(1-.55*rec.a)/(.7+.5*rec.mass);
      const afloat=single?0:air*(.65*Math.sin(clock*(.17+.09*rec.own)+rec.own*17)+.35*Math.sin(clock*(.11+.05*((rec.own*11)%1))+rec.own*53))-air*1.2*(rec.rise||0);
      const foot=ground+afloat;
      rec.place={cx:x+w/2,foot,per,d};
      if(x>W||x+w<0)continue;
      const top=foot-h+rec.heave*h;
      tint(rec,src,w,h);
      spots.push(rec.spot={rec,src,x,top,w,h,scale,per,d});
    }
    spots.sort((p,q)=>q.d-p.d);
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
    cloud(g,W,H);shade(g,W,H);
    reef(g,W);
    for(const p of spots){
      g.globalAlpha=p.rec.there;
      if(Math.abs(p.rec.roll)>2e-4){const cx=p.x+p.w/2,cy=p.top+p.h*.94;g.save();g.translate(cx,cy);g.rotate(p.rec.roll);g.drawImage(p.rec.scratch,-p.w/2,-p.h*.94);g.restore()}
      else g.drawImage(p.rec.scratch,p.x,p.top);
      g.globalAlpha=1;
    }
    place();
    stage.dataset.clock=clock.toFixed(2);stage.dataset.settled=String(settled);
    const near=nearest();if(near)stage.dataset.shown=near.shown.toFixed(3);
  }
  // The stones between two neighbouring islands that hold pages in common: small rocks afloat, set
  // along the way from one to the other, each as far off and as pale as its place between them.
  function reef(g,W){
    if(!links.length)return;
    for(const x of links){
      const a=x.a.place,b=x.b.place;if(!x.rocks||!a||!b)continue;
      if(Math.max(a.cx,b.cx)<-W*.2||Math.min(a.cx,b.cx)>W*1.2)continue;
      if(!reefs)reefs=[0,1,2].map(k=>{const p=renderTown(buildTown([],null,null,91+k,{grid:{x:13+5*k,y:8}}).quads,0,{per:7,shadowSize:256});return p.width?{canvas:put(p),width:p.width,height:p.height,per:p.per}:null}).filter(Boolean);
      if(!reefs.length)return;
      const scratch=x.scratch??(x.scratch=doc.createElement('canvas')),sg=scratch.getContext('2d'),alpha=Math.min(x.a.there,x.b.there),random=rng(x.a.island.seed*131+x.b.island.seed);
      for(let i=0;i<x.rocks;i++){
        const f=.24+.52*((i+.2+.6*random())/x.rocks),pic=reefs[Math.floor(random()*reefs.length)],big=.55+.6*random(),drop=random();
        const per=a.per+(b.per-a.per)*f,shown=x.a.shown+(x.b.shown-x.a.shown)*f,w=Math.max(2,Math.round(pic.width/pic.per*per*big)),h=Math.max(1,Math.round(pic.height/pic.per*per*big));
        const cx=a.cx+(b.cx-a.cx)*f,foot=a.foot+(b.foot-a.foot)*f+(drop-.5)*per*16-per*9+Math.sin(clock*.6+i*1.7)*per*.4;
        if(cx+w<0||cx-w>W)continue;
        if(scratch.width<w||scratch.height<h){scratch.width=Math.max(scratch.width,w);scratch.height=Math.max(scratch.height,h)}
        sg.globalCompositeOperation='source-over';sg.clearRect(0,0,w,h);sg.imageSmoothingQuality='high';sg.drawImage(pic.canvas,0,0,w,h);
        sg.globalCompositeOperation='source-atop';sg.fillStyle='rgba('+MIST+','+clamp(.78*Math.pow(Math.max(0,shown),1.25)+.1,0,1)+')';sg.fillRect(0,0,w,h);
        g.globalAlpha=alpha;g.drawImage(scratch,0,0,w,h,Math.round(cx-w/2),Math.round(foot-h),w,h);
      }
    }
    g.globalAlpha=1;
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&!host.closest('[hidden]');
  // The islands on their way, the reader on the way to an island, and a town changing into the town of another day.
  function move(time,dt){
    let busy=false;
    for(const rec of recs){
      let push=0;
      if(rec.tween){
        const t=rec.tween;if(!t.began)t.began=time+t.lag;
        const e=(time-t.began)/1000;
        if(e>=0){
          // It draws back a little as the pull comes on, as a boat does when the line tightens.
          if(!t.kicked){t.kicked=true;rec.v-=Math.sign(t.to-t.from)*.03*Math.min(1,t.way)*t.omega}
          push=(t.to-rec.shown)*t.omega*t.omega*smooth(clamp(e/t.rise,0,1))-2*t.zeta*t.omega*rec.v-1.6*rec.v*Math.abs(rec.v);
          // Nothing afloat hurries: past its pace on the stage (a far island covers more depth for the same pace) the air holds it back hard.
          {const pace=.045*(1+2.6*rec.shown),over=Math.abs(rec.v)-pace;if(over>0)push-=Math.sign(rec.v)*over*9}
          rec.v+=push*dt;rec.shown=clamp(rec.shown+rec.v*dt,0,OFF+.2);
          const made=clamp(1-Math.abs(t.to-rec.shown)/Math.max(t.way,1e-3),0,1);
          rec.swing+=(t.bend*Math.sin(Math.PI*made)-rec.swing)*Math.min(1,dt*2.5);
          if(e>t.rise&&Math.abs(t.to-rec.shown)<.0012&&Math.abs(rec.v)<.0025&&Math.abs(rec.swing)<.002){rec.shown=t.to;rec.v=0;rec.swing=0;rec.tween=null}
        }
        if(rec.tween)busy=true;
      }
      // It leans into the way it is pushed and rides up as it is checked; both die away by themselves.
      const lift=clamp(-push*.03,-.02,.02),lean=clamp(rec.pv*.3+push*.006*(rec.own<.5?-1:1),-.008,.008);
      rec.rise=(rec.rise||0)+(smooth(clamp(Math.abs(rec.v)/(.05*(1+2.6*rec.shown)),0,1))-(rec.rise||0))*Math.min(1,dt*.7);if(rec.rise<1e-3&&!rec.tween)rec.rise=0;
      rec.heave+=(lift-rec.heave)*Math.min(1,dt*3);rec.roll+=(lean-rec.roll)*Math.min(1,dt*2.2);
      if(Math.abs(rec.heave)<2e-4&&!rec.tween)rec.heave=0;if(Math.abs(rec.roll)<2e-4&&!rec.tween)rec.roll=0;
      if(!rec.there){rec.pv=0;rec.heave=rec.roll=0;rec.rise=0}
      if(rec.heave||rec.roll||rec.rise)busy=true;
      if(rec.state)rec.there=1;else if(!rec.tween)rec.there=0;
      if(rec.stagger!==rec.staggerTo){rec.stagger+=(rec.staggerTo-rec.stagger)*Math.min(1,dt*1.6);if(Math.abs(rec.staggerTo-rec.stagger)<.002)rec.stagger=rec.staggerTo;else busy=true}
      for(const pic of [rec.pic,rec.hi]){
        const was=pic?.from;if(!was)continue;
        if(was.grow&&!was.grow.done)build(pic);
        else{was.fade=Math.min(1,was.fade+dt/(was.grow?.45:.6));if(was.fade>=1)pic.from=null}
        busy=true;
      }
    }
    if(apart(dt))busy=true;
    if(sailSpan){
      if(!sailBegan)sailBegan=time;
      const k=clamp((time-sailBegan)/sailSpan,0,1),e=smooth(Math.pow(k,1.3));   // the boat gathers way slowly and glides in
      for(const rec of recs)rec.a=rec.aFrom+(rec.aTo-rec.aFrom)*e;
      look=lookFrom+(lookTo-lookFrom)*e;
      if(k>=1)sailSpan=0;else busy=true;
    }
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
      if(Math.abs(p.deepNow-q.deepNow)>.4*(1+Math.min(p.deepNow,q.deepNow)))continue;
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
  function frame(time){
    if(!canMove()){raf=0;previous=0;rest();return}
    if(!previous)previous=time;
    else if(time-previous>=1000/30-1){
      const dt=Math.min(.1,(time-previous)/1000);clock+=dt;previous=time;move(time,dt);paint();
    }
    raf=frames.request(frame);
  }
  // Reduced motion, or a view that is not shown: everything is where it stops and the cloud is still.
  function still(){
    for(const rec of recs){if(rec.tween){rec.shown=rec.tween.to;rec.tween=null}rec.v=0;rec.swing=0;rec.there=rec.state?1:0;rec.stagger=rec.staggerTo;rec.heave=rec.roll=0;rec.rise=0;if(rec.pic)rec.pic.from=null;if(rec.hi)rec.hi.from=null;rec.key='';rec.a=rec.aTo}
    if(sailSpan){look=lookTo;sailSpan=0}
    work(true);apart(0);settled=built;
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
  // Painting the towns takes a moment, so the sky is shown first.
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
