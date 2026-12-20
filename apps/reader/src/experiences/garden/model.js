// 庭 (garden): one stone for each map topic, seen from the veranda. The stones never move;
// the rake lines and the moss say how long ago the pages were last tended (DESIGN.md, GDN-001–015).
// Pure and safe to import from Node.
export const THRESHOLDS=Object.freeze([3,21,90]);
export const STAGES=Object.freeze(['3日以内','21日以内','90日以内','それ以前']);
// Days from a page's last update (epoch seconds) to the moment of viewing (epoch milliseconds).
export function daysSince(updated,now){
  if(!Number.isFinite(updated)||updated<=0||!Number.isFinite(now))return null;
  return Math.max(0,(now/1000-updated)/86400);
}
export function stageOf(days){
  if(days===null||!Number.isFinite(days))return -1;
  const i=THRESHOLDS.findIndex(limit=>days<=limit);
  return i<0?THRESHOLDS.length:i;
}
// One record per topic: its pages and how many of them fall in each stage. A page whose
// update time is not published is counted in `unknown` and in no stage.
export function gardenTopics(landscape,facts,now){
  const pages=landscape?.pages??[];
  return (landscape?.tags??[]).map(tag=>{
    const c=[0,0,0,0];let unknown=0;
    for(const index of tag.ids??[]){
      const stage=stageOf(daysSince(facts?.[pages[index]?.id]?.[0],now));
      if(stage<0)unknown++;else c[stage]++;
    }
    return {name:String(tag.name),pages:(tag.ids??[]).length,c,unknown};
  }).filter(topic=>topic.pages>0);
}
export function stageTotals(topics){
  return topics.reduce((sum,topic)=>sum.map((v,i)=>v+topic.c[i]),[0,0,0,0]);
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
// counts, never on how recently a page changed (GDN-003), and no random number is drawn
// outside the seeds below (GDN-009).
export function layout(topics,narrow=false){
  const F=frame(narrow),order=[...topics].sort((a,b)=>b.pages-a.pages||(a.name<b.name?-1:1));
  const sizes=groupSizes(order.length),groups=sizes.map(()=>[]);
  sizes.forEach((n,i)=>groups[i].push(order[i]));
  {let k=sizes.length;for(let round=1;k<order.length;round++)sizes.forEach((n,i)=>{if(round<n&&k<order.length)groups[i].push(order[k++])})}
  const at=narrow?NARROW:WIDE,stones=[];
  groups.forEach((G,i)=>{
    const [gx,gz]=at[i%at.length],r=rng(900+i*17),sc=F.SC(gz);let ang=r()*6.28;
    G.forEach((topic,j)=>{
      const known=topic.pages-topic.unknown,f=topic.c.map(v=>known?v/known:0),size=(13+Math.sqrt(topic.pages)*4.6)*sc;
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
      stones.push({topic,f,group:i,lead:!j,x,y,z,w,h,seed,shape:{A,B,C,D,E,F:E2,M,M2,N},top:[(C[0]+D[0])/2,y-h]});
    });
  });
  const rings=groups.map((G,i)=>{
    const own=stones.filter(s=>s.group===i),z=at[i%at.length][1],sc=F.SC(z);
    const x0=Math.min(...own.map(s=>s.x-s.w*.6)),x1=Math.max(...own.map(s=>s.x+s.w*.6)),y0=Math.min(...own.map(s=>s.y)),y1=Math.max(...own.map(s=>s.y));
    const known=G.reduce((a,t)=>a+t.pages-t.unknown,0);
    return {cx:(x0+x1)/2,cy:(y0+y1)/2,rx:(x1-x0)/2+16*sc,ry:(y1-y0)/2+9*sc,z,sc,known:known>0,
      fresh:known?G.reduce((a,t)=>a+t.c[0],0)/known:0,kept:known?G.reduce((a,t)=>a+t.c[1],0)/known:0};
  });
  const totals=stageTotals(topics),known=totals.reduce((a,b)=>a+b,0);
  return {frame:F,stones,rings,sizes,known:known>0,fresh:known?totals[0]/known:0,kept:known?totals[1]/known:0};
}
