// 断面 (prototype): the ground cut open (DESIGN.md, 断面). A shaft is a map topic — a word that is
// used again and again while the pages change. A box is a page, set beside the shaft of its word.
// Pure: the same input gives the same section, and nothing here touches the document.

export const DAY=86400,LIGHT_DAYS=3,CLOSE_DAYS=7;
export const FRAME=Object.freeze({W:1440,H:900,ground:104});
// Days are counted in Japan time, where the pages are written.
export const dayOf=seconds=>Math.floor((seconds+9*3600)/DAY);
// Titles and links are compared as Cosense does: case, spaces and underscores do not count.
export const linkKey=text=>String(text).replace(/[\s_]/g,'').toLowerCase();

export function rng(seed){
  let a=seed>>>0;
  return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
}
const between=(r,a,b)=>a+(b-a)*r();
const pick=(r,list)=>list[Math.floor(r()*list.length)];

// The words: one for each map topic, with the days on which a page that carries it was written.
export function sectionWords(landscape,created){
  const pages=Array.isArray(landscape?.pages)?landscape.pages:[],tags=Array.isArray(landscape?.tags)?landscape.tags:[];
  return tags.map((tag,i)=>{
    const ids=[...new Set((tag.ids??[]).filter(j=>Number.isInteger(j)&&j>=0&&j<pages.length))];
    const times=ids.map(j=>created[j]).filter(t=>t>0).sort((a,b)=>a-b),perDay=new Map();
    for(const t of times)perDay.set(dayOf(t),(perDay.get(dayOf(t))??0)+1);
    return {i,name:String(tag.name??''),ids,times,perDay,days:perDay.size};
  });
}
// How open a shaft's mouth is: full on the day the word was last used, shut seven days later.
export function openness(word,now){
  let last=-Infinity;
  for(const t of word.times)if(t<=now)last=t;
  return last===-Infinity?0:Math.max(0,1-(now-last)/(CLOSE_DAYS*DAY));
}
export const liveWords=(words,now)=>words.filter(word=>word.times.some(t=>t<=now&&t>now-LIGHT_DAYS*DAY)).length;

// landscape: the map snapshot. books: the shelf (creation times). railway: links, for the places
// of pages that are linked to and not yet written. facts: update times (strata), or null.
export function sectionModel(landscape,books,railway,facts){
  const {W,H,ground}=FRAME;
  const pages=Array.isArray(landscape?.pages)?landscape.pages:[];
  const made=new Map((Array.isArray(books)?books:[]).map(book=>[book.id,Number(book.created)||0]));
  const created=pages.map(page=>made.get(page.id)??0);
  const stamps=created.filter(t=>t>0),first=stamps.length?Math.min(...stamps):0,last=stamps.length?Math.max(...stamps):0;
  const words=sectionWords(landscape,created);
  const wordsOf=pages.map(()=>[]);
  for(const word of words)for(const j of word.ids)wordsOf[j].push(word.i);
  const rank=[...words].sort((a,b)=>b.days-a.days||b.ids.length-a.ids.length||a.i-b.i),big=rank.slice(0,4).map(word=>word.i);
  const most=Math.max(1,rank[0]?.days??1);
  const titles=new Set(),unwritten=new Map(),updated=new Map();
  if(Array.isArray(railway)){
    for(const page of railway)titles.add(linkKey(page.title));
    for(const page of railway)unwritten.set(page.id,new Set((page.links??[]).map(linkKey).filter(key=>!titles.has(key))).size);
  }
  if(facts&&typeof facts==='object')for(const [id,row] of Object.entries(facts))if(Array.isArray(row)&&row[0]>0)updated.set(id,row[0]);

  // The ground line, in uneven steps.
  const r5=rng(3),surface=[];
  for(let x=-40;x<W+40;){const w=between(r5,50,190);surface.push([x,x+w,ground+between(r5,-7,9)]);x+=w}
  const surfaceAt=x=>(surface.find(([a,b])=>a<=x&&x<b)??[0,0,ground])[2];

  // Shafts. Width and depth are the number of days the word was used; the four most used go deep.
  const r=rng(11),slot=new Map([.41,.66,.17,.88].slice(0,big.length).map((v,n)=>[big[n],v])),taken=[...slot.values()].map(v=>v*W);
  const bigX=[...taken];
  for(const word of rank.slice(4)){
    let x=0;
    for(let n=0;n<400;n++){
      x=between(r,.02,.98)*W;const w=3+Math.pow(word.days/most,2.2)*60;
      if(taken.every(o=>Math.abs(x-o)>(bigX.includes(o)?62:20)+w/2))break;
    }
    slot.set(word.i,x/W);taken.push(x);
  }
  const wells=words.map(word=>{
    const ratio=word.days/most,isBig=big.includes(word.i),cx=slot.get(word.i)*W;
    const w=(3+Math.pow(ratio,2.2)*60)*(isBig?1.15:between(r,.8,1.5)),y0=surfaceAt(cx);
    const depth=isBig?(.66+.26*(ratio-.85)/.15)*H*between(r,.93,1):18+ratio*ratio*330*between(r,.6,1.25);
    const r4=rng(word.i*17+3),ph=Array.from({length:5},()=>between(r4,0,6.3)),la=[between(r4,120,230),between(r4,60,110),between(r4,80,170)];
    const well={word,big:isBig,cx,w,y0,y1:Math.max(y0+12,Math.min(y0+depth,H-16)),A:Math.min(w*.25,12)+3,ph,la,seg:[]};
    const centre=y=>cx+well.A*(Math.sin(y/la[0]+ph[0])*.7+Math.sin(y/la[1]+ph[1])*.3)*Math.min(1,(y-y0)/60);
    const half=y=>Math.max(1.5,w/2*(1+.24*Math.sin(y/la[2]+ph[2])+.1*Math.sin(y/37+ph[3])));
    // The wall steps in and out floor by floor.
    const r6=rng(word.i*7+2);let jl=0,jr=0;
    for(let y=y0;y<well.y1;){
      const length=between(r6,11,34),ym=y+length/2,j=Math.min(5,w*.14);
      if(y>y0+8){jl=between(r6,-j,j);jr=between(r6,-j,j)}
      well.seg.push([y,centre(ym)-half(ym)+jl,centre(ym)+half(ym)+jr]);y+=length;
    }
    return well;
  });
  const segAt=(well,y)=>{
    const s=well.seg;let lo=0,hi=s.length-1;
    while(lo<hi){const mid=(lo+hi+1)>>1;if(s[mid][0]<=y)lo=mid;else hi=mid-1}
    return s[lo];
  };
  const centreAt=(well,y)=>{const g=segAt(well,y);return (g[1]+g[2])/2},halfAt=(well,y)=>{const g=segAt(well,y);return (g[2]-g[1])/2};

  // What is taken: the shafts, the sky, and every box once it is set.
  const GH=H+40,grid=new Uint8Array(W*GH);
  const mark=(x0,y0,x1,y1)=>{
    x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));x1=Math.min(W,Math.floor(x1)+2);y1=Math.min(GH,Math.floor(y1)+2);
    for(let y=y0;y<y1;y++)grid.fill(1,y*W+x0,y*W+Math.max(x0,x1));
  };
  for(const well of wells)for(let y=Math.floor(well.y0);y<=well.y1;y++){
    const g=segAt(well,y),a=Math.max(0,Math.floor(g[1]-2.5)),b=Math.min(W,Math.ceil(g[2]+2.5));
    if(y>=0&&y<GH&&b>a)grid.fill(1,y*W+a,y*W+b);
  }
  for(const [a,b,y] of surface)mark(a,0,b-2,y+5-2);
  const free=(x0,y0,x1,y1)=>{
    x0=Math.floor(x0);y0=Math.floor(y0);x1=Math.floor(x1)+1;y1=Math.floor(y1)+1;
    if(x1<0||y0<6||x0>=W||y1>GH-20)return false;
    x0=Math.max(0,x0);x1=Math.min(W,x1);y1=Math.min(GH,y1);
    if(grid[y0*W+x0]||grid[y0*W+x1-1]||grid[(y1-1)*W+x0]||grid[(y1-1)*W+x1-1]||grid[((y0+y1)>>1)*W+((x0+x1)>>1)])return false;
    for(let y=y0;y<y1;y++)for(let x=x0,row=y*W;x<x1;x++)if(grid[row+x])return false;
    return true;
  };
  const spiral=[];
  for(let dx=-90;dx<=90;dx++)for(let dy=-90;dy<=90;dy++)spiral.push([dx,dy]);
  spiral.sort((a,b)=>(a[0]*a[0]+a[1]*a[1]*.35)-(b[0]*b[0]+b[1]*b[1]*.35)||a[0]-b[0]||a[1]-b[1]);
  const SIZES=[[15,10],[18,11],[22,12],[26,12],[20,15],[30,14],[16,22],[24,24],[38,17],[46,28],[34,12],[13,13]],STEP=2.2;

  // A box for every page that carries a word, beside the shaft of the word it has used on most days.
  const rooms=[],holes=[],r2=rng(5),byWord=new Map(wells.map(well=>[well.word.i,well]));
  const order=pages.map((_,j)=>j).filter(j=>wordsOf[j].length).sort((a,b)=>(a*7919)%1009-(b*7919)%1009||a-b);
  for(const j of order){
    const own=[...wordsOf[j]].sort((a,b)=>words[b].days-words[a].days||a-b),well=byWord.get(own[0]);
    const h=(Math.imul(j,2654435761)>>>0)%1000/1000;
    const side=own.length>1?(byWord.get(own[1]).cx>well.cx?1:-1):h>.5?1:-1;
    const dist=well.big?Math.min(-Math.log(1-r())*42,150):between(r,0,12);
    const scale=Math.max(.45,1-dist/230)*(well.big?1:.8);
    const size=SIZES[Math.floor(h*997)%SIZES.length],cw=size[0]*scale,ch=size[1]*scale;
    const gy=between(r,well.y0+16,well.y1+10),gx=centreAt(well,gy)+side*(halfAt(well,gy)+3+dist+cw/2);
    for(const [dx,dy] of spiral){
      const x0=gx-cw/2+dx*STEP*side,y1=Math.round((gy+ch/2+dy*STEP)/STEP)*STEP;
      if(!free(x0,y1-ch,x0+cw,y1))continue;
      mark(x0,y1-ch,x0+cw-.6,y1-.6);
      const ym=y1-ch/2,gap=Math.max(0,Math.abs(x0+cw/2-centreAt(well,ym))-halfAt(well,ym)-cw/2);
      rooms.push({x0,y0:y1-ch,x1:x0+cw,y1,page:j,far:Math.min(1,gap/210),word:own[0]});
      // The pages it links to that nobody has written yet: empty places right beside it.
      for(let n=Math.min(2,unwritten.get(pages[j].id)??0);n>0;n--){
        const ew=pick(r2,[9,11,13])*scale,eh=Math.min(ch,pick(r2,[7,8,9])*scale);
        for(const [ex,ey] of [[x0+cw+1.2,y1-eh],[x0-ew-1.2,y1-eh],[x0,y1+1.4],[x0+cw-ew,y1-ch-eh-1.4],[x0+cw+1.2,y1-ch],[x0-ew-1.2,y1-ch]]){
          if(!free(ex,ey,ex+ew,ey+eh))continue;
          mark(ex,ey,ex+ew-.6,ey+eh-.6);holes.push({x0:ex,y0:ey,x1:ex+ew,y1:ey+eh,page:j});break;
        }
      }
      break;
    }
  }
  // Pages that carry no word: unlit rooms, in the gaps of the boxes near the shafts.
  const loose=[];
  if(rooms.length){
    const weight=rooms.map(room=>Math.pow(1-room.far,2)*(byWord.get(room.word).big?3:1)+.03);
    let sum=0;const steps=weight.map(w=>sum+=w);
    for(let j=0;j<pages.length;j++){
      if(wordsOf[j].length)continue;
      const at=r()*sum;let lo=0,hi=steps.length-1;
      while(lo<hi){const mid=(lo+hi)>>1;if(steps[mid]<at)lo=mid+1;else hi=mid}
      const anchor=rooms[lo],cw=pick(r,[9,11,13,16,19]),ch=pick(r,[6,8,10,12]);
      const gx=(anchor.x0+anchor.x1)/2+between(r,-10,10),gy=anchor.y1+between(r,-6,14);
      for(let n=0;n<7000&&n<spiral.length;n++){
        const x0=gx+spiral[n][0]*STEP,y0=Math.round((gy+spiral[n][1]*STEP)/STEP)*STEP-ch;
        if(y0<=ground+14||!free(x0,y0,x0+cw,y0+ch))continue;
        mark(x0,y0,x0+cw-.6,y0+ch-.6);loose.push({x0,y0,x1:x0+cw,y1:y0+ch,page:j});break;
      }
    }
  }
  // The rooms that open onto a shaft show their backs in its wall.
  for(const well of wells)well.backs=[];
  for(const room of rooms){
    const well=byWord.get(room.word),ym=(room.y0+room.y1)/2;
    if(well.y0+6<ym&&ym<well.y1-4){const gap=room.x0-segAt(well,ym)[2];if(gap>=0&&gap<9)well.backs.push(room)}
  }
  let newest=-1;
  rooms.forEach((room,n)=>{if(created[room.page]>0&&(newest<0||created[room.page]>created[rooms[newest].page]))newest=n});
  const inbound=new Map();
  if(Array.isArray(railway))for(const page of railway)for(const key of new Set((page.links??[]).map(linkKey)))inbound.set(key,(inbound.get(key)??0)+1);
  return {frame:FRAME,pages,created,updated,words,wells,rooms,holes,loose,surface,newest,first,last,big,inbound,segAt,centreAt};
}
// Where to stand near a shaft: the shaft alone at one edge of the view, and as much of the view as
// can be filled with rooms. vw and vh are the size of the near view in the units of the frame.
// must: a room that has to be in the view together with the middle of its shaft (the box that comes down).
export function nearPoint(model,well,vw,vh,must=null){
  const {W,H}=FRAME,all=[...model.rooms.map(room=>[room,room.word===well.word.i?1.2:1]),...model.loose.map(room=>[room,.6])];
  let best=null;
  for(let y=Math.max(well.y0+vh*.42,vh/2);y<=Math.max(well.y0+vh*.42,Math.min(well.y1,H)-vh*.3);y+=6)for(const side of [1,-1]){
    const s=model.segAt(well,Math.min(y,well.y1-1)),shown=Math.min(s[2]-s[1]+6,vw*(vw<vh?.34:.22));
    const x0=Math.max(0,Math.min(W-vw,side>0?s[2]+3-shown:s[1]-3+shown-vw)),x1=x0+vw,y0=y-vh/2,y1=y+vh/2;
    if(must&&!(must.x0>=x0+2&&must.x1<=x1-2&&must.y0>=y0+vh*.12&&must.y1<=y1-vh*.12&&(s[1]+s[2])/2>x0+4&&(s[1]+s[2])/2<x1-4))continue;
    let score=0;
    for(const [room,weight] of all){
      const w=Math.min(room.x1,x1)-Math.max(room.x0,x0),h=Math.min(room.y1,y1)-Math.max(room.y0,y0);
      if(w>0&&h>0)score+=w*h*weight;
    }
    for(const other of model.wells){
      if(other===well||other.y1<y0||other.y0>y1)continue;
      const o=model.segAt(other,Math.max(other.y0,Math.min(y,other.y1-1))),w=Math.min(o[2],x1)-Math.max(o[1],x0);
      if(w>0)score-=1.5*w*(Math.min(other.y1,y1)-Math.max(other.y0,y0));
    }
    if(!best||score>best.score)best={x:x0+vw/2,y,score};
  }
  return best?{x:best.x,y:best.y}:must?{x:Math.max(vw/2,Math.min(W-vw/2,((must.x0+must.x1)/2+model.centreAt(well,must.y0))/2)),y:(must.y0+must.y1)/2}:{x:well.cx,y:(well.y0+well.y1)/2};
}
// A page was mended when it was changed on a later day than the day it was written.
export function mended(model,j,now){
  const at=model.updated.get(model.pages[j].id);
  return at>0&&at<=now&&dayOf(at)>dayOf(model.created[j]);
}
// The first lines of a page, without the marks of the notation.
export const firstWords=page=>String(page?.excerpt??'').replace(/^[\s\[\]*#>・\-]+/,'').trim();
// The view: s=1 is the whole section, s=0 is beside a point (near). The scale changes evenly in its
// logarithm, and the near point moves to the middle of the screen in a straight line.
export function camera(s,near,far={x:FRAME.W/2,y:FRAME.H/2},zoom=6.5){
  const z=Math.exp(Math.log(zoom)*(1-s)),w=(1-1/z)/(1-1/zoom);
  return {z,cx:far.x+(near.x-far.x)*w,cy:far.y+(near.y-far.y)*w};
}
// Cosense serves a small copy of a stored picture; other hosts are asked for the picture itself.
export const smallPicture=url=>/^https:\/\/scrapbox\.io\/files\/[^?#]+$/.test(url)?url+'?type=thumbnail':url;
export function ageWords(seconds){
  const days=Math.floor(seconds/DAY);
  return days<=0?'きょう':days===1?'きのう':days+'日前';
}
