// 相転 (#phase), the model: pure, without chance and without the clock.
// A page is a flake and a link joins two flakes. Nothing about a page changes from day to day;
// what changes is how far light can travel. An island is a set of pages joined by links; a ring is
// a set that stays joined when any one page is taken out. Two days are found in the record, not
// chosen: the day the largest island grew the most (light crosses), and after it the day the
// largest ring grew the most (light stays and goes round).
export const PHASE_SPEC=Object.freeze({
  island:5,          // an island of fewer pages is not given light: it is left as dark flakes
  strait:2.7,        // the gap between two islands, where linked flakes sit 1 apart
  front:0.012,       // the front reaches d steps away after front × d² seconds (fast, then creeping)
  rise:0.14,fall:1.0,wet:0.13,   // a flash rises, falls to 1/e, and leaves this much behind
  rest:3.2           // the quiet after a wave has reached the far shore, before the next leaves
});
export const norm=title=>String(title??'').toLowerCase().replace(/[\s_]+/g,'');
const DAY=86400,JST=9*3600;
export const dayOf=seconds=>Math.floor((Number(seconds)+JST)/DAY);
export function dayLabel(day){
  const date=new Date(day*DAY*1000);
  return (date.getUTCMonth()+1)+'月'+date.getUTCDate()+'日';
}
// A number in [0,1) that depends only on the text: the same page always gets the same one.
export function hash01(text){
  let h=2166136261;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}
  h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;h=Math.imul(h,3266489909);h^=h>>>16;
  return (h>>>0)/4294967296;
}
function random(seed){
  let a=seed>>>0;
  return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}

// The pages that have a link, oldest first, and each link with the day it came to be: the day
// the later of its two pages was made.
export function phaseIndex(railway,shelf){
  const made=new Map((shelf??[]).map(book=>[book.id,Number(book.created)]));
  const all=(railway??[]).filter(page=>Number.isFinite(made.get(page.id)));
  const byKey=new Map();
  for(const page of all){const key=norm(page.title);if(key&&!byKey.has(key))byKey.set(key,page.id)}
  const pairs=new Map();
  for(const page of all)for(const title of page.links??[]){
    const other=byKey.get(norm(title));
    if(!other||other===page.id)continue;
    const key=page.id<other?page.id+' '+other:other+' '+page.id;
    if(!pairs.has(key))pairs.set(key,page.id<other?[page.id,other]:[other,page.id]);
  }
  const linked=new Set([...pairs.values()].flat());
  const pages=all.filter(page=>linked.has(page.id)).map(page=>({id:page.id,title:page.title,created:made.get(page.id)}))
    .sort((a,b)=>a.created-b.created||(a.id<b.id?-1:1));
  const at=new Map(pages.map((page,i)=>[page.id,i]));
  pages.forEach(page=>{page.day=dayOf(page.created)});
  const links=[...pairs.values()].map(([a,b])=>{const i=at.get(a),j=at.get(b);return {a:Math.min(i,j),b:Math.max(i,j),day:pages[Math.max(i,j)].day}})
    .sort((p,q)=>p.day-q.day||p.a-q.a||p.b-q.b);
  const first=links.length?links[0].day:0,last=pages.length?pages[pages.length-1].day:0;
  return {pages,links,first,last,total:all.length};
}

// Neighbours on one day, each list in page order.
export function graphOn(index,day){
  const near=index.pages.map(()=>[]);
  for(const link of index.links){if(link.day>day)break;near[link.a].push(link.b);near[link.b].push(link.a)}
  near.forEach(list=>list.sort((a,b)=>a-b));
  return near;
}
// Islands, largest first; `of` gives each page its island, -1 where it has no link yet.
export function islands(near,skip=-1){
  const of=new Int32Array(near.length).fill(-1),list=[];
  for(let s=0;s<near.length;s++){
    if(of[s]>=0||s===skip||!near[s].length)continue;
    const members=[s];of[s]=list.length;
    for(let k=0;k<members.length;k++)for(const y of near[members[k]])if(of[y]<0&&y!==skip){of[y]=list.length;members.push(y)}
    list.push(members);
  }
  const order=list.map((_,i)=>i).sort((p,q)=>list[q].length-list[p].length||list[p][0]-list[q][0]),place=new Int32Array(list.length);
  order.forEach((old,now)=>{place[old]=now});
  for(let i=0;i<of.length;i++)if(of[i]>=0)of[i]=place[of[i]];
  return {list:order.map(i=>list[i]),of};
}
// Steps from one page to every page it reaches, and the page each was reached from.
export function steps(near,source,skip=-1){
  const far=new Int32Array(near.length).fill(-1),from=new Int32Array(near.length).fill(-1),queue=[source];
  far[source]=0;let most=0;
  for(let k=0;k<queue.length;k++){
    const x=queue[k];
    for(const y of near[x])if(far[y]<0&&y!==skip){far[y]=far[x]+1;from[y]=x;most=far[y];queue.push(y)}
  }
  return {far,from,most,reached:queue.length};
}
// Rings: sets of three or more pages that stay joined when any one of them is taken out
// (biconnected components). `of` gives a page one ring it belongs to, -1 where it has none.
export function rings(near){
  const n=near.length,seen=new Int32Array(n).fill(-1),low=new Int32Array(n),of=new Int32Array(n).fill(-1),list=[],edges=[];
  let count=0;
  for(let root=0;root<n;root++){
    if(seen[root]>=0||!near[root].length)continue;
    // Depth first without recursion: a frame is [page, parent, next neighbour].
    const stack=[[root,-1,0]];seen[root]=low[root]=count++;
    while(stack.length){
      const frame=stack[stack.length-1],[u,parent]=frame;
      if(frame[2]<near[u].length){
        const v=near[u][frame[2]++];
        if(v===parent)continue;
        if(seen[v]<0){edges.push(u,v);seen[v]=low[v]=count++;stack.push([v,u,0])}
        else if(seen[v]<seen[u]){edges.push(u,v);low[u]=Math.min(low[u],seen[v])}
      }else{
        stack.pop();
        if(parent<0)continue;
        low[parent]=Math.min(low[parent],low[u]);
        if(low[u]>=seen[parent]){
          const members=new Set();
          for(;;){const b=edges.pop(),a=edges.pop();members.add(a);members.add(b);if(a===parent&&b===u)break}
          if(members.size>2)list.push([...members].sort((a,b)=>a-b));
        }
      }
    }
  }
  list.sort((p,q)=>q.length-p.length||p[0]-q[0]);
  // The largest ring a page is in names it.
  for(let k=list.length-1;k>=0;k--)for(const i of list[k])of[i]=k;
  return {list,of};
}

// One line of numbers for each day, and the two days found in them.
export function phaseDays(index){
  const days=[];
  for(let day=index.first;day<=index.last;day++){
    const near=graphOn(index,day),land=islands(near),ring=rings(near);
    days.push({day,pages:land.of.reduce((n,v)=>n+(v>=0?1:0),0),largest:land.list[0]?.length??0,ring:ring.list[0]?.length??0});
  }
  let crossing=-1,gain=0;
  for(let i=1;i<days.length;i++){const d=days[i].largest-days[i-1].largest;if(d>gain){gain=d;crossing=i}}
  let circling=-1;gain=0;
  for(let i=Math.max(1,crossing);i<days.length;i++){const d=days[i].ring-days[i-1].ring;if(d>gain){gain=d;circling=i}}
  return {days,crossing,circling};
}
// What the screen says under a day. The first day of each order says what happened on it.
export function sentence(found,i){
  const {crossing,circling}=found;
  if(circling>=0&&i>=circling)return i===circling?'輪ができて、光が消えずにめぐる。':'光は、輪の中を消えずにめぐる。';
  if(crossing>=0&&i>=crossing)return i===crossing?'一枚が書かれて、光が向こう岸へ渡る。':'光は、向こう岸まで渡る。';
  return '光は、島の岸で止まる。';
}

// Where the flakes lie. Places do not move from day to day. Linked flakes sit 1 apart; the
// islands of the day before the crossing are kept `strait` apart, so that a crossing is seen as
// one. First the links spread the pages out, then the branches are folded in until flakes touch.
// `turns` asks for the work in pieces: each call does some of it and returns true when done.
export function phaseLayout(index,found,{seed=5}={}){
  const m=index.pages.length,X=new Float64Array(m),Y=new Float64Array(m),fx=new Float64Array(m),fy=new Float64Array(m);
  const next=random(seed),normal=()=>Math.sqrt(-2*Math.log(1-next()))*Math.cos(2*Math.PI*next());
  for(let i=0;i<m;i++){X[i]=normal()*4;Y[i]=normal()*4}
  const E=index.links,before=found.crossing>0?found.days[found.crossing-1].day:index.last;
  const group=islands(graphOn(index,before)).of.slice(),final=graphOn(index,index.last);
  // A page written later joins the island of the oldest page it links to.
  // Pages that only link to one another form an island of their own.
  for(let again=true;again;){
    again=false;
    for(let i=0;i<m;i++)if(group[i]<0){const to=final[i].find(y=>group[y]>=0);if(to!==undefined){group[i]=group[to];again=true}}
  }
  const late=islands(final).of;
  for(let i=0;i<m;i++)if(group[i]<0)group[i]=-1-late[i];
  const SPREAD=260,FOLD=2600,total=SPREAD+FOLD,S=PHASE_SPEC.strait;
  let it=0,scaled=false;
  const springs=(length,k)=>{
    for(const {a,b} of E){
      const dx=X[a]-X[b],dy=Y[a]-Y[b],d=Math.hypot(dx,dy)+1e-3,f=(d-length)/d*k;
      fx[a]-=dx*f;fy[a]-=dy*f;fx[b]+=dx*f;fy[b]+=dy*f;
    }
  };
  function spread(){
    fx.fill(0);fy.fill(0);
    for(let i=0;i<m;i++)for(let j=i+1;j<m;j++){
      const dx=X[i]-X[j],dy=Y[i]-Y[j],d2=dx*dx+dy*dy+1e-6,f=.8/(d2*Math.sqrt(Math.sqrt(d2)));   // unit / d^1.5
      fx[i]+=dx*f;fy[i]+=dy*f;fx[j]-=dx*f;fy[j]-=dy*f;
    }
    springs(1,.6);
    const step=.5*(1-it/SPREAD)+.02;
    for(let i=0;i<m;i++){
      const gx=fx[i]-X[i]*.005,gy=fy[i]-Y[i]*.04,mag=Math.hypot(gx,gy)||1e-6,k=Math.min(mag,1)/mag*step;
      X[i]+=gx*k;Y[i]+=gy*k;
    }
  }
  // Only flakes near each other push. The near pairs are found again every few turns.
  let pairs=new Int32Array(0),count=0;
  function nearPairs(){
    const reach=(S+1.6)**2;count=0;
    for(let i=0;i<m;i++)for(let j=i+1;j<m;j++){
      const dx=X[i]-X[j],dy=Y[i]-Y[j];
      if(dx*dx+dy*dy<reach){
        if(count+2>pairs.length){const more=new Int32Array(Math.max(1024,pairs.length*2));more.set(pairs);pairs=more}
        pairs[count++]=i;pairs[count++]=j;
      }
    }
  }
  function fold(){
    const k=it-SPREAD;
    fx.fill(0);fy.fill(0);
    if(k%6===0)nearPairs();
    for(let n=0;n<count;n+=2){
      const i=pairs[n],j=pairs[n+1],dx=X[i]-X[j],dy=Y[i]-Y[j],d=Math.hypot(dx,dy)+1e-3,push=(group[i]===group[j]?1:S)-d;
      if(push<=0)continue;
      const f=push/d*.5;fx[i]+=dx*f;fy[i]+=dy*f;fx[j]-=dx*f;fy[j]-=dy*f;
    }
    springs(1,.35);
    const pull=.05*Math.max(.35,Math.min(1,3*(1-k/(FOLD*.62))));
    for(let i=0;i<m;i++){
      const gx=-X[i]*.27,gy=-Y[i],gm=Math.hypot(gx,gy)+1e-6,g=(pull+.03*Math.max(0,gm-14))/gm;
      X[i]+=Math.max(-.3,Math.min(.3,fx[i]+gx*g));Y[i]+=Math.max(-.3,Math.min(.3,fy[i]+gy*g));
    }
  }
  function turns(count=total){
    for(let n=0;n<count&&it<total;n++,it++){
      if(it<SPREAD)spread();
      else{if(!scaled){for(let i=0;i<m;i++){X[i]*=.55;Y[i]*=.55}scaled=true}fold()}
    }
    return it>=total;
  }
  return {X,Y,group,turns,total,get done(){return it}};
}
// The frame the flakes are fitted into: almost all of them, so that a far small island does not
// make the large ones small.
export function layoutBox(X,Y,keep=.96){
  const span=values=>{const sorted=Float64Array.from(values).sort(),cut=(1-keep)/2,at=q=>sorted[Math.min(sorted.length-1,Math.max(0,Math.round(q*(sorted.length-1))))];return [at(cut),at(1-cut)]};
  const [x0,x1]=span(X),[y0,y1]=span(Y);
  return {x0,x1,y0,y1};
}

// One day, ready to be lit: its islands, its rings, and for each island large enough a wave that
// leaves its oldest page. `held` is a page a finger is on: no wave passes through it.
export function phaseDay(index,day,held=-1){
  const near=graphOn(index,day),land=islands(near),ring=rings(near),whole=held>=0?islands(near,held):land;
  const waves=[],size=new Int32Array(near.length);
  land.list.forEach(members=>{for(const i of members)size[i]=members.length});
  for(const members of land.list){
    if(members.length<PHASE_SPEC.island)break;
    let source=members.reduce((a,b)=>Math.min(a,b));
    if(source===held)source=members.filter(i=>i!==held).reduce((a,b)=>Math.min(a,b));
    const reach=steps(near,source,held),id=index.pages[source].id;
    const period=Math.max(5,PHASE_SPEC.front*reach.most**2+PHASE_SPEC.rest)*(.9+.25*hash01(id+':per'));
    waves.push({source,far:reach.far,from:reach.from,most:reach.most,period,start:waves.length?.4+3.5*hash01(id+':ph'):1.0});
  }
  // Held: the pages cut off from the largest part that is left of the island.
  let lost=[];
  if(held>=0&&land.of[held]>=0){
    const members=land.list[land.of[held]],parts=new Map();
    for(const i of members)if(i!==held){const part=whole.of[i];parts.set(part,(parts.get(part)??0)+1)}
    let keep=-1,most=0;for(const [part,count] of parts)if(count>most){most=count;keep=part}
    lost=members.filter(i=>i!==held&&whole.of[i]!==keep);
  }
  return {day,near,land,ring,size,waves,lost,held};
}
// What one page reaches on a day: how many pages, how many steps to the farthest, and how many
// would be cut off if this page were held.
export function reachOf(index,day,page){
  const near=graphOn(index,day);
  if(!near[page].length)return {reached:0,most:0,lost:0};
  const reach=steps(near,page);
  return {reached:reach.reached,most:reach.most,lost:phaseDay(index,day,page).lost.length};
}
// How bright a flash is `seconds` after the front arrived.
export function flash(seconds){
  if(seconds<=0)return 0;
  const x=Math.min(1,seconds/PHASE_SPEC.rise),up=x*x*(3-2*x);
  return up*Math.exp(-Math.max(seconds-PHASE_SPEC.rise,0)/PHASE_SPEC.fall);
}
// A flake: four corners around (0,0) for a page, tilted towards the eye by `tilt`, and how much
// of its face is turned to the eye (0..1). The shape is the page's own and means nothing.
export function flake(id,radius,tilt=0){
  const t=Math.max(.03,.25+.9*hash01(id+':t')-tilt),a=hash01(id+':a')*2*Math.PI,sp=hash01(id+':s')*Math.PI;
  const n=[Math.sin(t)*Math.cos(a),Math.sin(t)*Math.sin(a),Math.cos(t)],s=[Math.cos(sp),Math.sin(sp),.3];
  let u=[n[1]*s[2]-n[2]*s[1],n[2]*s[0]-n[0]*s[2],n[0]*s[1]-n[1]*s[0]];
  const len=Math.hypot(...u);u=u.map(v=>v/len);
  const w=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];
  const corners=[[1,.15],[.1,.8],[-.9,.1],[-.05,-.75]].map(([p,q],k)=>{
    const r=radius*(.85+.3*hash01(id+':k'+k));
    return [(u[0]*p+w[0]*q)*r,-(u[1]*p+w[1]*q)*r];
  });
  return {corners,face:n[2]**3};
}
