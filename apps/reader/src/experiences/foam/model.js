// 泡沫: every page is one bubble, and two pages that link share a film (DESIGN.md, 泡沫).
// Pure: no DOM, no clock, no Math.random. The same pages give the same foam.
// Three conditions are set and nothing else: a bubble's size is the page's length, pages written
// within BURST seconds of each other rise at one place, and linked pages share a film. How many
// lumps there are and how high they pile is not set anywhere.

export const BURST=600,POOL=215,DAY=86400,JST=9*3600;
export const WAIT=13/24;              // the flat swelling before a bubble is let go, in seconds
export const SHARE=.78;               // linked bubbles rest at this part of the sum of their radii
// Titles and links are compared as Cosense compares them.
export const norm=text=>String(text??'').replace(/[\s_]/g,'').toLowerCase();
export const radiusOf=chars=>.9+.42*Math.cbrt(Math.max(0,chars||0));
export const massOf=radius=>Math.min(8,Math.max(.4,(radius/3)**2));
export function dayLabel(seconds){return new Date((seconds+JST)*1000).toISOString().slice(0,10)}
export function clockLabel(seconds){const s=new Date((seconds+JST)*1000).toISOString();return s.slice(5,7)+'/'+s.slice(8,10)+' '+s.slice(11,16)}

export function mulberry(seed){
 let a=seed>>>0;
 return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
}

// railway: [{id,title,links[]}], book: {asOf,pages:[{id,title,created,chars}]}.
export function foamModel(railway,book){
 const pages=[...(book?.pages??[])].filter(p=>Number.isFinite(p?.created)).sort((a,b)=>a.created-b.created||(a.id<b.id?-1:a.id>b.id?1:0))
  .map(p=>({id:p.id,title:String(p.title??''),created:p.created,chars:Math.max(0,p.chars||0)}));
 const n=pages.length,index=new Map(pages.map((p,i)=>[p.id,i])),byTitle=new Map();
 for(const p of railway??[])if(index.has(p.id))byTitle.set(norm(p.title),index.get(p.id));
 const seen=new Set(),edges=[];
 for(const p of railway??[]){
  const a=index.get(p.id);if(a===undefined)continue;
  for(const link of p.links??[]){
   const b=byTitle.get(norm(link));if(b===undefined||b===a)continue;
   const lo=Math.min(a,b),hi=Math.max(a,b),key=lo*n+hi;
   if(!seen.has(key)){seen.add(key);edges.push([lo,hi])}
  }
 }
 edges.sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
 const nb=Array.from({length:n},()=>[]),via=Array.from({length:n},()=>[]);
 edges.forEach(([a,b],e)=>{nb[a].push(b);nb[b].push(a);via[a].push(e);via[b].push(e)});
 const r=new Float32Array(n),mass=new Float32Array(n),u=new Float64Array(n),anchor=new Int32Array(n).fill(-1),comp=new Int32Array(n).fill(-1);
 const first=n?pages[0].created:0,last=n?pages[n-1].created:0,span=Math.max(1,last-first);
 for(let i=0;i<n;i++){
  r[i]=radiusOf(pages[i].chars);mass[i]=massOf(r[i]);
  // The clock of the playing is half the real time and half the order, so that a day when a
  // hundred pages came at once does not pass in an instant.
  u[i]=n>1?.5*(pages[i].created-first)/span+.5*i/(n-1):1;
  // A bubble goes toward the oldest page it shares a film with that was already there.
  let oldest=-1;for(const j of nb[i])if(j<i&&(oldest<0||j<oldest))oldest=j;
  anchor[i]=oldest;
 }
 let lumps=0;
 for(let i=0;i<n;i++){
  if(comp[i]>=0||!nb[i].length)continue;
  const stack=[i];comp[i]=lumps;
  while(stack.length){const x=stack.pop();for(const y of nb[x])if(comp[y]<0){comp[y]=lumps;stack.push(y)}}
  lumps++;
 }
 const size=new Int32Array(lumps);for(let i=0;i<n;i++)if(comp[i]>=0)size[comp[i]]++;
 const linked=nb.reduce((count,list)=>count+(list.length?1:0),0);
 // The days of the record, in Japan's date, each with the clock at its last page.
 const days=[];
 for(let i=0;i<n;i++){const day=dayLabel(pages[i].created);if(days.length&&days[days.length-1].day===day){days[days.length-1].u=u[i];days[days.length-1].count=i+1}else days.push({day,u:u[i],count:i+1})}
 return {asOf:book?.asOf??null,pages,n,edges,nb,via,r,mass,u,anchor,comp,lumps,size,linked,first,last,days};
}
// How many pages were made by the clock u (0..1).
export function countAt(model,u){
 let lo=0,hi=model.n;
 while(lo<hi){const mid=lo+hi>>1;if(model.u[mid]<=u)lo=mid+1;else hi=mid}
 return lo;
}
export function summaryAt(model,u){
 const count=countAt(model,u);let films=0,sharing=0;
 for(const [,b] of model.edges)if(b<count)films++;
 for(let i=0;i<count;i++)if(model.nb[i].some(j=>j<count))sharing++;
 return {count,films,sharing,day:count?dayLabel(model.pages[count-1].created):null};
}
export function headline(model,u=1){
 if(!model.n)return 'まだページがありません。';
 const {count,films,sharing,day}=summaryAt(model,u),num=v=>v.toLocaleString('ja-JP');
 const tail=u<1&&day?' · '+day.slice(5).replace('-','/')+' まで':'';
 return num(count)+'ページ · 膜を分けあう '+num(sharing)+' · 膜 '+num(films)+tail;
}

// Where the bubbles come to rest. It starts from where each would rise (beside the page it links
// to, or beside the page written just before it, or anywhere in the pool) and lets them push and
// hold each other until they stand. `step(count)` does a part of the work and says when it is done.
export function createLayout(model,{rounds=700,seed=7,hold=.5,calm=.6,settle=.4}={}){
 const {n,r,nb,edges,comp,lumps,size,pages}=model,rand=mulberry(seed),pos=new Float32Array(n*3),move=new Float32Array(n*3),pull=new Float32Array(n*3),load=new Float32Array(n);
 let home=[0,0],k=0,biggest=1;
 for(let i=0;i<n;i++){
  biggest=Math.max(biggest,r[i]);
  let early=-1;for(const j of nb[i])if(j<i){early=j;break}
  if(early>=0){
   const a=rand()*2*Math.PI,d=.8*(r[i]+r[early]);
   pos[i*3]=pos[early*3]+d*Math.cos(a);pos[i*3+1]=pos[early*3+1]+d*Math.sin(a);pos[i*3+2]=pos[early*3+2]+.4*r[i];
  }else if(i&&pages[i].created-pages[i-1].created<=BURST){
   k++;const a=rand()*2*Math.PI,d=4.2*Math.sqrt(k)*(.5+.5*rand());
   pos[i*3]=home[0]+d*Math.cos(a);pos[i*3+1]=home[1]+d*Math.sin(a);
  }else{
   const rad=POOL*Math.sqrt(rand()*.85),a=rand()*2*Math.PI;
   pos[i*3]=rad*Math.cos(a);pos[i*3+1]=rad*Math.sin(a)*.8;home=[pos[i*3],pos[i*3+1]];k=0;
  }
 }
 const cell=2.06*biggest,side=Math.ceil((2*POOL+8*biggest)/cell)+2,origin=-(side*cell)/2;
 const heads=new Int32Array(side*side),next=new Int32Array(n),cx=new Float64Array(lumps),cy=new Float64Array(lumps);
 const at=v=>Math.min(side-1,Math.max(0,Math.floor((v-origin)/cell)));
 let done=0;
 function round(){
  move.fill(0);pull.fill(0);load.fill(0);heads.fill(-1);
  for(let i=0;i<n;i++){const c=at(pos[i*3])+at(pos[i*3+1])*side;next[i]=heads[c];heads[c]=i}
  // Bubbles that are not apart push each other back.
  for(let i=0;i<n;i++){
   const gx=at(pos[i*3]),gy=at(pos[i*3+1]);
   for(let y=Math.max(0,gy-1);y<=Math.min(side-1,gy+1);y++)for(let x=Math.max(0,gx-1);x<=Math.min(side-1,gx+1);x++)
    for(let j=heads[x+y*side];j>=0;j=next[j]){
     if(j<=i)continue;
     const dx=pos[i*3]-pos[j*3],dy=pos[i*3+1]-pos[j*3+1],dz=pos[i*3+2]-pos[j*3+2],dist=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6,over=1.03*(r[i]+r[j])-dist;
     if(over<=0)continue;
     const f=over/dist*.22;load[i]++;load[j]++;move[i*3]+=dx*f;move[i*3+1]+=dy*f;move[i*3+2]+=dz*f;move[j*3]-=dx*f;move[j*3+1]-=dy*f;move[j*3+2]-=dz*f;
    }
  }
  // Bubbles that share a film come to SHARE of the distance, pushed or pulled.
  for(const [i,j] of edges){
   const dx=pos[i*3]-pos[j*3],dy=pos[i*3+1]-pos[j*3+1],dz=pos[i*3+2]-pos[j*3+2],dist=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6,sum=r[i]+r[j];
   // The push between the two was counted above as between strangers; it is taken back here.
   const back=Math.max(1.03*sum-dist,0)/dist*.22,f=(SHARE*sum-dist)/dist*hold;
   if(back>0){load[i]--;load[j]--;move[i*3]-=dx*back;move[i*3+1]-=dy*back;move[i*3+2]-=dz*back;move[j*3]+=dx*back;move[j*3+1]+=dy*back;move[j*3+2]+=dz*back}
   pull[i*3]+=dx*f;pull[i*3+1]+=dy*f;pull[i*3+2]+=dz*f;pull[j*3]-=dx*f;pull[j*3+1]-=dy*f;pull[j*3+2]-=dz*f;
  }
  // A bubble held by many gives way to each a little, so that a crowd does not shake.
  for(let i=0;i<n;i++){const ease=1/Math.max(1,load[i]*calm),each=1/Math.max(1,nb[i].length);for(let a=0;a<3;a++)move[i*3+a]=move[i*3+a]*ease+pull[i*3+a]*each}
  // A lump gathers and heaps.
  // Toward the end the heap is left alone, so that what is squeezed can ease.
  const late=done>rounds*settle?.15:1;
  cx.fill(0);cy.fill(0);
  for(let i=0;i<n;i++)if(comp[i]>=0){cx[comp[i]]+=pos[i*3];cy[comp[i]]+=pos[i*3+1]}
  for(let i=0;i<n;i++){
   const c=comp[i];
   if(c>=0&&size[c]>2){move[i*3]+=(cx[c]/size[c]-pos[i*3])*.035*late;move[i*3+1]+=(cy[c]/size[c]-pos[i*3+1])*.035*late}
   move[i*3+2]-=.35*late;
   const x=pos[i*3],y=pos[i*3+1],rad=Math.sqrt(x*x+(y/.8)**2),out=Math.max(rad-POOL,0);
   if(out>0){move[i*3]-=x/(rad+1e-6)*out*.3;move[i*3+1]-=y/(rad+1e-6)*out*.3}
  }
  for(let i=0;i<n;i++){
   for(let a=0;a<3;a++)pos[i*3+a]+=Math.min(3,Math.max(-3,move[i*3+a]));
   const floor=.12*r[i];
   pos[i*3+2]=nb[i].length?Math.max(pos[i*3+2],floor):floor;
  }
 }
 return {pos,get done(){return done>=rounds},step(count=rounds){for(let c=0;c<count&&done<rounds;c++,done++)round();return done>=rounds}};
}
export function layout(model,options){const work=createLayout(model,options);work.step(Infinity);return work.pos}

// How fast a bubble closes on the one it will share a film with (gap and sum in the pool's units,
// since: seconds since it was let go, first: the gap it started with). Far off it creeps; within
// reach the pull grows as it nears, the way things afloat draw together; and at the last the thin
// water between the two has to drain, so it slows and waits (DESIGN.md, 泡沫).
export function closingSpeed(gap,sum,since,first){
 const reach=5+.8*sum,x=Math.max(gap,0)/reach;
 if(gap<=.2*sum)return .1*sum;
 const start=Math.min(since/.7,1)**2,wait=1+Math.min(Math.max(since-3,0),2.5);
 return start*(Math.min(Math.max(first/7,2),30)*wait+12*Math.exp(-x)/(x+.12));
}

const REST=0,UNBORN=1,WAITING=2,NEARING=3,DRAINING=4,JOINED=5,SWELLING=6;
export const PHASES={REST,UNBORN,WAITING,NEARING,DRAINING,JOINED,SWELLING};
// The moving foam. `rest` is the layout. `jump(u)` lays everything made by u at rest; `advance(u,dt)`
// lets the pages made since rise, close in and join, and moves what is still moving.
// It writes what a picture needs: at (where), rx and rz (the two radii of a pressed bubble),
// shown, milk (how white: the films it shares) and joined (per link: the film is one sheet).
export function createMotion(model,rest,{seed=11}={}){
 const {n,r,mass,nb,via,anchor,edges}=model,rand=mulberry(seed);
 const at=new Float32Array(rest),rx=new Float32Array(n),rz=new Float32Array(n),shown=new Uint8Array(n),milk=new Float32Array(n),joined=new Uint8Array(edges.length);
 const phase=new Uint8Array(n).fill(UNBORN),rho=new Float32Array(n),vrho=new Float32Array(n),sq=new Float32Array(n),vsq=new Float32Array(n);
 const off=new Float32Array(n*3),voff=new Float32Array(n*3),gap=new Float32Array(n),vgap=new Float32Array(n),first=new Float32Array(n),age=new Float32Array(n),since=new Float32Array(n),drained=new Float32Array(n),touched=new Float32Array(n),turn=new Float32Array(n);
 const awake=new Uint8Array(n);let list=[],born=0,events=[];
 const wake=i=>{if(!awake[i]){awake[i]=1;list.push(i)}};
 const alive=j=>phase[j]!==UNBORN;
 const milkOf=i=>{let c=0;for(const j of nb[i])if(alive(j))c++;return Math.min(.035*c,.22)};
 function settle(i){
  phase[i]=REST;rho[i]=1;sq[i]=1;vrho[i]=vsq[i]=0;shown[i]=1;rx[i]=rz[i]=r[i];
  for(let a=0;a<3;a++){off[i*3+a]=voff[i*3+a]=0;at[i*3+a]=rest[i*3+a]}
 }
 function jump(u){
  born=0;while(born<n&&model.u[born]<=u)born++;
  for(let i=0;i<n;i++){awake[i]=0;if(i<born)settle(i);else{phase[i]=UNBORN;shown[i]=0;rx[i]=rz[i]=0}}
  for(let i=0;i<born;i++)milk[i]=milkOf(i);
  edges.forEach(([a,b],e)=>{joined[e]=b<born?1:0});
  list=[];events=[];
 }
 function rise(i){
  shown[i]=1;rho[i]=.02;sq[i]=.4;vrho[i]=vsq[i]=0;age[i]=0;phase[i]=WAITING;milk[i]=0;wake(i);
  const a=anchor[i];
  if(a>=0){
   const sum=r[i]+r[a],dx=rest[i*3]-rest[a*3],dy=rest[i*3+1]-rest[a*3+1],dz=rest[i*3+2]-rest[a*3+2];
   first[i]=gap[i]=2.5*sum-sum;vgap[i]=0;since[i]=0;drained[i]=-1;turn[i]=(rand()<.5?-1:1)*(.35+.3*rand());
   // The page it goes toward braces, and so does every page it will share a film with.
   for(const j of nb[i])if(j<i){vsq[j]-=1.2;wake(j)}
   void dx;void dy;void dz;
  }
  place(i);
 }
 // Where a bubble on its way is: on a turning line out from its partner, the gap wide.
 function place(i){
  const a=anchor[i],floor=.12*r[i];
  if(a<0||phase[i]===REST){for(let k=0;k<3;k++)at[i*3+k]=rest[i*3+k]+off[i*3+k];if(phase[i]!==REST&&!nb[i].some(j=>j<i))at[i*3+2]=rest[i*3+2];return}
  const sum=r[i]+r[a],dx=rest[i*3]-rest[a*3],dy=rest[i*3+1]-rest[a*3+1],dz=rest[i*3+2]-rest[a*3+2],end=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6;
  const far=sum+first[i],dist=sum+gap[i],way=Math.min(1,Math.max(0,(dist-end)/Math.max(1e-6,far-end)));
  // Far away it sits on the water; as it arrives it climbs to where it rests.
  const z=rest[i*3+2]+(floor-rest[i*3+2])*way,rise=z-(rest[a*3+2]+off[a*3+2]),flat=Math.sqrt(Math.max(dist*dist-rise*rise,(.2*dist)**2));
  let hx=dx,hy=dy,h=Math.hypot(hx,hy);if(h<1e-4){hx=Math.cos(i*2.4);hy=Math.sin(i*2.4);h=1}
  const angle=turn[i]*way**.8*Math.min(1,gap[i]/(5+.8*sum)*2+.25),c=Math.cos(angle),s=Math.sin(angle);
  at[i*3]=rest[a*3]+off[a*3]+(hx*c-hy*s)/h*flat;at[i*3+1]=rest[a*3+1]+off[a*3+1]+(hx*s+hy*c)/h*flat;at[i*3+2]=z;
 }
 function meet(i,now){
  const a=anchor[i],w=mass[a]/(mass[i]+mass[a]);
  // The film breaks and the two are one sheet: both are pressed, the lighter one more.
  vsq[i]-=3.6*w;vsq[a]-=3.6*(1-w);wake(a);
  const dx=at[a*3]-at[i*3],dy=at[a*3+1]-at[i*3+1],dz=at[a*3+2]-at[i*3+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-6,push=Math.max(vgap[i],.8)*(1-w)*.5;
  voff[a*3]+=dx/d*push;voff[a*3+1]+=dy/d*push;voff[a*3+2]+=dz/d*push*.3;
  phase[i]=JOINED;touched[i]=0;events.push({kind:'film',page:i,with:a,at:now});
  for(let k=0;k<nb[i].length;k++)if(nb[i][k]===a)joined[via[i][k]]=1;
 }
 function step(dt,now){
  for(let q=0;q<list.length;q++){
   const i=list[q],let_go=phase[i]!==WAITING;
   // Swelling and pressing are two springs; a film carries the pressing to the next bubble.
   const tr=let_go?1:.32,wr=let_go?2*Math.PI*1.4:7,zr=let_go?.5:1;
   vrho[i]+=(wr*wr*(tr-rho[i])-2*zr*wr*vrho[i])*dt;rho[i]+=vrho[i]*dt;
   const ts=let_go?1:.5,ws=2*Math.PI*1.6,zs=let_go?.36:1;
   let mean=0,count=0;for(let k=0;k<nb[i].length;k++)if(joined[via[i][k]]){mean+=sq[nb[i][k]];count++}
   const couple=count?30*(mean/count-sq[i]):0;
   vsq[i]+=(ws*ws*(ts-sq[i])-2*zs*ws*vsq[i]+couple)*dt;sq[i]+=vsq[i]*dt;
   sq[i]=Math.min(1.6,Math.max(.3,sq[i]));rho[i]=Math.min(1.4,Math.max(.02,rho[i]));
   // What was pushed aside comes back.
   const wo=2*Math.PI*1.1;
   for(let a=0;a<3;a++){voff[i*3+a]+=(-wo*wo*off[i*3+a]-2*.6*wo*voff[i*3+a])*dt;off[i*3+a]+=voff[i*3+a]*dt}
   if(phase[i]===NEARING||phase[i]===DRAINING){
    const sum=r[i]+r[anchor[i]],edge=.2*sum;since[i]+=dt;
    const want=closingSpeed(gap[i],sum,since[i],first[i]);
    vgap[i]+=3.2*(want-vgap[i])*dt;
    if(gap[i]<=edge){
     if(drained[i]<0){drained[i]=0;phase[i]=DRAINING}
     drained[i]+=dt;vgap[i]-=18*Math.max(vgap[i],0)/(gap[i]/edge+.15)*dt/Math.max(.4,mass[i]);
    }
    vgap[i]=Math.min(70,Math.max(0,vgap[i]));gap[i]-=vgap[i]*dt;
    if(gap[i]<.035*sum||(drained[i]>.5&&gap[i]<1.3*edge))meet(i,now);
   }else if(phase[i]===JOINED){
    // Pulled to one sheet: fast to a little short of rest, then easing the rest of the way.
    const a=anchor[i],sum=r[i]+r[a],dx=rest[i*3]-rest[a*3],dy=rest[i*3+1]-rest[a*3+1],dz=rest[i*3+2]-rest[a*3+2],end=Math.sqrt(dx*dx+dy*dy+dz*dz)-sum;
    touched[i]+=dt;
    const target=end+.09*sum*Math.exp(-touched[i]/.55),pull=1/mass[i]+.5/mass[a];
    vgap[i]+=(90*(gap[i]-target)-2.6*vgap[i])*pull*dt;vgap[i]*=Math.exp(-3.2*dt);gap[i]-=vgap[i]*dt;
    if(touched[i]>1.4&&Math.abs(gap[i]-end)<.012*sum&&Math.abs(vgap[i])<.05){gap[i]=end;phase[i]=SWELLING}
   }
  }
 }
 function finish(now){
  const still=[];
  for(const i of list){
   age[i]+=0;
   if(phase[i]===WAITING&&age[i]>=WAIT)phase[i]=anchor[i]>=0?NEARING:SWELLING;
   // Its other films join as it comes within reach of them.
   if(phase[i]===JOINED||phase[i]===SWELLING)for(let k=0;k<nb[i].length;k++){
    const j=nb[i][k],e=via[i][k];
    if(j<i&&!joined[e]){joined[e]=1;const w=mass[j]/(mass[i]+mass[j]);vsq[i]-=1.5*w;vsq[j]-=1.5*(1-w);wake(j);events.push({kind:'film',page:i,with:j,at:now})}
   }
   place(i);
   const squash=Math.sqrt(sq[i]);rx[i]=r[i]*rho[i]/squash;rz[i]=r[i]*rho[i]*sq[i];
   const calm=Math.abs(sq[i]-1)<.004&&Math.abs(vsq[i])<.02&&Math.abs(rho[i]-1)<.004&&Math.abs(vrho[i])<.02&&Math.abs(off[i*3])+Math.abs(off[i*3+1])+Math.abs(off[i*3+2])<.01&&Math.abs(voff[i*3])+Math.abs(voff[i*3+1])<.02;
   if((phase[i]===SWELLING||phase[i]===REST)&&calm){settle(i);awake[i]=0}
   else{
    still.push(i);
    // A pressed bubble wakes the ones it shares a film with.
    if(Math.abs(sq[i]-1)>.03)for(let k=0;k<nb[i].length;k++)if(joined[via[i][k]]&&!awake[nb[i][k]]){awake[nb[i][k]]=1;still.push(nb[i][k])}
   }
  }
  list=still;
 }
 function advance(u,dt,now=0){
  events=[];
  const fresh=[];
  while(born<n&&model.u[born]<=u){rise(born);fresh.push(born);born++}
  const parts=4,part=dt/parts;
  for(let s=0;s<parts;s++){for(const i of list)age[i]+=phase[i]===WAITING?part:0;step(part,now)}
  finish(now);
  // The whiteness follows the films a page shares.
  const ease=1-Math.exp(-1.5*dt);
  for(const i of fresh)for(const j of nb[i])if(j<i){wake(j);wake(i)}
  for(const i of list)milk[i]+=(milkOf(i)-milk[i])*ease;
  return {fresh,events};
 }
 jump(1);
 return {at,rx,rz,shown,milk,joined,phase,jump,advance,get born(){return born},get moving(){return list.length},still(){return list.length===0}};
}
// The page before or after in the order they were made, among those shown.
export function neighbourInTime(model,index,by,count=model.n){
 if(!count)return -1;
 if(index<0)return by>0?0:count-1;
 return Math.min(count-1,Math.max(0,index+by));
}
