// 沖 (prototype): a built-up town on a rock, seen from offshore (DESIGN.md, 沖). How far it
// lies is the time since the last page was written: it draws near when something is written
// and goes off into the haze when nothing is. A room is a page; rooms that link stand
// together and are joined by outside stairs. The rock, the sea, the roofs, the pipes and the
// colours are scenery, not data.
// Pure: the same input gives the same town, and nothing here touches the document.

const HOUR=3600000;
export const FAR_HOURS=240;   // ten days without a new page: the town is at the horizon

export function rng(seed){
  let a=seed>>>0;
  return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Cosense treats titles as equal when case, spaces and underscores differ.
const key=title=>String(title??'').toLowerCase().replace(/[\s_\u3000]/g,'');

// The newest creation time in the shelf, in milliseconds, or null when there is none.
export function lastWritten(books){
  let last=null;
  for(const book of Array.isArray(books)?books:[]){
    const t=Number(book?.created)*1000;
    if(Number.isFinite(t)&&t>0&&(last===null||t>last))last=t;
  }
  return last;
}
// 0 is alongside, 1 is at the horizon. The first hours move the town most, so that a day
// away is already seen; ten days and more are the same distance.
export function offingFar(hours){
  if(!Number.isFinite(hours))return 1;
  return clamp(Math.pow(Math.max(0,hours)/FAR_HOURS,.4),0,1);
}
export function agoText(hours){
  const minutes=Math.max(0,Math.floor(hours*60));
  if(minutes<60)return minutes+'分';
  if(minutes<48*60){const h=Math.floor(minutes/60),m=minutes%60;return h+'時間'+(m?m+'分':'')}
  return Math.floor(minutes/1440)+'日';
}
export function sinceText(hours){
  if(!Number.isFinite(hours))return '書いた記録がありません。';
  return '最後に書いてから '+agoText(hours)+'。';
}
export function offingState(books,now){
  const last=lastWritten(books),hours=last===null?NaN:Math.max(0,(now-last)/HOUR);
  return {last,hours,far:offingFar(hours),text:sinceText(hours)};
}

function valueNoise2(nx,ny,scale,seed){
  const r=rng(seed),gw=Math.floor(nx/scale)+3,gh=Math.floor(ny/scale)+3,g=new Float32Array(gw*gh);
  for(let i=0;i<g.length;i++)g[i]=r();
  const out=new Float32Array(nx*ny);
  for(let x=0;x<nx;x++){
    const fx0=x/scale,xi=Math.floor(fx0);let fx=fx0-xi;fx=fx*fx*(3-2*fx);
    for(let y=0;y<ny;y++){
      const fy0=y/scale,yi=Math.floor(fy0);let fy=fy0-yi;fy=fy*fy*(3-2*fy);
      const a=g[xi*gh+yi],b=g[(xi+1)*gh+yi],c=g[xi*gh+yi+1],d=g[(xi+1)*gh+yi+1];
      out[x*ny+y]=(a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy;
    }
  }
  return out;
}
const hex=s=>[parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16)];
const mul=(c,f)=>[c[0]*f,c[1]*f,c[2]*f];
// vivia greens and cream only: the colours mean nothing, so they come from the system.
const WALL=['A4B4A3','91A394','84977B','849889','7D967E','718B73','B9C8AE','A4B4A3','91A394','637B63'].map(hex);
const DEEP=['46614C','354C3D','465A4B','637B63'].map(hex),ROCK=['465A4B','263D30'].map(hex);
const SCREE=hex('849889'),IRON=hex('354C3D'),GLASS=hex('263D30'),HALL=hex('C3CBB9'),MOSS=hex('637B63');

export const GRID=Object.freeze({x:124,y:44});
// The view: from the front and a little to the right, low over the water.
export const CAMERA=Object.freeze({azimuth:24*Math.PI/180,elevation:11*Math.PI/180});

// books: the shelf ([{id,title,created}]). rail: the link index ([{id,title,links}]) or null.
// landscape: the map snapshot ({pages:[{id}],tags:[{ids:[page index]}]}) or null.
// Returns the faces of the town (quads) and how many rooms and stairs were built.
// grid: the size of the rock (a small island stands on a small rock). until: a time in
// milliseconds; only the pages written by then are built, and they stand where they stand in
// the whole town, so a town of an earlier day is the same town with fewer rooms.
// A face of a room carries `page`, the index of its page in `ids`.
export function buildTown(books,rail,landscape,seed=3,{grid=GRID,until=Infinity}={}){
  const GX=grid.x,GY=grid.y;let source=rng(seed*7919+11),owner=-1;const rnd=()=>source();
  const uniform=(a,b)=>a+(b-a)*rnd(),pick=list=>list[Math.floor(rnd()*list.length)];
  const gauss=(m,s)=>m+s*Math.sqrt(-2*Math.log(1-rnd()))*Math.cos(6.283185307*rnd());
  const pages=(Array.isArray(books)?books:[]).filter(b=>typeof b?.id==='string')
    .map(b=>({id:b.id,title:String(b.title??''),created:Number(b.created)||0}))
    .sort((a,b)=>a.created-b.created||(a.title<b.title?-1:a.title>b.title?1:0));
  const index=new Map(pages.map((p,i)=>[p.id,i])),byTitle=new Map(pages.map((p,i)=>[key(p.title),i]));
  const neighbours=pages.map(()=>[]),edges=[];
  const seenEdge=new Set();
  for(const page of Array.isArray(rail)?rail:[]){
    const a=index.get(page?.id);if(a===undefined||!Array.isArray(page.links))continue;
    for(const link of page.links){
      const b=byTitle.get(key(link));if(b===undefined||b===a)continue;
      const lo=Math.min(a,b),hi=Math.max(a,b),k=lo*100000+hi;if(seenEdge.has(k))continue;
      seenEdge.add(k);edges.push([lo,hi]);neighbours[lo].push(hi);neighbours[hi].push(lo);
    }
  }
  const topic=new Map(),tags=Array.isArray(landscape?.tags)?landscape.tags:[],mapped=Array.isArray(landscape?.pages)?landscape.pages:[];
  tags.forEach((tag,t)=>{for(const i of Array.isArray(tag?.ids)?tag.ids:[]){const p=index.get(mapped[i]?.id);if(p!==undefined&&!topic.has(p))topic.set(p,t)}});

  // The rock: an uneven oval, higher toward the middle, sloping into the sea at its edge.
  const at=(x,y)=>x*GY+y,n1=valueNoise2(GX,GY,11,seed*10+1),n2=valueNoise2(GX,GY,3.5,2),n3=valueNoise2(GX,GY,5,3),n4=valueNoise2(GX,GY,1.6,4);
  const l1=valueNoise2(GX,GY,17,seed*10+5),l2=valueNoise2(GX,GY,6,6),l3=valueNoise2(GX,GY,4.5,seed*10+8),n5=valueNoise2(GX,GY,2.3,77),n6=valueNoise2(GX,GY,3.1,31);
  const dd=new Float32Array(GX*GY),rock=new Float32Array(GX*GY),env=new Float32Array(GX*GY),hm=new Float32Array(GX*GY),inside=new Uint8Array(GX*GY);
  for(let x=0;x<GX;x++)for(let y=0;y<GY;y++){
    const i=at(x,y),d=((x+.5-GX*.5)/(GX*.47))**2+((y+.5-GY*.52)/(GY*.44))**2+(n1[i]-.5)*.6+(n2[i]-.5)*.2;
    dd[i]=d;inside[i]=d<1?1:0;
    const in_=clamp(1-d,0,1);
    rock[i]=d<1?.5+3.4*in_**.8+n3[i]*2.2+n4[i]*.9:0;
    env[i]=rock[i]+21*in_**.6*(.22+l1[i]**1.6*1.5+l2[i]*.45)*(.5+l3[i]);   // peaks and notches
    hm[i]=d<1?rock[i]:-99;
  }
  const anchors=[];
  for(let guard=0;anchors.length<tags.length+1&&guard<20000;guard++){
    const x=uniform(4,GX-4),y=uniform(4,GY-4);if(dd[at(Math.floor(x),Math.floor(y))]<.62)anchors.push([x,y]);
  }
  if(!anchors.length)anchors.push([GX/2,GY/2]);

  // Building on: each page, in the order it was written, takes the lowest place near the
  // rooms it links to, or near its topic, on top of what is already there.
  const rooms=new Array(pages.length).fill(null),kind=new Uint8Array(pages.length);
  function place(i,tries){
    const degree=neighbours[i].length,t=rnd();let w,d,h;
    if(degree>=4){w=pick([5,6,7]);d=pick([4,5]);h=uniform(3.4,4.8);kind[i]=1}          // a hall: a much-linked page
    else if(t<.1){w=2;d=2;h=uniform(4.6,8.5);kind[i]=2}                                 // a thin tower
    else if(t<.16){w=pick([5,6]);d=pick([2,3]);h=uniform(2,2.5)}                        // a row house
    else if(t<.3){w=pick([1,2]);d=pick([1,2]);h=uniform(1.8,2.3)}                       // a small room
    else{w=pick([2,3,3,3,4,4]);d=pick([2,2,3,3,4]);h=uniform(2,2.9)}
    const near=neighbours[i].map(j=>rooms[j]).filter(Boolean);let tx,ty,spread;
    if(near.length){const r=pick(near);tx=r.x+r.w/2;ty=r.y+r.d/2;spread=2.8}
    else if(topic.has(i)){[tx,ty]=anchors[topic.get(i)%anchors.length];spread=6.5}
    else if(rnd()<.25){[tx,ty]=anchors[anchors.length-1];spread=9}
    else{tx=uniform(3,GX-3);ty=uniform(3,GY-3);spread=9}
    let best=null;
    for(let k=0;k<40;k++){
      const x0=Math.round(gauss(tx,spread)-w/2),y0=Math.round(gauss(ty,spread)-d/2);
      if(x0<0||y0<0||x0+w>GX||y0+d>GY)continue;
      let sea=0,top=-99,mean=0;
      for(let x=x0;x<x0+w;x++)for(let y=y0;y<y0+d;y++){const v=hm[at(x,y)];if(v<-50)sea++;else if(v>top)top=v;mean+=env[at(x,y)]}
      if(sea>w*d*.34)continue;
      const cost=(top+h-mean/(w*d))*1.6+uniform(0,2.5);
      if(!best||cost<best.cost)best={cost,x0,y0,top};
    }
    if(!best){if(tries<20)return place(i,tries+1);return}
    let low=Infinity,allSea=true;
    for(let x=best.x0;x<best.x0+w;x++){const v=hm[at(x,best.y0)];if(v>-50){allSea=false;if(v<low)low=v}}
    for(let x=best.x0;x<best.x0+w;x++)for(let y=best.y0;y<best.y0+d;y++)hm[at(x,y)]=best.top+h;
    rooms[i]={x:best.x0,y:best.y0,z:best.top,w,d,h,low:allSea?-1.2:low};
  }
  for(let i=0;i<pages.length;i++)if(pages[i].created*1000<=until)place(i,0);
  // What follows is drawn from its own numbers, room by room, so that it does not change with how many rooms there are.
  source=rng(seed*7919+101);

  // Faces. A quad is {p,a,b,n,c,dec,flag,tri,streak}: corner, two edges, normal, colour, marks
  // on the face, who sees it (1 the viewer, 2 the light) and whether it is half of the quad.
  const quads=[];
  const quad=(p,a,b,n,c,dec=null,flag=3,streak=0)=>quads.push({p,a,b,n,c,dec,flag,tri:false,streak,page:owner});
  function box(x0,y0,z0,x1,y1,z1,wall,top,front,right,streak=.16){
    quad([x0,y0,z1],[x1-x0,0,0],[0,y1-y0,0],[0,0,1],top??mul(wall,.94));
    quad([x0,y0,z0],[x1-x0,0,0],[0,0,z1-z0],[0,-1,0],wall,front,3,streak);
    quad([x1,y0,z0],[0,y1-y0,0],[0,0,z1-z0],[1,0,0],wall,right,1,streak);
    quad([x0,y0,z0],[0,y1-y0,0],[0,0,z1-z0],[-1,0,0],wall,null,2,0);
  }
  // The rock, as leaning faces through the corners of the grid.
  const cell=(x,y)=>{const i=at(clamp(x,0,GX-1),clamp(y,0,GY-1));return inside[i]?rock[i]:.5+(n5[i]-.5)*.5};
  const jitter=rng(5),corner=new Float32Array((GX+1)*(GY+1));
  for(let x=0;x<=GX;x++)for(let y=0;y<=GY;y++)corner[x*(GY+1)+y]=(cell(x-1,y-1)+cell(x,y-1)+cell(x-1,y)+cell(x,y))/4+(jitter()-.5)*.5;
  // The lip does not follow the grid. A corner on the edge of the island is drawn in toward the
  // stone it belongs to, by an uneven amount, so that the steps of the cells become one broken
  // line; and the foot of the cliff under it stands farther in again, so that the cliff leans
  // back under the lip and the ends of an island are not square.
  const lipAt=new Float32Array((GX+1)*(GY+1)*2),footAt=new Float32Array((GX+1)*(GY+1)*2),wobble=rng(seed*31+17);
  for(let x=0;x<=GX;x++)for(let y=0;y<=GY;y++){
    let sx=0,sy=0,n=0;for(const [cx,cy] of [[x-1,y-1],[x,y-1],[x-1,y],[x,y]])if(cx>=0&&cy>=0&&cx<GX&&cy<GY&&inside[at(cx,cy)]){sx+=cx+.5-x;sy+=cy+.5-y;n++}
    const k=(x*(GY+1)+y)*2,w1=wobble(),w2=wobble(),w3=wobble();
    if(n&&n<4){const len=Math.hypot(sx,sy)||1,ux=sx/len,uy=sy/len,pull=.25+.5*w1,back=pull+.5+1.1*w2;
      lipAt[k]=x+ux*pull-uy*(w3-.5)*.5;lipAt[k+1]=y+uy*pull+ux*(w3-.5)*.5;footAt[k]=x+ux*back;footAt[k+1]=y+uy*back}
    else{lipAt[k]=footAt[k]=x;lipAt[k+1]=footAt[k+1]=y}
  }
  const face=(P,Q,S,c,want)=>{   // one face through three points; want is +1 for a face that looks up, -1 down, or a direction it should look
    const a=[Q[0]-P[0],Q[1]-P[1],Q[2]-P[2]],b=[S[0]-P[0],S[1]-P[1],S[2]-P[2]];
    let n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];const len=Math.hypot(...n);if(len<1e-6)return;
    const turn=(typeof want==='number'?n[2]*want:n[0]*want[0]+n[1]*want[1])<0?-1:1;n=n.map(v=>v/len*turn);
    quads.push({p:P,a,b,n,c,dec:null,flag:3,tri:true,streak:0,page:-1});
  };
  const point=(from,x,y,z)=>{const k=(x*(GY+1)+y)*2;return [from[k],from[k+1],z]};
  for(let x=0;x<GX;x++)for(let y=0;y<GY;y++){
    const h00=corner[x*(GY+1)+y],h10=corner[(x+1)*(GY+1)+y],h01=corner[x*(GY+1)+y+1],h11=corner[(x+1)*(GY+1)+y+1];
    if(!inside[at(x,y)])continue;   // the ground ends where the island ends: nothing hangs over the lip
    // Stone, with moss where it lies in from the lip and the ground is sheltered, in patches of two scales; bare at the lip, where the stone breaks off short. It is kept dark: the open ground takes the whole light, and a pale lawn round a town reads as a toy. No band of one green.
    const i=at(x,y),m=n6[i],f=uniform(.56,.78),lip=clamp((dd[i]-.72)/.28,0,1),moss=clamp((l2[i]*.7+n2[i]*.5-.42)*2.2,0,1)*(1-lip)*.6;
    const c=[0,1,2].map(k=>((ROCK[0][k]*(1-m)+ROCK[1][k]*m)*(1-moss)+DEEP[0][k]*1.25*moss)*f+SCREE[k]*.07*lip*f);
    face(point(lipAt,x,y,h00),point(lipAt,x+1,y,h10),point(lipAt,x,y+1,h01),c,1);face(point(lipAt,x+1,y+1,h11),point(lipAt,x,y+1,h01),point(lipAt,x+1,y,h10),c,1);
  }
  // The rock is afloat: under it hangs its own root. It is not one cone: the stone comes away in
  // beds, so the root steps down in ledges, and where the stone is harder it hangs lower in
  // several points of different lengths. The beds show as bands of lighter and darker stone,
  // with a pale crust of earth just under the rim. Its faces look down and out, so they take little light.
  const reach=Math.min(GX,GY*2.2),bed=reach*.055;
  const rootAt=(x,y)=>{
    const i=at(clamp(x,0,GX-1),clamp(y,0,GY-1));if(!inside[i])return null;
    const within=clamp(1-dd[i],0,1),hard=Math.pow(clamp((n2[i]-.3)/.5,0,1),1.6);
    const depth=1+reach*(.2*Math.pow(within,.5)+.16*Math.pow(within,.9)*n3[i]+.42*Math.pow(within,1.25)*hard)+n4[i]*1.2;
    const step=Math.floor(depth/bed+n5[i]*.6)*bed;
    return -(depth*.42+step*.58);
  };
  const under=new Float32Array((GX+1)*(GY+1));
  for(let x=0;x<=GX;x++)for(let y=0;y<=GY;y++){
    let low=0,n=0;for(const [cx,cy] of [[x-1,y-1],[x,y-1],[x-1,y],[x,y]]){const v=rootAt(cx,cy);if(v!==null){low+=v;n++}}
    // At the lip the stone is broken off: a cliff stands under it, higher in some places than in others, and the root begins at its foot.
    const j=at(clamp(x,0,GX-1),clamp(y,0,GY-1));
    under[x*(GY+1)+y]=n===4?low/4:-(.9+bed*(.2+1.5*n3[j]*n3[j]+.5*n4[j]));
  }
  const CRUST=[0,1,2].map(k=>ROCK[0][k]*.6+SCREE[k]*.4);
  for(let x=0;x<GX;x++)for(let y=0;y<GY;y++){
    if(!inside[at(x,y)])continue;
    const h00=under[x*(GY+1)+y],h10=under[(x+1)*(GY+1)+y],h01=under[x*(GY+1)+y+1],h11=under[(x+1)*(GY+1)+y+1];
    const mean=-(h00+h10+h01+h11)/4,band=Math.floor(mean/(bed*1.5)+n6[at(x,y)]*1.3)%3,m=band===0?.15:band===1?.55:.9,f=uniform(.78,.98);
    const crust=clamp(1-mean/(bed*1.6),0,1)*.5;
    const c=[0,1,2].map(k=>((ROCK[0][k]*(1-m)+ROCK[1][k]*m)*(1-crust)+CRUST[k]*crust)*f);
    face(point(footAt,x,y,h00),point(footAt,x+1,y,h10),point(footAt,x,y+1,h01),c,-1);face(point(footAt,x+1,y+1,h11),point(footAt,x,y+1,h01),point(footAt,x+1,y,h10),c,-1);
  }
  // The cliff: where a cell of the island has none beside it, a wall from the lip down to the
  // foot of the cliff, in beds of the same three tones as the root. Ground is what lies flat and
  // rock is what stands steep; the two are never one sheet folded over the edge.
  for(let x=0;x<GX;x++)for(let y=0;y<GY;y++){
    if(!inside[at(x,y)])continue;
    for(const [dx,dy,ax,ay,bx,by] of [[0,-1,x,y,x+1,y],[1,0,x+1,y,x+1,y+1],[0,1,x+1,y+1,x,y+1],[-1,0,x,y+1,x,y]]){
      const nx=x+dx,ny=y+dy;if(nx>=0&&ny>=0&&nx<GX&&ny<GY&&inside[at(nx,ny)])continue;
      const ia=ax*(GY+1)+ay,ib=bx*(GY+1)+by,A0=point(lipAt,ax,ay,corner[ia]),A1=point(footAt,ax,ay,under[ia]),B0=point(lipAt,bx,by,corner[ib]),B1=point(footAt,bx,by,under[ib]);
      const parts=Math.max(1,Math.round(Math.max(A0[2]-A1[2],B0[2]-B1[2])/(bed*.8))),mix=(P,Q,f)=>[P[0]+(Q[0]-P[0])*f,P[1]+(Q[1]-P[1])*f,P[2]+(Q[2]-P[2])*f];
      for(let k=0;k<parts;k++){
        const a0=mix(A0,A1,k/parts),a1=mix(A0,A1,(k+1)/parts),b0=mix(B0,B1,k/parts),b1=mix(B0,B1,(k+1)/parts);
        const band=Math.floor(-((a0[2]+a1[2]+b0[2]+b1[2])/4)/(bed*.8)+n4[at(x,y)]*2.5+40)%3,m=band===0?.25:band===1?.5:.8,f=uniform(.8,1.05),c=[0,1,2].map(v=>(ROCK[0][v]*(1-m)+ROCK[1][v]*m)*f+SCREE[v]*(k===0?.1:0));
        face(a1,b1,a0,c,[dx,dy]);face(b0,a0,b1,c,[dx,dy]);
      }
    }
  }
  const tone=tags.map(()=>Math.floor(rnd()*WALL.length));tone.push(Math.floor(rnd()*WALL.length));
  const exposed=[],doors=new Map();
  rooms.forEach((room,i)=>{
    if(!room)return;
    source=rng(seed*7919+i*2654435761+7);owner=i;
    const {x:x0,y:y0,z:z0,w,d,h}=room,base=tone[topic.has(i)?topic.get(i):tone.length-1];
    let wall=rnd()>.1?mul(WALL[(base+pick([0,0,0,1,WALL.length-1,2]))%WALL.length],uniform(.8,.98)):mul(pick(DEEP),1.25*uniform(.8,.98));
    if(kind[i]===1)wall=mul(HALL,uniform(.82,.92));
    const inset=w>1?pick([0,0,0,.12,.2]):0,x1=x0+w-inset,y1=y0+d,z1=z0+h,xa=x0+(w>1?pick([0,0,.1]):0),ya=y0+inset,fw=x1-xa;
    const front=[],right=[];
    for(let u=uniform(.25,.6);u+.7<fw-.2;){   // windows
      const ww=pick([.5,.65,.9]),wh=pick([.6,.85,1.1]),rows=Math.floor((h-.6)/2.2)+1;
      for(let row=0;row<rows;row++)if(rnd()<.8)front.push([u,1+row*2.2,u+ww,1+row*2.2+wh,mul(GLASS,uniform(.9,1.7))]);
      u+=ww+uniform(.35,1);
    }
    if(rnd()<.6&&d-inset>1.3){const u=uniform(.3,Math.max(.31,d-inset-1));right.push([u,1,u+.6,1.9,mul(GLASS,uniform(.9,1.5))])}
    if(neighbours[i].length){   // a doorway and a landing: only on a room that links
      const u=uniform(.1,Math.max(.11,fw-.9));
      for(let k=front.length-1;k>=0;k--){const q=front[k];if(!(q[2]<u-.08||q[0]>u+.88||q[1]>2.2))front.splice(k,1)}
      front.push([u,.05,u+.78,1.95,mul(hex('192822'),1.1)]);doors.set(i,[xa+u+.39,ya-.45,z0]);
      box(xa+u-.2,ya-.9,z0-.12,xa+u+.98,ya,z0,mul(IRON,1.2),mul(IRON,1.75),null,null,0);
    }
    box(xa,ya,z0,x1,y1,z1,wall,mul(wall,uniform(.62,.8)),front,right);
    if(room.low>-50&&z0-room.low>1.3&&z0-room.low<5.5&&rnd()<.8&&w>1)   // posts under an overhang
      for(const px of [xa+.1,x1-.3])box(px,ya+.05,room.low,px+.16,ya+.21,z0,mul(IRON,1.15),null,null,null,0);
    if(rnd()<.2&&fw>2.2){   // a balcony
      const u=uniform(.2,fw-1.9),bw=uniform(1.3,1.8),c=mul(IRON,uniform(1.2,1.8)),rail=[[0,.5,bw,.55,null]];
      for(let q=.08;q<bw;q+=.2)rail.push([q,0,q+.09,.5,null]);
      box(xa+u,ya-.5,z0+.75,xa+u+bw,ya,z0+.85,c,mul(c,1.3),null,null,0);
      quad([xa+u,ya-.5,z0+.85],[bw,0,0],[0,0,.55],[0,-1,0],c,rail,1,0);
    }
    if(rnd()<.3&&fw>1.4){   // an awning
      const u=uniform(0,.5),aw=uniform(1,Math.min(2.6,fw)),c=rnd()<.6?mul(pick(WALL),.7):mul(pick(DEEP),1.2),dp=uniform(.5,.9);
      quad([xa+u,ya,z0+2.05],[aw,0,0],[0,-dp,-.28],[0,-.42,.9],c);
    }
    if(rnd()<.3){const u=uniform(.05,Math.max(.06,fw-.2)),len=uniform(2,9);box(xa+u,ya-.11,z1-len,xa+u+.11,ya,z1+.3,mul(IRON,uniform(1.1,1.7)),null,null,null,0)}
    if(Math.abs(hm[at(Math.min(GX-1,x0+(w>>1)),Math.min(GY-1,y0+(d>>1)))]-z1)<1e-3&&w>1)exposed.push(i);
  });
  for(const i of exposed){   // what stands on an open roof
    source=rng(seed*7919+i*40503+13);owner=i;
    const {x:x0,y:y0,z,w,d,h}=rooms[i],z1=z+h,t=rnd();
    if(rnd()<.16){
      const px=x0+uniform(.1,w-.2),py=y0+uniform(.1,d-.2),len=uniform(1.6,5.5);box(px,py,z1,px+.09,py+.09,z1+len,mul(IRON,1.2),null,null,null,0);
      if(rnd()<.5)box(px-uniform(.5,1.4),py,z1+len*.8,px+uniform(.5,1.4),py+.07,z1+len*.8+.07,mul(IRON,1.2),null,null,null,0);
    }
    if(t<.38){   // a lean-to roof, sometimes a gable
      const rise=uniform(.45,1),c=rnd()<.7?mul(pick(DEEP),uniform(.95,1.35)):mul(pick(WALL),.7);
      if(rnd()<.45&&d>=2){
        for(const [sign,ys] of [[1,y0-.3],[-1,y0+d+.3]]){
          const len=Math.hypot(rise,d/2+.3);
          quad([x0-.2,ys,z1+.02],[w+.35,0,0],[0,sign*(d/2+.3),rise],[0,-sign*rise/len,(d/2+.3)/len],sign>0?c:mul(c,.8),null,sign>0?3:2,0);
        }
        quad([x0+w+.02,y0,z1],[0,d,0],[0,0,rise*.5],[1,0,0],mul(c,.75),null,1,0);
      }else{
        const len=Math.hypot(rise,d+.5);
        quad([x0-.2,y0-.35,z1+.05],[w+.3,0,0],[0,d+.5,rise],[0,-rise/len,(d+.5)/len],c);
        quad([x0-.2,y0+d+.15,z1],[w+.3,0,0],[0,0,rise+.05],[0,-1,0],mul(c,.7),null,2,0);
        quad([x0+w+.02,y0,z1],[0,d,0],[0,0,rise*.55],[1,0,0],mul(c,.7),null,1,0);
      }
    }else if(t<.5){   // a water tank
      const s=uniform(.7,1.1),px=x0+uniform(.1,Math.max(.11,w-s-.1)),py=y0+uniform(.1,Math.max(.11,d-s-.1));
      for(const [a,b] of [[0,0],[s-.1,0],[0,s-.1],[s-.1,s-.1]])box(px+a,py+b,z1,px+a+.1,py+b+.1,z1+.5,IRON,null,null,null,0);
      box(px,py,z1+.5,px+s,py+s,z1+.5+s*.9,mul(hex('84977B'),uniform(.8,1.05)),null,null,null,.25);
    }else if(t<.64&&w>=2&&d>=2){   // a stair head
      const px=x0+uniform(0,w-1.2),py=y0+uniform(.3,Math.max(.31,d-1.2));
      box(px,py,z1,px+1.2,py+1.1,z1+uniform(1.5,2.1),mul(pick(WALL),.85),null,[[.25,.1,.9,1.5,mul(GLASS,1.3)]],null);
    }else{   // a parapet
      box(x0,y0,z1,x0+w,y0+d,z1+.22,mul(pick(WALL),.72));
      box(x0+.12,y0+.12,z1+.05,x0+w-.12,y0+d-.12,z1+.24,mul(rnd()<.4?MOSS:hex('718B73'),uniform(.75,1)),null,null,null,0);
    }
  }
  owner=-1;
  // Outside stairs and walkways: one for each pair of linked pages, over the roofs between them.
  const view=[-Math.sin(CAMERA.azimuth)*Math.cos(CAMERA.elevation),Math.cos(CAMERA.azimuth)*Math.cos(CAMERA.elevation)];
  let stairs=0;
  function flight(pa,pb,c){
    const dz=pb[2]-pa[2],dh=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]),n=Math.max(1,Math.floor(Math.max(dz/.26,dh/.5)));
    const st=[(pb[0]-pa[0])/n,(pb[1]-pa[1])/n,dz/n],len=Math.hypot(st[0],st[1]);if(len<1e-3)return;
    const ux=st[0]/len,uy=st[1]/len,wide=.4;let ns=[uy,-ux,0],side=1;
    if(ns[0]*view[0]+ns[1]*view[1]>0){ns=[-uy,ux,0];side=-1}
    for(let k=0;k<n;k++){
      const px=pa[0]+st[0]*k,py=pa[1]+st[1]*k,z=pa[2]+st[2]*(k+1);
      quad([px-uy*wide,py+ux*wide,z],[st[0]*1.12,st[1]*1.12,0],[2*uy*wide,-2*ux*wide,0],[0,0,1],mul(c,1.5));
      quad([px+side*uy*wide,py-side*ux*wide,z-.42],[st[0]*1.12,st[1]*1.12,0],[0,0,.42],ns,c);
    }
    quad([pa[0]+side*uy*wide,pa[1]-side*ux*wide,pa[2]+.3],[pb[0]-pa[0],pb[1]-pa[1],dz],[0,0,.62],ns,mul(c,1.2),null,1,0);
  }
  for(const [a,b] of edges){
    let pa=doors.get(a),pb=doors.get(b);if(!pa||!pb)continue;
    if(pa[2]>pb[2])[pa,pb]=[pb,pa];
    const dh=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]);if(dh>15)continue;
    stairs++;source=rng(seed*7919+a*100003+b);
    const c=mul(rnd()<.7?hex('46614C'):hex('637B63'),uniform(.8,1.1)),m=Math.max(2,Math.floor(dh/.6)),points=[];
    for(let k=0;k<=m;k++){
      const q=[pa[0]+(pb[0]-pa[0])*k/m,pa[1]+(pb[1]-pa[1])*k/m,pa[2]+(pb[2]-pa[2])*k/m];
      if(k>0&&k<m){const v=hm[at(clamp(Math.floor(q[0]),0,GX-1),clamp(Math.floor(q[1]),0,GY-1))];if(v>-50&&v>q[2])q[2]=v}
      points.push(q);
    }
    for(let k=1;k<m;k++)points[k][2]=Math.min(points[k][2],Math.max(points[k-1][2],points[k+1][2]));   // drop a one-step bump
    for(let k=0;k<m;k++)flight(points[k],points[k+1],c);
  }
  return {quads,rooms:rooms.filter(Boolean).length,linked:doors.size,stairs,pages:pages.length,ids:pages.map(p=>p.id)};
}

// ---- The islands ----------------------------------------------------------------------
// The town is not one: the map (地図) already holds several islands, each a group of topics.
// Each stands off at the distance that the time since its own last page gives. The pages the
// map does not hold stand on small rocks, one for the pages of each day.
const DAY=24*HOUR,JST=9*HOUR;
export const dayOf=ms=>Math.floor((ms+JST)/DAY);            // the day, in Japan, that a time falls on
export const dayEnd=day=>(day+1)*DAY-JST;                    // the last moment of that day
export function dayText(day){const d=new Date(day*DAY);return (d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日'}
export function islandGrid(count){
  const f=clamp(Math.sqrt(Math.max(0,count)/1400)*1.25,.2,1);
  return {x:Math.round(GRID.x*f),y:Math.round(GRID.y*f)};
}
// books, landscape as for buildTown. Returns [{key,kind,name,books,bearing,grid,seed}]:
// kind 'map' (an island of the map, named as the map names it), 'day' (a small rock: the pages
// of one day that the map does not hold) or 'all' (no map could be read: the one town).
// bearing, -1 to 1, is where it lies along the horizon: map islands that share more pages lie
// nearer each other; where a small rock lies is scenery.
export function offingIslands(books,landscape){
  const list=(Array.isArray(books)?books:[]).filter(b=>typeof b?.id==='string'&&Number(b.created)>0)
    .map(b=>({...b,created:Number(b.created)})).sort((a,b)=>a.created-b.created);
  if(!list.length)return [];
  const tags=Array.isArray(landscape?.tags)?landscape.tags:[],mapped=Array.isArray(landscape?.pages)?landscape.pages:[];
  const islands=[],held=new Set();
  for(const group of Array.isArray(landscape?.groups)?landscape.groups:[]){
    const topics=(Array.isArray(group)?group:[]).map(t=>tags[t]).filter(Boolean),ids=new Set();
    for(const tag of topics)for(const i of Array.isArray(tag.ids)?tag.ids:[]){const id=mapped[i]?.id;if(typeof id==='string')ids.add(id)}
    const own=list.filter(b=>ids.has(b.id));
    if(!own.length)continue;
    for(const b of own)held.add(b.id);
    islands.push({key:'map:'+String(topics[0].key??topics[0].name),kind:'map',name:String(topics[0].name??''),books:own,ids:new Set(own.map(b=>b.id))});
  }
  if(!islands.length)return [{key:'all',kind:'all',name:'',books:list,bearing:0,grid:{...GRID},seed:3}];
  // Along the horizon: a chain in which the islands that share most stand side by side, and the gaps are uneven.
  const share=(a,b)=>{let n=0;for(const id of a.ids)if(b.ids.has(id))n++;return n/Math.sqrt(a.books.length*b.books.length)};
  let chain=[islands.reduce((m,x)=>x.books.length>m.books.length?x:m)],rest=islands.filter(x=>x!==chain[0]);
  while(rest.length){
    let best=null;
    for(const x of rest){const l=share(chain[0],x),r=share(chain[chain.length-1],x),v=Math.max(l,r);if(!best||v>best.v)best={x,v,left:l>r}}
    if(best.left)chain.unshift(best.x);else chain.push(best.x);
    rest=rest.filter(x=>x!==best.x);
  }
  const gaps=chain.slice(1).map((x,k)=>share(chain[k],x)),most=Math.max(1e-9,...gaps);let at=0;
  chain[0].bearing=0;gaps.forEach((v,k)=>{at+=.5+1.1*(1-v/most);chain[k+1].bearing=at});
  for(const x of chain)x.bearing=at?(x.bearing/at*2-1):0;
  const days=new Map();
  for(const b of list)if(!held.has(b.id)){const day=dayOf(b.created*1000);if(!days.has(day))days.set(day,[]);days.get(day).push(b)}
  const rocks=[...days].sort((a,b)=>a[0]-b[0]).map(([day,own])=>({key:'day:'+day,kind:'day',day,name:dayText(day)+'の小島',books:own,bearing:rng(day*9973+5)()*2.3-1.15}));
  return [...chain,...rocks].map((x,i)=>{const {ids,...island}=x;return {...island,grid:islandGrid(x.books.length),seed:3+i}});
}
// The neighbouring islands of the map (side by side along the horizon) that hold pages in
// common: [{a,b,shared}], a and b the islands' keys, shared the times in milliseconds at which
// the pages that stand on both were written, oldest first.
export function offingLinks(islands){
  const map=(Array.isArray(islands)?islands:[]).filter(x=>x.kind==='map').sort((p,q)=>p.bearing-q.bearing),out=[];
  for(let k=1;k<map.length;k++){
    const ids=new Set(map[k-1].books.map(b=>b.id)),shared=map[k].books.filter(b=>ids.has(b.id)).map(b=>b.created*1000).sort((p,q)=>p-q);
    if(shared.length)out.push({a:map[k-1].key,b:map[k].key,shared});
  }
  return out;
}
// How many pages the two islands of a link held in common at a time, and how many rocks of
// the reef between them that makes: one for a single page, more as the pages grow, seven at most.
export function linkAt(link,at){let n=0;for(const t of link.shared){if(t>at)break;n++}return n}
export const reefRocks=shared=>shared>0?clamp(Math.round(Math.sqrt(shared)*.8),1,7):0;
// How far out an island can be drawn at all: where it comes from when its first page is written.
export const OFF=2.4;
// `deep` is how far out it lies on the water: `far` not stopped at ten days, so that islands
// long unwritten lie at different depths behind each other instead of in one row.
// The island at a time: how many of its pages were written by then, and how far it lies.
// null when none was: the island is not there yet. `over` is how far past the horizon it has
// gone: nothing until ten days, then more with each day, to 1 at forty days. An island past
// the horizon stands lower behind it, as a far shore does, and is never wholly gone.
export function islandAt(island,at){
  let count=0,last=null;
  for(const b of island.books){if(b.created*1000>at)break;count++;last=b.created*1000}
  if(!count)return null;
  const hours=Math.max(0,(at-last)/HOUR);
  return {count,last,hours,far:offingFar(hours),deep:Math.min(OFF,Math.pow(hours/FAR_HOURS,.4)),over:clamp((hours-FAR_HOURS)/(FAR_HOURS*3),0,1)};
}
// The days the band of time runs over: from the first page's day to today.
export function offingDays(books,now){
  let first=null;
  for(const b of Array.isArray(books)?books:[]){const t=Number(b?.created)*1000;if(Number.isFinite(t)&&t>0&&(first===null||t<first))first=t}
  if(first===null)return [];
  const from=dayOf(first),to=Math.max(from,dayOf(now)),born=new Array(to-from+1).fill(0);
  for(const b of books){const t=Number(b?.created)*1000;if(Number.isFinite(t)&&t>0){const k=dayOf(t)-from;if(k>=0&&k<born.length)born[k]++}}
  return born.map((count,k)=>({day:from+k,count}));
}
// The sentence of the head. states: [{island,state}] of the islands that are there; chosen: the
// island the reader has come to, or null; day: the day looked back to, or null for now.
export function offingText(states,chosen,day){
  const lead=day===null||day===undefined?'':dayText(day)+'の終わり。';
  if(!states.length)return lead+(lead?'まだ何も書かれていません。':'書いた記録がありません。');
  const named=x=>x.island.kind==='all'?'':'「'+x.island.name+'」';
  const here=chosen&&states.find(x=>x.island===chosen);
  if(here)return lead+(named(here)||'街')+'。最後に書いてから '+agoText(here.state.hours)+'。'+here.state.count+'ページ。';
  const near=states.reduce((m,x)=>x.state.hours<m.state.hours?x:m);
  if(near.island.kind==='all')return lead+sinceText(near.state.hours);
  return lead+'いちばん近いのは'+named(near)+'。最後に書いてから '+agoText(near.state.hours)+'。';
}
