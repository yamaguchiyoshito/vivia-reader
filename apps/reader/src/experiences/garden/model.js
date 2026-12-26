// 庭 (garden): one stone for each map topic, seen from the veranda. The stones never move.
// The sand says where the hand came back: pages that were touched again on a later day than
// the day they were written (DESIGN.md, GDN-001–016). Pure and safe to import from Node.
export const MIN_RETURNED=5,DEEP=4/3,HOLD=Object.freeze([3,28]);
// Days are counted on the calendar the pages are written in (JST), so the picture does not
// change with the viewer's time zone.
const dayOf=seconds=>Math.floor((seconds+9*3600)/86400);
const time=v=>Number.isFinite(v)&&v>0;
// Whole days from the day a page was written to the day it was last touched: 0 when it was
// left as written, null when either time is not published.
export function returnAfter(created,updated){
  if(!time(created)||!time(updated))return null;
  return Math.max(0,dayOf(updated)-dayOf(created));
}
// One record per topic: its pages, how many of them have both times, and the pages the hand
// came back to, latest first. A page in several topics is counted in each.
export function gardenTopics(landscape,facts,created,now){
  const pages=landscape?.pages??[],today=Number.isFinite(now)?dayOf(now/1000):null;
  return (landscape?.tags??[]).map(tag=>{
    let known=0;const returned=[];
    for(const index of tag.ids??[]){
      const page=pages[index],updated=facts?.[page?.id]?.[0],after=returnAfter(created?.[page?.id],updated);
      if(after===null)continue;
      known++;
      if(after>0)returned.push({id:page.id,title:String(page.title??''),after,ago:today===null?null:Math.max(0,today-dayOf(updated)),updated});
    }
    returned.sort((a,b)=>b.updated-a.updated||(a.id<b.id?-1:1));
    return {name:String(tag.name),pages:(tag.ids??[]).length,known,returned:returned.map(({updated,...page})=>page)};
  }).filter(topic=>topic.pages>0);
}
// The share of pages, over the whole garden, that the hand came back to.
export function gardenRate(topics){
  const known=topics.reduce((sum,topic)=>sum+topic.known,0);
  return known?topics.reduce((sum,topic)=>sum+topic.returned.length,0)/known:0;
}
// How many different pages the hand came back to; a page in several topics is one page.
export function returnedPages(topics){
  return new Set(topics.flatMap(topic=>topic.returned.map(page=>page.id))).size;
}
// Where the sand is raked deep. A topic is tended when the hand came back to more of it than
// to the garden as a whole, and to at least MIN_RETURNED pages, so that one edit to a small
// topic does not raise the sand. level 2 is a third above the garden's share. `crisp` falls
// from 1 to .4 between HOLD[0] and HOLD[1] days after the last return, as a groove softens.
export function tending(topic,rate){
  const n=topic.returned.length,share=topic.known?n/topic.known:0;
  const level=rate>0&&n>=MIN_RETURNED&&share>=rate?(share>=rate*DEEP?2:1):0;
  const ago=topic.returned[0]?.ago,crisp=ago==null?1:Math.max(.4,Math.min(1,1-.6*(ago-HOLD[0])/(HOLD[1]-HOLD[0])));
  return {share,level,crisp};
}

export function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}
export function hash(text){let h=2166136261;for(const ch of String(text)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0}
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

// Groups of seven, five and three (GDN-007). What the pattern leaves over is added in twos
// so the groups stay odd; a single stone left over joins the last group.
const PATTERN=[7,5,3,5,3,7,3,3,5,3,7,3];
export function groupSizes(count){
  const sizes=[];let left=count;
  for(const n of PATTERN){if(left<3)break;const take=Math.min(n,left%2?left:left-1,left);sizes.push(take>=3?take:3);left-=sizes.at(-1)}
  if(!sizes.length&&left>0){sizes.push(left);left=0}
  for(let i=0;left>=2;i=(i+1)%sizes.length){sizes[i]+=2;left-=2}
  if(left)sizes[sizes.length-1]+=left;
  return sizes;
}
// Where each group stands, as [x, depth]: the middle of the court, from the veranda to the
// back, is left empty (GDN-008).
const WIDE=[[.25,.40],[.72,.27],[.555,.10],[.885,.60],[.095,.70],[.87,.09],[.665,.66],[.12,.13],[.40,.03],[.955,.33],[.31,.77],[.03,.36]];
const NARROW=[[.27,.40],[.76,.28],[.56,.09],[.80,.56],[.17,.68],[.88,.07],[.70,.85],[.14,.12],[.38,.02],[.93,.40],[.30,.88],[.05,.30]];
export function frame(narrow=false){
  const W=narrow?700:1316,H=narrow?860:740;
  const yWall=H*(narrow?.17:.25),yFar=H*(narrow?.235:.345),yFloor=H*(narrow?.925:.885),yNear=H*(narrow?1.0:.99),eave=H*.022;
  const Y=z=>yFar+(yNear-yFar)*Math.pow(z,1.35),SC=z=>(narrow?.72:1)*(.34+Math.pow(z,1.1));
  return {W,H,yWall,yFar,yFloor,yNear,eave,Y,SC,spread:narrow?1.25:1.75,narrow};
}
// The fixed composition. Position, shape and size depend only on the topic names and page
// counts, never on where the hand came back (GDN-003), and no random number is drawn
// outside the seeds below (GDN-009).
export function layout(topics,narrow=false){
  const rate=gardenRate(topics);
  const F=frame(narrow),order=[...topics].sort((a,b)=>b.pages-a.pages||(a.name<b.name?-1:1));
  const sizes=groupSizes(order.length),groups=sizes.map(()=>[]);
  sizes.forEach((n,i)=>groups[i].push(order[i]));
  {let k=sizes.length;for(let round=1;k<order.length;round++)sizes.forEach((n,i)=>{if(round<n&&k<order.length)groups[i].push(order[k++])})}
  const at=narrow?NARROW:WIDE,stones=[];
  groups.forEach((G,i)=>{
    const [gx,gz]=at[i%at.length],r=rng(900+i*17),sc=F.SC(gz);let ang=r()*6.28;
    G.forEach((topic,j)=>{
      const size=(13+Math.sqrt(topic.pages)*4.6)*sc;
      let dx=0,dz=0;
      if(j){ang+=2.1+r()*1.1;const d=(30+j*17+r()*18)*sc;dx=Math.cos(ang)*d*F.spread;dz=Math.sin(ang)*d*.0011}
      const z=clamp(gz+dz,.02,narrow?.9:.8),k=r();let w,h,topW,lean;
      if(!j){w=size*(.95+r()*.2);h=size*(1.5+r()*.55);topW=.18+r()*.16;lean=(r()-.5)*.8}
      else if(k<.42){w=size*(1.5+r()*.5);h=size*(.34+r()*.14);topW=.55+r()*.22;lean=(r()-.5)*.5}
      else if(k<.78){w=size*(1.1+r()*.3);h=size*(.68+r()*.25);topW=.32+r()*.16;lean=(r()-.5)*.6}
      else{w=size*(.85+r()*.2);h=size*(1+r()*.25);topW=.2+r()*.08;lean=(r()<.5?-1:1)*(.7+r()*.4)}
      const x=clamp(F.W*gx+dx,w*.7,F.W-w*.7),y=F.Y(z),seed=hash(topic.name),q=rng(seed);
      const px=x+lean*w*.32,sh=.42+q()*.22,shR=.3+q()*.22;
      const A=[x-w*.56,y],B=[x-w*.5+Math.max(0,lean)*w*.12,y-h*sh],C=[px-w*topW/2,y-h],D=[px+w*topW/2,y-h*(.88+q()*.1)],
        E=[x+w*.52+Math.min(0,lean)*w*.1,y-h*shR],E2=[x+w*.6,y],M=[px+w*topW*.08,y-h*(.5+q()*.12)],
        M2=[D[0]+(E[0]-D[0])*.35,y-h*(.6+q()*.08)],N=[x-w*.03+lean*w*.1,y];
      stones.push({topic,...tending(topic,rate),group:i,lead:!j,x,y,z,w,h,seed,shape:{A,B,C,D,E,F:E2,M,M2,N},top:[(C[0]+D[0])/2,y-h]});
    });
  });
  return {frame:F,stones,sizes,rate,known:topics.some(topic=>topic.known>0)};
}

// The rake as a field, with no line in it. `phase` counts the furrows from the wall to the
// veranda; where the hand came back the furrows part round the stone and `fresh` rises
// towards 1. `edge` falls to 0 at the foot of a tended stone, where the sand lies flat.
// A cell the furrows do not reach holds NaN. q is cells per unit of the frame.
export function sandField(L,q=1){
  const steps=sandFieldSteps(L,q);let step;
  while(!(step=steps.next()).done);
  return step.value;
}
// The same field in small steps, so that a caller can leave the page free between them.
export function* sandFieldSteps(L,q=1){
  const {W,yFar,yFloor,yNear,narrow}=L.frame,cw=Math.max(1,Math.round(W*q)),ch=Math.max(1,Math.round((yFloor-yFar)*q));
  const n=narrow?58:46,zmax=narrow?.97:.86,depthAt=y=>Math.pow(Math.max(0,(y-yFar)/(yNear-yFar)),1/1.35);
  const phaseAt=y=>y<yFar?(y-yFar)*.9:n*Math.pow(depthAt(y)/zmax,.8);
  const tended=L.stones.filter(s=>s.level>0).map(s=>{const B=s.w*(.2+.07*s.z)*(.95+.45*s.level);
    return {x:s.x,y:s.y-B*.1,A:s.w*(1+.5*s.level)*(narrow?1.05:1.2),B,crisp:s.crisp}});
  const phase=new Float32Array(cw*ch).fill(NaN),fresh=new Float32Array(cw*ch),edge=new Float32Array(cw*ch).fill(1);
  const step=1.5,straight=new Float32Array(ch);for(let r=0;r<ch;r++)straight[r]=phaseAt(r/q+yFar);
  for(let cx=0;cx<cw;cx++){
    if(cx&&cx%24===0)yield;
    const x=cx/q,near=[];
    for(const s of tended){const u=(x-s.x)/s.A,e=Math.exp(-u*u);if(e>=.004)near.push([s,e])}
    if(!near.length){for(let r=0;r<ch;r++)phase[r*cw+cx]=straight[r];continue}
    // Far from every stone the furrows are straight; only the rows a stone reaches are marched.
    for(let r=0;r<ch;r++)phase[r*cw+cx]=straight[r];
    const lo=Math.max(yFar-90,Math.min(...near.map(([s])=>s.y-8*s.B))),hi=Math.min(yFloor+90,Math.max(...near.map(([s])=>s.y+8*s.B)));
    for(let r=Math.max(0,Math.ceil((lo-yFar)*q));r<=Math.min(ch-1,Math.floor((hi-yFar)*q));r++)phase[r*cw+cx]=NaN;
    let pY=null,pP=0,pK=0,pM=1;
    for(let y0=lo;y0<=hi+step;y0+=step){
      let dy=0,k=0,m=1;
      for(const [s,e] of near){const d=y0-s.y,v=d/s.B,av=Math.abs(v);dy+=(d<0?-1:1)*s.B*Math.exp(-av*.85)*e;
        k=Math.max(k,Math.min(1,e*1.2)*Math.exp(-.07*v*v)*s.crisp);m=Math.min(m,1-Math.min(1,e*1.4)*Math.exp(-av*2.2))}
      const Y1=y0+dy,p=phaseAt(y0);
      if(pY!==null&&Y1>pY&&Y1-pY<step*4){
        const r0=Math.max(0,Math.ceil((pY-yFar)*q)),r1=Math.min(ch-1,Math.floor((Y1-yFar)*q));
        for(let r=r0;r<=r1;r++){const t=(r/q+yFar-pY)/(Y1-pY),i=r*cw+cx;phase[i]=pP+(p-pP)*t;fresh[i]=pK+(k-pK)*t;edge[i]=pM+(m-pM)*t}
      }
      pY=Y1;pP=p;pK=k;pM=m;
    }
  }
  return {cw,ch,q,phase,fresh,edge,depthAt};
}
// Smooth value noise in [0,1), fixed for a given position.
const cell=(a,b)=>{let h=Math.imul(a,374761393)+Math.imul(b,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296};
export function noise(x,y){
  const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);
  const a=cell(xi,yi),b=cell(xi+1,yi),c=cell(xi,yi+1),d=cell(xi+1,yi+1);
  return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy;
}
