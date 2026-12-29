import {front,coverOf,freshness,yOf,rowStarts,rowCentre,LAYER} from './model.js?v=traces11';
// Ink in families of the vivia palette. Within a family the three depths say one thing: whether
// the word is written more, as much, or less than before. Brightness says how near a write is to
// where the writing stands now. The family itself means nothing when one is chosen for the whole
// surface; in 重ね it changes with every pass over the surface, so that what covers and what is
// covered differ in colour (the words stay, the colour changes with the layer).
export const PALETTE=Object.freeze({
  // On paper the amount is carried by blackness alone: the ink goes down to the darkest green of
  // the palette, and what has been written over stays as a ground of ink (gain: newest pass, covered).
  light:{ground:'#F5F5ED',rise:[14,24,19],steady:[38,61,48],fall:[92,118,102],weight:[1,.95,.9],gain:[2,4.4]},
  dark:{ground:'#14211B',rise:[241,238,229],steady:[153,170,143],fall:[110,146,140],weight:[1,.86,.78],gain:[1,1]}
});
// By day the families are bold and none is red (ymgc on 2026-12-27 chose the boldest of three,
// then: 「昼は赤系は使わないようにしたい」): a full green, the play blue, a teal from the shore water.
// By night they stay pale, and sand and red are there as well.
// green: the ink of vivia. water: the studio blues. sand: the play browns, kept away from gold.
// red: the discovery accent and its surface tone. mono: no colour at all, for the writing as
// black on paper and white on the dark (ymgc: 「モノクロにもできるようにしたい」); it takes no part in 重ね.
export const SERIES=Object.freeze({
  green:{light:{rise:[16,56,36],steady:[40,108,70],fall:[112,166,132]},dark:{rise:[241,238,229],steady:[153,170,143],fall:[110,146,140]}},
  water:{light:{rise:[26,46,112],steady:[55,89,164],fall:[122,148,204]},dark:{rise:[226,236,243],steady:[160,190,214],fall:[104,130,152]}},
  sand:{light:{rise:[92,52,28],steady:[150,96,52],fall:[200,140,104]},dark:{rise:[240,232,214],steady:[204,188,156],fall:[150,138,110]}},
  red:{light:{rise:[150,46,26],steady:[202,78,50],fall:[228,138,110]},dark:{rise:[246,204,188],steady:[222,130,104],fall:[164,88,68]}},
  teal:{light:{rise:[12,70,76],steady:[26,124,128],fall:[108,178,176]},dark:{rise:[224,240,238],steady:[150,198,192],fall:[100,146,142]}},
  mono:{light:{rise:[22,22,22],steady:[76,76,76],fall:[138,138,138]},dark:{rise:[242,242,242],steady:[170,170,170],fall:[116,116,116]}}
});
// The passes of 重ね: three families by day, four by night.
export const PASS_ORDER=Object.freeze({light:Object.freeze(['green','water','teal']),dark:Object.freeze(['green','water','sand','red'])});
export const TONES=Object.freeze([['layers','重ね'],['green','緑'],['water','水'],['teal','碧'],['sand','砂'],['red','朱'],['mono','墨']]);
// What can be chosen: by day no red family (sand and red are left out), by night no teal.
const LEFT_OUT=Object.freeze({light:['sand','red'],dark:['teal']});
export const tonesFor=look=>TONES.filter(([id])=>!LEFT_OUT[look==='light'?'light':'dark'].includes(id));
export const seriesOf=(tone,pass,look='dark')=>{const order=PASS_ORDER[look==='light'?'light':'dark'];return tone==='layers'?order[((pass%order.length)+order.length)%order.length]:(SERIES[tone]?tone:'green')};
const inkOf=(tones,trend)=>trend>0?tones.rise:trend<0?tones.fall:tones.steady;
const weightOf=(tones,trend)=>tones.weight[trend>0?0:trend<0?2:1];
// Seen whole, every write is stamped from one small picture of its word: eighteen thousand
// transformed glyphs drawn as text take most of a second. Drawn nearer, few are in view and they
// are drawn as text, so that they stay sharp.
const STAMP_UNTIL=1.3;
const stamps=new Map();
function stampsFor(document,model,trend,tones,name,fs,ratio,font){
  const key=[fs,ratio,font,tones.ground,name,trend.join(''),model.words.join('')].join('|');
  if(stamps.has(key))return stamps.get(key);
  if(stamps.size>=Object.keys(SERIES).length*2)stamps.clear();
  const scale=ratio*STAMP_UNTIL,w=Math.ceil(fs*2.5*scale),h=Math.ceil(fs*1.6*scale);
  const sheet=document.createElement('canvas');sheet.width=w;sheet.height=h*model.words.length;
  const c=sheet.getContext('2d');c.textBaseline='middle';c.textAlign='center';c.font='700 '+(fs*scale).toFixed(2)+'px '+font;
  model.words.forEach((word,i)=>{c.fillStyle='rgb('+inkOf(tones,trend[i])+')';c.fillText(word,w/2,h*i+h/2)});
  const made={key,sheet,w,h,scale};stamps.set(key,made);return made;
}
// `quick` (while the writing is played) leaves out the passes covered twice or more, which are
// nearly gone, so that a frame costs about half.
// Draws the writing as it stands after `count` writes. `view` is {zoom,x,y} over the surface in
// CSS pixels; `only` (a word index or -1) leaves the other words faint.
export function drawWriting(context,model,place,count,trend,{view,ratio,appearance,font,only=-1,chosen=-1,tone='green',quick=false,document}){
  const look=appearance==='dark'?'dark':'light',base=PALETTE[look],{width,height,fs}=place;
  // In 重ね at night the covered passes are lifted a little, so that their colour can be told.
  const gain=tone==='layers'&&look==='dark'?[1,1.7]:base.gain,inks={};
  for(const name in SERIES)inks[name]={...base,...SERIES[name][look]};
  let tones=inks.green;
  context.setTransform(ratio,0,0,ratio,0,0);
  context.fillStyle=tones.ground;context.fillRect(0,0,width,height);
  context.textBaseline='middle';context.textAlign='center';context.font='700 '+fs.toFixed(2)+'px '+font;
  const k=ratio*view.zoom,ox=ratio*view.x,oy=ratio*view.y;
  const stamped=document&&view.zoom<=STAMP_UNTIL;let stamp=null,inv=0;
  const at=front(place,count),left=-view.x/view.zoom-fs*2,right=left+width/view.zoom+fs*4;
  const top=-view.y/view.zoom-place.rowH*2,bottom=top+height/view.zoom+place.rowH*4;
  // Oldest first, so that what was written later lies over what was written before.
  let start=0;
  while(start<count&&at.wrap-place.wrap[start]>LAYER.length)start++;
  for(let i=start;i<count;i++){
    const x=place.x[i];if(x<left||x>right)continue;
    const y=yOf(place,i);if(y<top||y>bottom)continue;
    const cover=coverOf(place,at,i);if(cover>=(quick?2:LAYER.length))continue;
    const w=model.word[i],t=trend[w],q=i*6,name=seriesOf(tone,place.wrap[i],look);
    tones=inks[name];if(stamped){stamp=stampsFor(document,model,trend,tones,name,fs,ratio,font);inv=1/stamp.scale}
    let alpha=(.34+.62*Math.pow(place.ink[i],1.2))*LAYER[cover]*(cover?1:freshness(place,count,i))*weightOf(tones,t)*gain[cover?1:0];
    if(only>=0&&w!==only)alpha*=.22;
    if(i===chosen)alpha=1;
    // One font for the whole surface: the small differences of size ride on the transform.
    const j=place.jitter,size=.92+j[q+5]*.16,turn=(j[q+1]-.5)*.1,cos=Math.cos(turn)*k*size,sin=Math.sin(turn)*k*size;
    const a=.86+j[q+2]*.26,c=(j[q+3]-.5)*.2,d=.92+j[q+4]*.16;
    context.setTransform(cos*a,sin*a,cos*c-sin*d,sin*c+cos*d,ox+x*k,oy+y*k);
    if(stamp){
      context.globalAlpha=Math.min(1,alpha);
      context.drawImage(stamp.sheet,0,stamp.h*w,stamp.w,stamp.h,-stamp.w*inv/2,-stamp.h*inv/2,stamp.w*inv,stamp.h*inv);
    }else{
      context.fillStyle='rgba('+inkOf(tones,t)+','+Math.min(1,alpha).toFixed(3)+')';
      context.fillText(model.words[w],0,0);
    }
  }
  context.globalAlpha=1;context.setTransform(ratio,0,0,ratio,0,0);
}
// While the writing moves (played, or the band dragged) it is put together from rows drawn once.
// Every row of a pass is kept as one strip, and a frame lays the strips that can be seen, each at
// the brightness of its age and its cover: a few hundred pieces in place of thousands of marks.
// A strip holds its marks at min(1, ink x level). Covered rows and old rows are at level 1 and take
// their brightness whole from the alpha they are laid with. Rows near the front, by day, are
// brighter than their ink (the gain of the newest pass), so they are kept at the next level of
// STEP above what they need and laid a little under it; the picture then stays within a few
// hundredths of the one `drawWriting` makes mark by mark. Rows are redrawn as they age, a few a
// frame.
const STRIP=1.3,STEP=1.08,KEEP_BEHIND=LAYER.length,BUDGET_MS=6;
const levelFor=k=>k<=1?1:Math.pow(STEP,Math.ceil(Math.log(k)/Math.log(STEP)-1e-9));
export function createStrips(document){
  let key='',starts=null,startsOf=null;const sheets=new Map();
  const now=()=>document.defaultView.performance.now();
  function sheetFor(place,pass){
    let sheet=sheets.get(pass);
    if(!sheet){
      const S=Math.ceil(place.rowH*STRIP),canvas=document.createElement('canvas');
      // One band more than the rows: the row the front stands in is needed twice in the pass under it.
      canvas.width=Math.ceil(place.width);canvas.height=S*(place.rows+1);
      sheet={canvas,context:canvas.getContext('2d'),S,level:new Float32Array(place.rows+1),spare:-1};sheets.set(pass,sheet);
    }
    return sheet;
  }
  function fill(sheet,band,pass,row,level,model,place,trend,tones,name,font){
    const {context,S}=sheet,stamp=stampsFor(document,model,trend,tones,name,place.fs,1,font),inv=1/stamp.scale,j=place.jitter;
    const from=starts[pass*place.rows+row],to=starts[pass*place.rows+row+1],lift=band*S+S/2-rowCentre(place,row,pass);
    context.setTransform(1,0,0,1,0,0);context.clearRect(0,band*S,sheet.canvas.width,S);
    context.save();context.beginPath();context.rect(0,band*S,sheet.canvas.width,S);context.clip();
    for(let i=from;i<to;i++){
      const w=model.word[i],q=i*6,ink=(.34+.62*Math.pow(place.ink[i],1.2))*weightOf(tones,trend[w]);
      const size=.92+j[q+5]*.16,turn=(j[q+1]-.5)*.1,cos=Math.cos(turn)*size,sin=Math.sin(turn)*size;
      const a=.86+j[q+2]*.26,c=(j[q+3]-.5)*.2,d=.92+j[q+4]*.16;
      context.setTransform(cos*a,sin*a,cos*c-sin*d,sin*c+cos*d,place.x[i],yOf(place,i)+lift);
      context.globalAlpha=Math.min(1,ink*level);
      context.drawImage(stamp.sheet,0,stamp.h*w,stamp.w,stamp.h,-stamp.w*inv/2,-stamp.h*inv/2,stamp.w*inv,stamp.h*inv);
    }
    context.restore();context.globalAlpha=1;
    sheet.level[band]=level;if(band===place.rows)sheet.spare=row;
  }
  // Lays the writing as it stands after `count` writes; `count` may stand part of the way through
  // a write, which is then shown as far as it is written. Without `context` it only makes ready
  // what a frame here would need, within the budget, and says whether all of it is ready.
  function draw(context,model,place,count,trend,{view,appearance,font,tone='green'}){
    const look=appearance==='dark'?'dark':'light',base=PALETTE[look],{width,height,fs,rows}=place;
    const gain=tone==='layers'&&look==='dark'?[1,1.7]:base.gain;
    if(startsOf!==place){starts=rowStarts(place,model.total);startsOf=place;sheets.clear()}
    const next=[width,height,fs,look,tone,font,trend.join('')].join('|');
    if(next!==key){key=next;sheets.clear()}
    const whole=Math.min(model.total,Math.floor(count)),part=Math.min(model.total,count)-whole,at=front(place,whole),w=at.wrap,f=at.row;
    const passes=(starts.length-1)/rows,advance=fs*2.06;
    // Left of `split` the front row is written; a write under way opens from its left edge.
    let split=whole?at.x+advance/2:0;
    if(part>0&&whole<model.total&&place.wrap[whole]===w&&place.row[whole]===f)split=place.x[whole]-advance/2+advance*part;
    split=Math.max(0,Math.min(width,split));
    const fresh=(pass,row)=>{
      const k=pass*rows+row,from=starts[k],to=Math.min(starts[k+1],Math.max(from,whole)),u=(count-1-(from+to)/2)/place.capacity;
      return gain[0]*(.2+.8*Math.pow(1-Math.max(0,Math.min(1,u)),1.6));
    };
    // The pieces of this frame, oldest first: [pass, row, cover, x0, x1].
    const pieces=[];
    for(let pass=Math.max(0,w-KEEP_BEHIND);pass<=Math.min(w,passes-1);pass++){
      const behind=w-pass;
      if(behind<LAYER.length){for(let row=0;row<f;row++)pieces.push([pass,row,behind,0,width]);if(f>=0&&split>0)pieces.push([pass,f,behind,0,split,behind===1])}
      if(behind>=1){if(f>=0&&split<width)pieces.push([pass,f,behind-1,split,width]);for(let row=f+1;row<rows;row++)pieces.push([pass,row,behind-1,0,width])}
    }
    for(const pass of [...sheets.keys()])if(pass<w-KEEP_BEHIND-1||pass>w+1)sheets.delete(pass);
    const until=now()+BUDGET_MS;let ready=true;
    if(context){
      context.setTransform(1,0,0,1,0,0);context.globalAlpha=1;context.fillStyle=base.ground;context.fillRect(0,0,context.canvas.width,context.canvas.height);
      context.setTransform(view.zoom,0,0,view.zoom,view.x,view.y);
    }
    for(const [pass,row,cover,x0,x1,under] of pieces){
      if(starts[pass*rows+row]===starts[pass*rows+row+1])continue;
      const sheet=sheetFor(place,pass),k=cover?LAYER[cover]*gain[1]:fresh(pass,row),want=cover?1:levelFor(k);
      // The row the front stands in, in the pass under it, is covered on the left and not on the right.
      let band=row;
      if(under&&levelFor(fresh(pass,row))!==1){band=rows;if(sheet.spare!==row)sheet.level[rows]=0}
      const have=sheet.level[band];
      if(have!==want){
        // What is seen plainly is made at once; the faint passes and the small steps of level wait their turn.
        const must=have===0&&cover<2;
        if(must||now()<until){const name=seriesOf(tone,pass,look);fill(sheet,band,pass,row,want,model,place,trend,{...base,...SERIES[name][look]},name,font)}
        else{ready=false;if(have===0)continue}
      }
      if(!context||x1-x0<.5)continue;
      context.globalAlpha=Math.max(0,Math.min(1,k/sheet.level[band]));
      context.drawImage(sheet.canvas,x0,band*sheet.S,x1-x0,sheet.S,x0,rowCentre(place,row,pass)-sheet.S/2,x1-x0,sheet.S);
    }
    if(context){context.globalAlpha=1;context.setTransform(1,0,0,1,0,0)}
    return ready;
  }
  return {draw,warm:(model,place,count,trend,options)=>draw(null,model,place,count,trend,options),clear(){sheets.clear();key=''}};
}
// Time as one band of ink: each day as dark as the writing done on it; the days after the one
// shown stay faint.
export function drawBand(context,model,pos,width,height,ratio,appearance){
  const tones=PALETTE[appearance==='dark'?'dark':'light'];
  context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
  const per=model.ends.map((end,d)=>end-(d?model.ends[d-1]:0)),most=Math.max(1,...per),step=width/model.days;
  for(let d=0;d<model.days;d++){
    // The day the writing stands in is dark as far as it has been written.
    const strength=Math.pow(per[d]/most,.6),done=Math.max(0,Math.min(1,pos-d));
    if(done>0){context.fillStyle='rgba('+tones.rise+','+(.08+.8*strength).toFixed(3)+')';context.fillRect(d*step,height/2-3,step*done+(done===1?.5:0),6)}
    if(done<1){context.fillStyle='rgba('+tones.rise+','+(.04+.14*strength).toFixed(3)+')';context.fillRect((d+done)*step,height/2-3,step*(1-done)+.5,6)}
  }
  context.fillStyle='rgb('+tones.rise+')';
  context.fillRect(Math.max(0,Math.min(width-1.5,pos*step-1.5)),0,1.5,height);
}
