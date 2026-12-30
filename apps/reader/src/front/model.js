// The front page (the address with no #): one passage on paper, which loosens into the lights of
// every page as the reader scrolls, and gathers again as another passage. Nothing here explains
// the Reader or lists its screens. This module is the part that needs no browser.

export const FRONT=Object.freeze({
  // How many screens tall the scroll is, and where along it each change happens (0 to 1).
  screens:6.2,
  loosen:Object.freeze([.07,.40]),   // the first passage comes apart
  dusk:Object.freeze([.10,.40]),     // paper turns to night
  gather:Object.freeze([.62,.90]),   // the lights come together as the second passage
  cross:.03,                         // letters and grains change places over this much scroll
  stagger:.45,                       // grains do not all leave at once
  drift:.5,                          // how far the lights slide past, in screen heights
  // A page with no links is still there: a dim grain. Links make it larger and brighter.
  dim:.42,dust:.9,swell:1.7,
  // A passage that fits the page: one sentence, not a paragraph.
  shortest:12,longest:64,tries:8,
  day:Object.freeze({paper:[233,238,227],ink:[38,61,48]}),
  night:Object.freeze({paper:[16,28,22],ink:[241,238,229]})
});

export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export const mix=(a,b,t)=>a+(b-a)*t;

// What is on the page at scroll position t. Only the scroll decides: nothing moves by itself.
export function moment(t,spec=FRONT){
  t=clamp(t);
  const [a0,a1]=spec.loosen,[d0,d1]=spec.dusk,[b0,b1]=spec.gather;
  const first=1-smooth((t-a0+spec.cross)/spec.cross),second=smooth((t-b1)/spec.cross);
  return {
    first,second,                         // how much of each passage is shown as letters
    grains:1-Math.max(first,second),      // how much is shown as grains
    night:smooth((t-d0)/(d1-d0)),         // 0 paper, 1 night
    leave:(t-a0)/(a1-a0),arrive:(t-b0)/(b1-b0),
    markDay:1-smooth(t/.1),markNight:smooth((t-.93)/.05)
  };
}
export const shade=(night,part,spec=FRONT)=>spec.day[part].map((v,i)=>Math.round(mix(v,spec.night[part][i],night)));

// Break a passage into lines no wider than `max`. A line never begins with closing punctuation.
const CLOSING='。、．，！？!?」』）)】〕”’…ー';
export function wrap(text,widthOf,max){
  const lines=[];let line='',width=0;
  for(const ch of text){
    const w=widthOf(ch);
    if(line&&width+w>max&&!CLOSING.includes(ch)){lines.push(line);line='';width=0}
    line+=ch;width+=w;
  }
  if(line)lines.push(line);
  return lines;
}

// The passage 試読 would open with, if it is one sentence that fits; else nothing.
export function passageOf(article,spec=FRONT){
  const text=article?.quote?.length===1?article.quote[0].trim():'';
  const length=[...text].length;
  return length>=spec.shortest&&length<=spec.longest?text:null;
}
export function shuffled(list,random=Math.random){
  const out=[...list];
  for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}
  return out;
}

// One light for every page, where 銀河 has it today. Brightness is the number of links and
// nothing else (the same measure as 銀河); how near a light is, is the day the page was made.
export function lightsOf(galaxy,luminosity=lines=>Math.log2(1+lines)){
  const stars=galaxy?.stars,frame=galaxy?.frames?.at(-1);
  if(!Array.isArray(stars)||!Array.isArray(frame)||frame.length<stars.length*2)return null;
  const links=new Uint16Array(stars.length);
  for(const line of galaxy.lines??[]){if(line[0]<stars.length)links[line[0]]++;if(line[1]<stars.length)links[line[1]]++}
  const lastDay=Math.max(1,(galaxy.days?.length??1)-1);
  let brightest=0,sx=0,sy=0,sw=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  const lights=stars.map((star,i)=>{
    const x=frame[i*2],y=frame[i*2+1],light=luminosity(links[i]);
    brightest=Math.max(brightest,light);
    const weight=1+light;sx+=x*weight;sy+=y*weight;sw+=weight;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    return {x,y,light,links:links[i],near:clamp((star[2]??0)/lastDay)};
  });
  for(const light of lights)light.light=brightest?light.light/brightest:0;
  // The middle four fifths of the pages: a few far ones do not decide how wide the lights are seen.
  const middle=values=>{const sorted=Float64Array.from(values).sort(),n=sorted.length-1;return sorted[Math.round(n*.9)]-sorted[Math.round(n*.1)]};
  return {lights,centre:[sx/sw,sy/sw],width:maxX-minX,height:maxY-minY,
    middle:[middle(lights.map(l=>l.x)),middle(lights.map(l=>l.y))]};
}
// The lights are seen from inside: they fill the screen and go on past its edges.
export function fieldView(field,width,height,breadth=1.05){
  const scale=Math.max(width/(field.middle[0]||field.width),height/(field.middle[1]||field.height))*breadth;
  return {scale,x:width/2-field.centre[0]*scale,y:height/2-field.centre[1]*scale};
}
