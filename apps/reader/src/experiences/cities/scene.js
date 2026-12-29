// 群街, the scene only: the cut paper, the passage between places, and where the traveller is.
// It draws on the canvas it is given and tells what stands around the picture as one value
// (onView): the sentence, the pages that can be pressed, which icons there are. The outer parts
// are ./index.js. Nothing here makes a button or a sheet.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {citySays,cityScene,plain,folds,passage,plainDepth,sheetLeaving,sheetArriving,ease,PASSAGE,FRAME,rng} from './model.js?v=cities1';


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

// els: {host,wrap,stage,canvas}. model and stops come from the outer part, which also words the legend.
export function citiesScene({host,wrap,stage,canvas},{model,stops},{signal,lifecycle,doc,onView}){
  const view=doc.defaultView;
  const serif=view.getComputedStyle(host).getPropertyValue('--vv-serif').trim()||'serif';
  const paint=painter(doc,serif),motionCanvas=doc.createElement('canvas');
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('cities',signal,()=>lifecycle?.active!==false);
  let narrow=null,at=0,chosen=null,scene=null,ground=null,move=null,raf=0,passages=0,gone=0;   // gone: places behind the traveller
  let told={empty:true,says:'',anchors:[],words:null},anchors=[];
  const stop=()=>stops[at],fold=new Map();   // where the traveller stands in each large city
  const foldOf=city=>fold.has(city)?fold.get(city):Math.floor(folds(city)/2);
  const build=(one,where)=>one.plain?null:cityScene(one.city,narrow,one.city.kind==='vast'?(where??foldOf(one.city)):undefined);
  const plainFor=seed=>{const p=plain(model.lone,narrow,seed);for(const layer of p.layers)layer.narrow=narrow;return p};
  const publish=()=>onView({...told,narrow,chosen,moving:!!move,anchors:move?[]:anchors});

  // Everything that is not the picture, as a value: the sentence, the pages, the head.
  function dress(){
    const one=stop();
    if(!one){anchors=[];told={empty:true,says:'ページがありません。',words:null};publish();return}
    const text=scene?.text,sentence=one.city?.sentence,middle=!!text?.middle;
    let words=null;
    if(text&&(sentence||middle)){
      const {W,H}=scene;
      words={ink:text.ink,kind:one.city.kind,middle,
        place:middle||!narrow?{left:(text.x/W*100)+'%',top:(text.y/H*100)+'%',width:(text.w/W*100)+'%'}:null,
        hub:middle?one.city.hub.title:null,
        line:sentence?{text:sentence.text,href:sourceURL(sentence.title),label:sentence.text+'（'+sentence.title+'の原文を開く）'}:null};
    }
    const vast=one.city?.kind==='vast',here=vast?foldOf(one.city):0;
    const {W,H}=one.plain?ground:scene;
    anchors=one.plain?ground.titles.map(title=>({...title,y:(title.top+title.y)/2})):scene.anchors;
    told={empty:false,stop:at,kind:one.plain?'plain':one.city.kind,
      says:one.plain?'どの街にも入らない'+model.lone.length+'ページ。':citySays(one.city),words,
      vast,turnOff:vast&&here>=folds(one.city)-1,backOff:vast&&here<=0,next:stops.length>=2,prev:gone>=1,W,H};
    publish();
  }
  function choose(index){chosen=index;publish();if(stop()?.plain)draw()}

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
  const layPlain=(g,k,depth)=>{if(ground&&depth>0)ground.layers.forEach(layer=>paint.press(g,layer,k,depth,layer.title&&stop()?.plain&&!move&&anchors[chosen]?.id===layer.title.id))};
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
    move=null;
    scene=build(stop());
    if(stop()?.plain)ground=ground??plainFor(at+1);
    dress();draw();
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
    move=next;previous=0;chosen=null;
    if(still()){settle();return}
    publish();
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
      if(move){frames.cancel(raf);raf=0;move=null}
      scene=stop()?build(stop()):null;ground=stop()?.plain?plainFor(at+1):null;chosen=null;dress();
    }else publish();   // the sheet is placed again against the new size
    draw();
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  const quiet=()=>{if(move&&still())settle()};
  reduce.addEventListener('change',quiet,{signal});doc.addEventListener('visibilitychange',quiet,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  compose();
  return {choose,depart,turnFold,get chosen(){return chosen}};
}
