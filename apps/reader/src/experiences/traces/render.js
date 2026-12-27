import {front,coverOf,freshness,yOf,LAYER} from './model.js?v=traces8';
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
// Time as one band of ink: each day as dark as the writing done on it; the days after the one
// shown stay faint.
export function drawBand(context,model,day,width,height,ratio,appearance){
  const tones=PALETTE[appearance==='dark'?'dark':'light'];
  context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width,height);
  const per=model.ends.map((end,d)=>end-(d?model.ends[d-1]:0)),most=Math.max(1,...per),step=width/model.days;
  for(let d=0;d<model.days;d++){
    const strength=Math.pow(per[d]/most,.6);
    context.fillStyle='rgba('+tones.rise+','+(d<=day?.08+.8*strength:.04+.14*strength).toFixed(3)+')';
    context.fillRect(d*step,height/2-3,step+.5,6);
  }
  context.fillStyle='rgb('+tones.rise+')';
  context.fillRect(Math.min(width-1.5,(day+1)*step-1.5),0,1.5,height);
}
