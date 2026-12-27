// 街: every cluster of pages that link to each other is one city, and the shape of its links
// is the shape of the city (model.js). A city is cut paper: sheets laid over each other, whose
// edges are seen only by the shadows they cast. Nothing is outlined.
// One city is reached at a time and the next is not chosen. Leaving, the sheets are drawn out
// one by one and the plain shows: the base paper, into which the pages of no city are pressed.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {cityModel,citySays,journey,cityScene,plain,folds,passage,plainDepth,sheetLeaving,sheetArriving,ease,PASSAGE,FRAME,rng} from './model.js?v=cities1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

// One family: the vivia greens, from the far pale sheet to the near dark one, on the paper.
const STOPS=[[214,223,207],[176,193,174],[128,153,134],[82,109,92],[44,68,54],[25,40,34]],PAPER=[236,240,230];
const tone=t=>{const x=Math.max(0,Math.min(1,t))*(STOPS.length-1),i=Math.min(Math.floor(x),STOPS.length-2),f=x-i;return STOPS[i].map((v,c)=>Math.round(v+(STOPS[i+1][c]-v)*f))};
const rgb=(c,a=1)=>'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')';
const SHADE=[8,20,14];

// The grain of the paper: fine noise, repeated. It is laid on every sheet so that a sheet is paper and not a flat colour.
function grainTile(doc){
  const size=256,tile=doc.createElement('canvas');tile.width=tile.height=size;
  const g=tile.getContext('2d'),image=g.createImageData(size,size),r=rng(41);
  for(let i=0;i<size*size;i++){
    const light=r()<.5,o=i*4;image.data[o]=image.data[o+1]=image.data[o+2]=light?255:0;image.data[o+3]=Math.floor(r()*r()*30);
  }
  g.putImageData(image,0,0);return tile;
}
function paths(layer){
  if(layer.path)return layer;
  const sheet=new Path2D(),holes=new Path2D();
  for(const {points,hole} of layer.shapes){
    const into=hole?holes:sheet;into.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)into.lineTo(points[i],points[i+1]);
    into.closePath();
  }
  layer.path=sheet;layer.holes=holes;return layer;
}
// Painter for one canvas. Three scratch canvases are kept and only grow.
function painter(doc,serif){
  const scratch=()=>doc.createElement('canvas').getContext('2d',{willReadFrequently:false});
  const A=scratch(),B=scratch(),C=scratch(),tile=grainTile(doc);
  const room=(s,w,h)=>{if(s.canvas.width<w)s.canvas.width=w;if(s.canvas.height<h)s.canvas.height=h;s.setTransform(1,0,0,1,0,0);s.globalCompositeOperation='source-over';s.globalAlpha=1;s.shadowColor='transparent';s.clearRect(0,0,w,h)};
  // The part of the canvas a layer can touch, in device pixels.
  function reach(g,layer,k,dx,dy,margin){
    const [x0,y0,x1,y1]=layer.box,rx=Math.max(0,Math.floor((x0+dx)*k-margin)),ry=Math.max(0,Math.floor((y0+dy)*k-margin));
    const w=Math.min(g.canvas.width,Math.ceil((x1+dx)*k+margin))-rx,h=Math.min(g.canvas.height,Math.ceil((y1+dy)*k+margin))-ry;
    return w>0&&h>0?{rx,ry,w,h}:null;
  }
  function base(g){
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.shadowColor='transparent';
    g.fillStyle=rgb(PAPER);g.fillRect(0,0,g.canvas.width,g.canvas.height);
    g.fillStyle=g.createPattern(tile,'repeat');g.fillRect(0,0,g.canvas.width,g.canvas.height);
  }
  // One sheet, laid dx,dy (in scene units) from its place. The light comes from the upper left.
  function paper(g,layer,k,dx=0,dy=0){
    paths(layer);
    const at=reach(g,layer,k,dx,dy,(layer.lift*4+12)*k);if(!at)return;
    const {rx,ry,w,h}=at,colour=tone(layer.tone),place=()=>A.setTransform(k,0,0,k,(dx*k)-rx,(dy*k)-ry);
    room(A,w,h);place();
    // the thickness of the paper: a lighter rim along the upper left edge
    A.fillStyle=rgb(colour.map(v=>Math.min(255,v+30)));A.fill(layer.path);
    A.globalCompositeOperation='source-atop';A.translate(1.5,1.5);A.fillStyle=rgb(colour);A.fill(layer.path);
    A.setTransform(1,0,0,1,(layer.grain??3)*53-rx+dx*k,(layer.grain??3)*31-ry+dy*k);
    A.fillStyle=A.createPattern(tile,'repeat');A.fillRect(rx-dx*k-(layer.grain??3)*53,ry-dy*k-(layer.grain??3)*31,w,h);
    place();A.globalCompositeOperation='destination-out';A.fillStyle='#000';A.fill(layer.holes);
    if(layer.again){   // only the part that closes the ring is laid again
      const {x,y,r}=layer.again,fade=A.createRadialGradient(x,y,r*.55,x,y,r);
      fade.addColorStop(0,'#000');fade.addColorStop(1,'rgba(0,0,0,0)');
      A.globalCompositeOperation='destination-in';A.fillStyle=fade;A.fillRect(x-r,y-r,r*2,r*2);
      A.globalCompositeOperation='destination-out';A.fillStyle='#000';A.setTransform(1,0,0,1,0,0);   // nothing of it outside that part
      const cx=(x+dx)*k-rx,cy=(y+dy)*k-ry,rr=r*k;A.beginPath();A.rect(0,0,w,h);A.arc(cx,cy,rr,0,7,true);A.fill();
    }
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';
    const lay=()=>g.drawImage(A.canvas,0,0,w,h,rx,ry,w,h);
    if(layer.around){   // looking into a bowl: the shadow falls inward all the way round
      g.shadowOffsetX=g.shadowOffsetY=0;g.shadowBlur=layer.lift*4.4*k;g.shadowColor=rgb(SHADE,.5);lay();lay();
    }else{
      g.shadowOffsetX=layer.lift*.8*k;g.shadowOffsetY=layer.lift*1.25*k;g.shadowBlur=layer.lift*2.2*k;g.shadowColor=rgb(SHADE,.42);lay();
      g.shadowOffsetX=1.5*k;g.shadowOffsetY=2.5*k;g.shadowBlur=3.2*k;g.shadowColor=rgb(SHADE,.28);lay();
    }
    g.shadowColor='transparent';g.shadowBlur=0;g.shadowOffsetX=g.shadowOffsetY=0;
  }
  // A pressing: no sheet is laid. The upper left inside edge is in shade and the lower right
  // catches the light; that is all that is drawn. strength 0..1; deep: a pressing that was touched.
  function press(g,layer,k,strength=1,deep=false){
    if(strength<=0)return;paths(layer);
    const title=layer.title,size=Math.max(11,(layer.narrow?15:21)*k);
    const at=reach(g,title?{box:[Math.min(layer.box[0],title.x-title.title.length*size/k*.55),layer.box[1],Math.max(layer.box[2],title.x+title.title.length*size/k*.55),Math.max(layer.box[3],title.y+size/k*1.6)]}:layer,k,0,0,14*k);
    if(!at)return;
    const {rx,ry,w,h}=at,depth=(deep?.5:layer.depth)*strength,off=(deep?1.25:1)*k;
    room(A,w,h);A.setTransform(k,0,0,k,-rx,-ry);A.fillStyle=rgb(SHADE);A.fill(layer.path);
    room(B,w,h);B.fillStyle='#000';B.fillRect(0,0,w,h);B.globalCompositeOperation='destination-out';B.drawImage(A.canvas,0,0,w,h,0,0,w,h);
    const edge=(colour,sx,sy,blur)=>{
      room(C,w,h);C.shadowColor=colour;C.shadowOffsetX=sx;C.shadowOffsetY=sy;C.shadowBlur=blur;C.drawImage(B.canvas,0,0,w,h,0,0,w,h);
      C.shadowColor='transparent';C.globalCompositeOperation='destination-in';C.drawImage(A.canvas,0,0,w,h,0,0,w,h);
      g.drawImage(C.canvas,0,0,w,h,rx,ry,w,h);
    };
    g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';g.shadowColor='transparent';
    g.globalAlpha=Math.min(1,(deep?.2:.045)*strength);g.drawImage(A.canvas,0,0,w,h,rx,ry,w,h);g.globalAlpha=1;
    edge(rgb(SHADE,Math.min(.85,depth*2.4)),3*off,4.5*off,6*off);
    edge('rgba(255,255,255,'+Math.min(.9,.6*strength)+')',-3*off,-4.5*off,6*off);
    // a title is too fine to be pressed: its strokes are thinner than the shade. It is a quiet tone, deeper when touched.
    if(title){g.font='500 '+size+'px '+serif;g.textAlign='center';g.textBaseline='top';g.fillStyle=rgb(SHADE,(deep?.82:.46)*strength);g.fillText(title.title,title.x*k,title.y*k)}
  }
  return {base,paper,press};
}

const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const GO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l6.5 6.5-6.5 6.5"/></svg>';
const TURN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13M8 5.5l8 3.5v13l-8-3.5"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';

const css=`
:host{display:block}
.cities{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.cities *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.cities-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.cities-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.cities-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.cities-icon{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.cities-icon svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.cities-info{margin-right:-10px}
.cities-body{position:relative}
.cities-stage{position:relative;width:100%;aspect-ratio:1440/900;border-radius:6px;overflow:hidden;background:#ECF0E6}
.cities.narrow .cities-stage{aspect-ratio:390/520}
.cities-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.cities-pages{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.cities-pages button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-50%)}
.cities-pages button:focus-visible,.cities-card a:focus-visible,.cities-card button:focus-visible,.cities-icon:focus-visible,.cities-line:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
/* The words of a city: one sentence from one of its pages, in the reading face. */
.cities-words{position:absolute;margin:0;color:#263D30;transition:opacity .5s}
.cities-words[data-ink=cream]{color:#F1EEE5}
.cities-words[data-middle]{transform:translate(-50%,-50%);text-align:center}
.cities-words[hidden]{display:none}
.cities-hub{margin:0 0 .35em;font:500 clamp(15px,2.05vw,30px)/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.cities-line{display:block;font:500 clamp(14px,1.8vw,26px)/1.62 var(--vv-serif,serif);color:inherit;text-decoration:none;overflow-wrap:anywhere}
.cities-words[data-middle] .cities-line{font-size:clamp(12px,1.3vw,19px);opacity:.82}
.cities-words[data-kind=line] .cities-line{font-size:clamp(13px,1.5vw,22px)}
.cities.narrow .cities-words:not([data-middle]){position:static;margin:12px 2px 0;color:var(--vv-ink)}
.cities.narrow .cities-words:not([data-middle]) .cities-line{font-size:17px}
.cities-icon[hidden]{display:none}
.cities-icon:disabled{opacity:.32;cursor:default}
.cities-back svg,.cities-prev svg{transform:scaleX(-1)}
/* Leaving is at the two edges of the stage, at the height of the hand: a mark on a little of the base paper,
   which is nothing on bare paper and a pale round on a dark sheet. */
.cities-prev,.cities-next{position:absolute;z-index:1;top:50%;margin-top:-22px;color:#263D30;background:rgba(236,240,230,.72)}
.cities-prev{left:8px}.cities-next{right:8px}
.cities-prev svg,.cities-next svg{width:24px;height:24px;stroke-width:1.5}
.cities-stage[data-moving] .cities-prev,.cities-stage[data-moving] .cities-next{opacity:.4}
.cities-card{position:absolute;z-index:2;width:max-content;max-width:min(320px,calc(100% - 24px));padding:12px 44px 12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5}
.cities-card[hidden],.cities-legend[hidden]{display:none}
.cities-card b{display:block;font:500 16px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.cities-card span{display:block;margin-top:2px;font-size:12px;line-height:1.5;color:#B9C8AE;font-variant-numeric:tabular-nums}
.cities-card a{display:inline-block;margin-top:6px;min-height:24px;font-size:12px;line-height:24px;color:#B9C8AE;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.cities-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#B9C8AE;cursor:pointer}
.cities-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.cities-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.cities-legend dt{font-weight:600;white-space:nowrap}
.cities-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.cities-pages button:focus-visible,.cities-icon:focus-visible{outline-color:Highlight}}
`;

// data: {railway,shelf}. shelf may be null: the cities are still drawn, and say no sentence.
export function mountCities(panel,{railway,shelf},{signal,lifecycle,random=Math.random}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-cities';host.setAttribute('aria-label','群街');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const icon=(cls,label,svg)=>{const b=el('button','cities-icon '+cls);b.type='button';b.innerHTML=svg;b.setAttribute('aria-label',label);return b};
  const wrap=el('section','cities'),head=el('header','cities-head'),says=el('p'),info=icon('cities-info','凡例',INFO);
  const body=el('div','cities-body'),stage=el('div','cities-stage'),canvas=el('canvas'),list=el('ul','cities-pages');
  const words=el('div','cities-words'),hub=el('p','cities-hub'),line=el('a','cities-line');
  const back=icon('cities-back','一折り戻る',TURN),turn=icon('cities-turn','一折り進む',TURN);
  const prev=icon('cities-prev','前の場所へ戻る',GO),next=icon('cities-next','次の街へ発つ',GO);
  const card=el('div','cities-card'),legend=el('dl','cities-legend');
  canvas.setAttribute('aria-hidden','true');says.setAttribute('aria-live','polite');card.hidden=true;card.setAttribute('role','status');
  info.setAttribute('aria-expanded','false');legend.hidden=true;legend.setAttribute('aria-label','凡例');
  line.target='_blank';line.rel='noopener';hub.setAttribute('aria-hidden','true');
  words.append(hub,line);stage.append(canvas,list,prev,next,card,legend);body.append(stage,words);
  head.append(el('h2','','群街'),says,back,turn,info);wrap.append(head,body);root.replaceChildren(el('style','',css),wrap);
  attachFullscreen({scene:wrap,head,stage,root,signal,lifecycle,label:'群街',doc});

  const model=cityModel(railway,shelf),order=journey(model.cities,random);
  // The journey: the cities in the order drawn for this visit, and the plain as a place to stop
  // after every fourth city (when there are pages of no city).
  const stops=[];
  order.forEach((index,i)=>{stops.push({city:model.cities[index]});if(model.lone.length&&i%4===3)stops.push({plain:true})});
  if(!stops.length&&model.lone.length)stops.push({plain:true});
  const serif=view.getComputedStyle(host).getPropertyValue('--vv-serif').trim()||'serif';
  const paint=painter(doc,serif),motionCanvas=doc.createElement('canvas');
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('cities',signal,()=>lifecycle?.active!==false);
  let narrow=null,at=0,chosen=null,scene=null,ground=null,move=null,raf=0,passages=0,gone=0;   // gone: places behind the traveller
  const stop=()=>stops[at],fold=new Map();   // where the traveller stands in each large city
  const foldOf=city=>fold.has(city)?fold.get(city):Math.floor(folds(city)/2);
  const build=(one,where)=>one.plain?null:cityScene(one.city,narrow,one.city.kind==='vast'?(where??foldOf(one.city)):undefined);
  const plainFor=seed=>{const p=plain(model.lone,narrow,seed);for(const layer of p.layers)layer.narrow=narrow;return p};

  legend.replaceChildren(...[
    ['街','リンクでつながったページのまとまりです。つながり方の形が、そのまま街の形です。'],
    ['紙','一枚、一軒、一つの塔が、一つのページです。色の濃さは手前と奥で、データではありません。'],
    ['押し跡','紙が貼られていない形は、リンクされているのに、まだ書かれていない言葉です。'],
    ['野','街と街のあいだ。どの街にも入らない'+model.lone.length+'ページが、台紙に押されています。置かれているのは一部です。'],
    ['一文','その街のページの書き出しから、一文だけ。押すと原文を開きます。'],
    ['順番','次に着く街は選べません。開くたびに順番が変わります。来た道は、左の端から戻れます。']
  ].flatMap(([mark,text])=>[el('dt','',mark),el('dd','',text)]));

  // Everything that is not the picture: the sentence, the buttons on the pages, the head.
  function dress(){
    const one=stop();
    if(!one){says.textContent='ページがありません。';words.hidden=true;prev.hidden=next.hidden=back.hidden=turn.hidden=true;list.replaceChildren();return}
    stage.dataset.kind=one.plain?'plain':one.city.kind;stage.dataset.stop=String(at);
    says.textContent=one.plain?'どの街にも入らない'+model.lone.length+'ページ。':citySays(one.city);
    const text=scene?.text,sentence=one.city?.sentence,middle=!!text?.middle;
    words.hidden=!text||(!sentence&&!middle);
    if(text){
      const {W,H}=scene;
      words.dataset.ink=text.ink;words.dataset.kind=one.city.kind;words.toggleAttribute('data-middle',middle);
      words.style.cssText=middle||!narrow?'left:'+(text.x/W*100)+'%;top:'+(text.y/H*100)+'%;width:'+(text.w/W*100)+'%':'';
      hub.hidden=!middle;hub.textContent=middle?one.city.hub.title:'';
      line.hidden=!sentence;
      if(sentence){line.textContent=sentence.text;line.href=sourceURL(sentence.title);line.setAttribute('aria-label',sentence.text+'（'+sentence.title+'の原文を開く）')}
    }
    const vast=one.city?.kind==='vast',here=vast?foldOf(one.city):0;
    turn.hidden=back.hidden=!vast;
    if(vast){turn.disabled=here>=folds(one.city)-1;back.disabled=here<=0}
    next.hidden=stops.length<2;prev.hidden=gone<1;
    const anchors=one.plain?ground.titles.map(title=>({...title,y:(title.top+title.y)/2})):scene.anchors,{W,H}=one.plain?ground:scene;
    list.replaceChildren(...anchors.map((anchor,i)=>{
      const item=el('li'),button=el('button','',anchor.word?anchor.word+'、まだ書かれていない言葉':anchor.title);
      button.type='button';button.dataset.at=String(i);button.title=anchor.word??anchor.title;
      button.style.cssText='left:'+(anchor.x/W*100)+'%;top:'+(anchor.y/H*100)+'%';
      button.setAttribute('aria-pressed',String(chosen===i));
      item.append(button);return item}));
    list.anchors=anchors;
    tell();
  }
  function tell(){
    const anchor=chosen===null?null:list.anchors?.[chosen];
    for(const button of list.querySelectorAll('button'))button.setAttribute('aria-pressed',String(Number(button.dataset.at)===chosen));
    if(!anchor){card.hidden=true;return}
    const close=el('button');close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML=CLOSE;
    close.addEventListener('click',()=>{const was=chosen;choose(null);list.querySelector('button[data-at="'+was+'"]')?.focus({preventScroll:true})});
    if(anchor.word)card.replaceChildren(el('b','',anchor.word),el('span','','まだ書かれていません · '+anchor.pages+'ページが指しています'),close);
    else{
      const link=el('a','','原文を開く');link.href=sourceURL(anchor.title);link.target='_blank';link.rel='noopener';
      card.replaceChildren(el('b','',anchor.title),link,close);
    }
    card.hidden=false;
    // beside the page it speaks for: under it when there is room, otherwise over it
    card.style.cssText='left:0;top:0;visibility:hidden';
    const box=stage.getBoundingClientRect(),{W,H}=stop().plain?ground:scene,x=anchor.x/W*box.width,y=anchor.y/H*box.height,cw=card.offsetWidth,ch=card.offsetHeight;
    const left=Math.max(12,Math.min(box.width-cw-12,x-cw/2)),top=y+26+ch<=box.height-12?y+26:Math.max(12,y-26-ch);
    card.style.cssText='left:'+left+'px;top:'+top+'px';
  }
  function choose(index){chosen=index;if(index!==null)showLegend(false);tell();if(stop()?.plain)draw()}
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&chosen!==null)choose(null)};

  // ---- the picture ----
  function size(){
    const box=stage.getBoundingClientRect();if(!box.width)return false;
    const ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),frame=FRAME[narrow?'narrow':'wide'],height=Math.round(width*frame.H/frame.W);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    return true;
  }
  const lay=(g,k,one,built,place)=>{   // place(index,count) -> [away,there]
    if(!built)return;
    const count=built.layers.length;
    built.layers.forEach((layer,i)=>{
      const [away,there]=place?place(i,count):[0,true];if(!there)return;
      if(layer.press)paint.press(g,layer,k,1-away);else paint.paper(g,layer,k,0,away*built.H*1.3);
    });
  };
  const layPlain=(g,k,depth)=>{if(ground&&depth>0)ground.layers.forEach(layer=>paint.press(g,layer,k,depth,layer.title&&stop()?.plain&&!move&&list.anchors?.[chosen]?.id===layer.title.id))};
  // At rest: the place the traveller is at, at full size.
  function draw(){
    if(!size())return;
    const g=canvas.getContext('2d'),k=canvas.width/FRAME[narrow?'narrow':'wide'].W,one=stop();
    paint.base(g);if(!one)return;
    if(one.plain)layPlain(g,k,1);else lay(g,k,one,scene);
    canvas.dataset.painted=String(at);
  }
  // In motion the picture is drawn at half size and laid up: the sheets are moving, and it keeps the frame light.
  function drawMoving(){
    if(!size())return;
    const frame=FRAME[narrow?'narrow':'wide'];
    motionCanvas.width=Math.max(1,Math.round(canvas.width/2));motionCanvas.height=Math.max(1,Math.round(canvas.height/2));
    const g=motionCanvas.getContext('2d'),k=motionCanvas.width/frame.W;
    paint.base(g);
    if(move.turn){   // one fold of the long sheet
      const p=ease(move.t/PASSAGE.fold);
      lay(g,k,stop(),cityScene(stop().city,narrow,move.from+(move.to-move.from)*p));
    }else{
      const {from,to,plan,t}=move;
      layPlain(g,k,plainDepth(t,plan,!!from.scene,!!to.scene));
      lay(g,k,from.one,from.scene,(i,count)=>sheetLeaving(i,count,t));
      lay(g,k,to.one,to.scene,(i,count)=>sheetArriving(i,count,t,plan.begin));
    }
    const out=canvas.getContext('2d');out.setTransform(1,0,0,1,0,0);out.imageSmoothingQuality='high';out.drawImage(motionCanvas,0,0,canvas.width,canvas.height);
  }
  const still=()=>reduce.matches||doc.hidden||lifecycle?.active===false||!!host.closest('[hidden]');
  function settle(){
    frames.cancel(raf);raf=0;
    if(move?.turn)fold.set(stop().city,move.to);
    move=null;stage.removeAttribute('data-moving');
    scene=build(stop());
    if(stop()?.plain)ground=ground??plainFor(at+1);
    words.style.opacity='';dress();draw();
  }
  let previous=0;
  function frame(time){
    if(!move){raf=0;return}
    if(signal?.aborted)return;
    if(still()){settle();return}
    if(previous)move.t+=Math.min(.05,(time-previous)/1000);
    previous=time;
    if(move.t>=move.length){settle();return}
    drawMoving();raf=frames.request(frame);
  }
  function begin(next){
    move=next;previous=0;chosen=null;card.hidden=true;list.replaceChildren();words.style.opacity='0';stage.dataset.moving='true';
    if(still()){settle();return}
    frames.cancel(raf);raf=frames.request(frame);
  }
  // Leaving for the next place. The plain passed on the way is the one that will be stopped at, when the next stop is the plain.
  function depart(step=1){
    if(move||stops.length<2||step<0&&gone<1)return;
    const from={one:stop(),scene},leavingPlain=!!stop().plain;
    at=(at+step+stops.length)%stops.length;passages++;gone+=step;
    const to={one:stop(),scene:build(stop())};
    if(!leavingPlain)ground=plainFor(to.one.plain?at+1:1000+passages);
    const plan=passage(from.scene?.layers.length??0,to.scene?.layers.length??0);
    begin({from,to,plan,t:0,length:plan.total});
  }
  function turnFold(step){
    const city=stop()?.city;if(move||city?.kind!=='vast')return;
    const from=foldOf(city),to=Math.max(0,Math.min(folds(city)-1,from+step));if(to===from)return;
    begin({turn:true,from,to,t:0,length:PASSAGE.fold});
  }
  function compose(){
    const was=narrow;narrow=wrap.getBoundingClientRect().width<620;wrap.classList.toggle('narrow',narrow);
    if(was!==narrow||!scene&&!ground){
      if(move){frames.cancel(raf);raf=0;move=null;stage.removeAttribute('data-moving');words.style.opacity=''}
      scene=stop()?build(stop()):null;ground=stop()?.plain?plainFor(at+1):null;chosen=null;dress();
    }
    draw();if(chosen!==null)tell();
  }
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    const index=Number(button.dataset.at);choose(chosen===index?null:index);
  },{signal});
  next.addEventListener('click',()=>depart(1),{signal});prev.addEventListener('click',()=>depart(-1),{signal});
  turn.addEventListener('click',()=>turnFold(1),{signal});back.addEventListener('click',()=>turnFold(-1),{signal});
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  wrap.addEventListener('keydown',event=>{
    if((event.key==='ArrowRight'||event.key==='ArrowLeft')&&!event.target.closest?.('a,input')){event.preventDefault();depart(event.key==='ArrowRight'?1:-1);return}
    if(event.key!=='Escape')return;
    if(!legend.hidden){showLegend(false);info.focus()}else if(chosen!==null)choose(null);else return;
    event.stopPropagation();   // what was open closes first; nothing outside the view answers the same key
  },{signal});
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  const quiet=()=>{if(move&&still())settle()};
  reduce.addEventListener('change',quiet,{signal});doc.addEventListener('visibilitychange',quiet,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  compose();
}
