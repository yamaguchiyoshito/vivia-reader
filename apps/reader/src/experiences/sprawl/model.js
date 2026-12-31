// 増 (prototype): the words this library keeps using without naming them, as a city that grows
// by itself (DESIGN.md, 増). Pure: no DOM. The stored index (data/unnamed-words.json, built by
// scripts/build-unnamed-words.py) says which words; this module builds the city and the places
// to stand. A tower is a word, a floor is a page that has it, oldest at the bottom.
export const CELL=4.6;
export const rng=seed=>{let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
const hash=text=>{let h=2166136261;for(const c of String(text))h=Math.imul(h^c.codePointAt(0),16777619);return h>>>0};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const HOUR=3600,DAY=86400;

export const validUnnamedWords=x=>!!x&&typeof x==='object'&&x.schemaVersion===1&&Number.isFinite(x.asOf)&&Array.isArray(x.words)&&
  x.words.every(w=>w&&typeof w.term==='string'&&w.term&&Array.isArray(w.pages)&&w.pages.every(id=>typeof id==='string'));

// words: [{term, pages:[{id,title,created}] oldest first}], most pages first. Pages that left the
// shelf since the index was built are dropped; a word left with fewer than two pages is no tower.
// loose: the pages that carry none of the words (the low houses).
export function cityModel(data,shelf){
  const books=new Map((Array.isArray(shelf)?shelf:[]).filter(b=>b&&typeof b.id==='string').map(b=>[b.id,b]));
  const words=(validUnnamedWords(data)?data.words:[]).map(w=>({term:w.term,
    pages:[...new Set(w.pages)].map(id=>books.get(id)).filter(Boolean).map(b=>({id:b.id,title:String(b.title??''),created:Number(b.created)||0,excerpt:String(b.excerpt??'')}))
      .sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id))})).filter(w=>w.pages.length>=2)
    .sort((a,b)=>b.pages.length-a.pages.length||a.term.localeCompare(b.term));
  const used=new Set(words.flatMap(w=>w.pages.map(p=>p.id)));
  const loose=[...books.values()].filter(b=>!used.has(b.id)).map(b=>({id:b.id,title:String(b.title??''),created:Number(b.created)||0}))
    .sort((a,b)=>a.created-b.created||a.id.localeCompare(b.id));
  const times=[...books.values()].map(b=>Number(b.created)||0);
  const now=times.length?Math.max(...times):0,first=times.length?Math.min(...times):0;
  return {asOf:data?.asOf??null,words,loose,now,span:Math.max(1,now-first)};
}
export const headline=model=>model.words.length?'名づけないまま増えた言葉 '+model.words.length+'。':'名づけないまま増えた言葉は、まだありません。';
export const saysWord=word=>word.pages.length+' ページに出てきます。この題のページはありません。';
// What the copy icon on a word's sheet copies: the word, and every page that has it, oldest first,
// as one text for ChatGPT (owner, 2026-12-31). The word was picked by counting and the text says
// so. It asks what the writer has been pointing at with the word and for a name for that; the
// screen itself says neither. The word as it stands may not be the name, and a title already
// among the pages is to be given instead of a new one. The Reader calls no model and sends nothing.
const dayOf=created=>created>0?new Date((created+9*HOUR)*1000).toISOString().slice(0,10):'';
export function namingPrompt(word,urlOf=()=>''){
  const pages=word?.pages??[];if(!word?.term||pages.length<2)return '';
  const q='「'+word.term+'」',n=pages.length;
  const page=(one,i)=>[(i+1)+'. 「'+one.title+'」（'+(one.title.includes(word.term)?'題名':'書き出し')+'に出る）',urlOf(one),
    dayOf(one.created)&&'書いた日 '+dayOf(one.created),one.excerpt||'（本文抜粋なし）'].filter(Boolean).join('\n');
  return [
    '次の '+n+' ページは、一人の書き手が別々の日に書いたものです。どのページにも'+q+'という言葉が、題名か書き出しに出てきます。書いた本人は、この言葉を題にしたページを一度も書いておらず、リンクにしたこともありません。この言葉を選んだのは本人ではなく、数えた結果です。くり返し使っているのに、まだ名づけていない言葉として読んでください。ページは古い順に並んでいます。',
    ...pages.map(page),
    '辞書の意味を説明するのではなく、この書き手がこの '+n+' ページで'+q+'に何をさせているかを読んでください。',
    '1. ページごとに、'+q+'が何を指しているかを一行で示してください。何が、どこに、どうなることを言っているのか、抜粋の具体的な記述に沿ってください。',
    '2. この書き手が'+q+'という言葉で、くり返し指してきたものは何ですか。一つの文で言い切ってください。辞書の'+q+'とどこが違うかを添えてください。',
    '3. 同じ'+q+'でも、2 の言い切りに入らないページを挙げてください。無理になじませず、外れたまま残してください。',
    '4. 古いページから新しいページへ、'+q+'の指すものは動きましたか。動いた所を一つ、動いていなければそう示してください。',
    '5. 2 で言い切ったものに名前を付けてください。'+q+'という語そのままは名前にしないでください。新しい一ページとして、題名と、本文を三文で書いてください。上のページの題名のどれかが、すでにその名前になっているなら、新しい名前を作らずに、その題名を挙げてください。',
    'ページから読み取れることと、あなたの仮説を区別してください。抜粋がない箇所、抜粋にこの言葉が見えない箇所は資料不足として扱ってください。'
  ].join('\n\n');
}
// 0 new, 1 as old as the oldest page.
export const ageOf=(model,created)=>clamp((model.now-created)/model.span,0,1);

const corners=(x,y,w,d,a)=>{const c=Math.cos(a),s=Math.sin(a);return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[x+c*u-s*v,y+s*u+c*v])};
const box=(x,y,w,d,a,z0,z1,kind,page=-1,seed=0)=>({x,y,w,d,a,z0,z1,kind,page,seed,q:corners(x,y,w,d,a)});

// The city. towers[i] belongs to words[i]. Everything is decided by the words and the times of
// their pages, with one fixed seed: the same library gives the same city.
const BACKDROP=[[2.5,-4],[4,4.5],[5.5,-7],[7,2.5],[8,-3.5],[9.5,8],[10.5,-10],[12,-1],[13,5.5],[14.5,-6.5],[16,11],[17,1.5],[18.5,-12],[20,7]];
export function cityLayout(model){
  const {words,loose}=model,T=words.length,N=T+loose.length,random=rng(7);
  const R=(a,b)=>a+(b-a)*random();
  const cell=i=>{const r=CELL*1.02*Math.sqrt(i+.6),t=i*2.399963;return [r*Math.cos(t),r*Math.sin(t)]};
  // Which words share pages, and how many.
  const onPage=new Map();
  words.forEach((w,i)=>w.pages.forEach(p=>{if(!onPage.has(p.id))onPage.set(p.id,[]);onPage.get(p.id).push(i)}));
  const co=new Map(),key=(a,b)=>a<b?a*65536+b:b*65536+a;
  for(const list of onPage.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)co.set(key(list[i],list[j]),(co.get(key(list[i],list[j]))??0)+1);
  const partners=words.map(()=>[]);
  for(const [k,count] of co){const a=Math.floor(k/65536),b=k%65536;partners[a].push([count,b]);partners[b].push([count,a])}
  // Towers stand among the houses, not in one heap: every (N/T)th cell is a tower's. A word goes
  // to the free one nearest the words it shares most pages with.
  const slots=Array.from({length:T},(_,k)=>Math.floor((k+.5)*N/Math.max(1,T))),free=new Set(slots),place=new Array(T);
  words.forEach((w,i)=>{
    const near=partners[i].filter(([count,j])=>count>=3&&place[j]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).slice(0,3);
    let best=null;
    if(near.length){
      const cx=near.reduce((s,[,j])=>s+place[j][0],0)/near.length,cy=near.reduce((s,[,j])=>s+place[j][1],0)/near.length;
      let far=Infinity;
      for(const s of free){const [x,y]=cell(s),d=(x-cx)**2+(y-cy)**2;if(d<far){far=d;best=s}}
    }else best=Math.min(...free);
    free.delete(best);place[i]=cell(best);
  });
  // Where a tower stands is scenery, not data. The words with most floors are brought to where
  // the first standing place sees them: behind the largest, to its left and right, near to far.
  if(T>1){
    const l=Math.hypot(place[0][0],place[0][1]),[ox,oy]=l>2?[place[0][0]/l,place[0][1]/l]:[Math.cos(-1.9),Math.sin(-1.9)];
    BACKDROP.slice(0,T-1).forEach(([deep,side],k)=>{
      const x=place[0][0]-ox*deep*CELL-oy*side*CELL,y=place[0][1]-oy*deep*CELL+ox*side*CELL;
      let best=k+1,far=Infinity;
      for(let j=k+1;j<T;j++){const d=(place[j][0]-x)**2+(place[j][1]-y)**2;if(d<far){far=d;best=j}}
      [place[k+1],place[best]]=[place[best],place[k+1]];
    });
  }
  const taken=new Set(slots),houseCells=[];
  for(let i=0;i<N;i++)if(!taken.has(i))houseCells.push(i);

  const towers=words.map((w,index)=>{
    const [cx,cy]=place[index],boxes=[],columns=[];
    let column=null,last=null,top=0;
    w.pages.forEach((p,f)=>{
      const gap=last===null?0:p.created-last;last=p.created;
      // Pages written within two hours are one clump. A new clump grips the tower somewhere in
      // its upper half and climbs: the foot stays narrow.
      if(!column||gap>2*HOUR){
        const a=R(0,Math.PI*2),r=columns.length?R(.2,.62)*CELL:0;
        column={x:cx+r*Math.cos(a),y:cy+r*Math.sin(a),z:columns.length?top*R(.4,.95):0,w:R(1.5,2.6),d:R(1.3,2.2),a:R(0,Math.PI/2)};
        columns.push(column);
        // More than three days of silence leaves a seam: a slab under the new clump.
        if(gap>3*DAY&&column.z>0){boxes.push(box(column.x,column.y,column.w*1.12,column.d*1.12,column.a,column.z,column.z+.18,'s',-1,hash(p.id)));column.z+=.18}
      }
      const h=R(1.05,1.45),s=R(.88,1.1);
      boxes.push(box(column.x+R(-.14,.14),column.y+R(-.14,.14),column.w*s,column.d*s,column.a,column.z,column.z+h,'f',f,hash(p.id)));
      column.z+=h;top=Math.max(top,column.z);
      // What people add afterwards: a room hung on the side, a unit on the wall.
      if(random()<.38){
        const side=Math.floor(R(0,4)),out=side%2?column.d:column.w,ang=column.a+side*Math.PI/2,small=R(.22,.5);
        boxes.push(box(column.x+Math.cos(ang)*(out+small*.8),column.y+Math.sin(ang)*(out+small*.8),small,small*R(.7,1.3),column.a,column.z-h*R(.5,.95),column.z-h*R(.05,.3),'g',-1,hash(p.id)+1));
      }
    });
    for(const c of columns)for(let i=0,n=Math.floor(R(0,3));i<n;i++)   // things left on the roofs
      boxes.push(box(c.x+R(-.5,.5)*c.w,c.y+R(-.5,.5)*c.d,c.w*R(.15,.3),c.d*R(.15,.3),c.a,c.z,c.z+R(.2,.7),'g',-1,index*31+i));
    return {index,x:cx,y:cy,h:top,boxes,seed:hash(w.term)};
  });
  const houses=loose.map((p,i)=>{
    const [x0,y0]=cell(houseCells[i]),boxes=[];
    let x=x0+R(-.8,.8),y=y0+R(-.8,.8),z=0,w=CELL*R(.42,.58),d=CELL*R(.38,.55),a=Math.atan2(y0,x0)+[0,0,.5,-.4,Math.PI/4][Math.floor(R(0,5))];
    for(let j=0,n=[1,2,2,3,3][Math.floor(R(0,5))];j<n;j++){
      const h=R(.8,1.7);boxes.push(box(x,y,w,d,a,z,z+h,'h',i,hash(p.id)+j));
      z+=h;x+=R(-.4,.4);y+=R(-.4,.4);w*=R(.55,.9);d*=R(.55,.9);
    }
    if(random()<.6)boxes.push(box(x+R(-.4,.4)*w,y+R(-.4,.4)*d,w*.25,d*.2,a,z,z+R(.2,.6),'g',-1,i));
    // Sheds and lean-tos fill the gaps between the houses: the ground is alleys, not a table.
    for(let j=0,n=2+Math.floor(R(0,3));j<n;j++){const t=R(0,Math.PI*2),r=CELL*R(.45,.78);boxes.push(box(x0+r*Math.cos(t),y0+r*Math.sin(t),CELL*R(.13,.26),CELL*R(.11,.22),a+R(-.5,.5),0,R(.5,1.25),'h',i,hash(p.id)+9+j))}
    return {x:x0,y:y0,h:z,boxes};
  });

  // Wires. Nobody drew these links: they are pages that two unnamed words share.
  const wires=[],poles=[],poleOf=new Map(),degree=new Array(T).fill(0),drops=new Array(T).fill(0);
  const nearestHouse=(x,y)=>{let best=null,far=Infinity;for(const h of houses){const d=(h.x-x)**2+(h.y-y)**2;if(d<far){far=d;best=h}}return best};
  const pole=(x,y,rise)=>{
    const h=nearestHouse(x,y),q=h?h.boxes[0].q[Math.floor(R(0,4))]:[x,y];
    const one={x:q[0],y:q[1],h:(h?h.h:0)+rise,arm:R(0,Math.PI),transformer:false,guy:null};
    poles.push(one);return one;
  };
  // One pole carries two directions at most; a word with more partners gets more poles.
  const poleFor=i=>{
    const k=i+':'+Math.floor(degree[i]/2);
    if(!poleOf.has(k)){const a=R(0,Math.PI*2),r=CELL*R(1.15,1.9),one=pole(towers[i].x+r*Math.cos(a),towers[i].y+r*Math.sin(a),R(7,10.5));one.of=i;poleOf.set(k,one)}
    return poleOf.get(k);
  };
  const pairs=new Set();
  words.forEach((w,i)=>partners[i].filter(([count,j])=>{const d=Math.hypot(towers[i].x-towers[j].x,towers[i].y-towers[j].y);return count>=3&&d>CELL*.8&&d<CELL*10})
    .sort((a,b)=>a[0]-b[0]||b[1]-a[1]).slice(-3).forEach(([,j])=>pairs.add(key(i,j))));
  const LEVELS=[1.15,3,3,4.9,1.15,4.9];   // high voltage on top, low voltage, then the thick lines
  // The pairs that share most pages first; a word is the end of six bundles at most.
  for(const k of [...pairs].sort((a,b)=>co.get(b)-co.get(a)||a-b)){
    const a=Math.floor(k/65536),b=k%65536,count=co.get(k);
    if(degree[a]>=6||degree[b]>=6)continue;
    const shared=words[a].pages.filter(p=>onPage.get(p.id).includes(b));
    const age=ageOf(model,shared[0].created);   // the pair that came together early hangs dark, thick and slack
    const P=poleFor(a),Q=poleFor(b),length=Math.hypot(P.x-Q.x,P.y-Q.y),parts=Math.max(1,Math.round(length/(CELL*2.6))),chain=[P];
    for(let i=1;i<parts;i++){const u=i/parts;chain.push(pole(P.x+(Q.x-P.x)*u+R(-.9,.9),P.y+(Q.y-P.y)*u+R(-.9,.9),R(6,9)))}
    chain.push(Q);degree[a]++;degree[b]++;
    for(let i=0;i+1<chain.length;i++){
      const p=chain[i],q=chain[i+1],span=Math.hypot(p.x-q.x,p.y-q.y),sag=span*R(.03,.05)*(.6+1.1*age);   // one bundle sags as one
      for(let j=0,n=Math.min(count,6);j<n;j++){
        const level=LEVELS[j],off=(j%3-1)*.75,thick=level>4;
        wires.push({a:[p.x+off*Math.cos(p.arm),p.y+off*Math.sin(p.arm),p.h-level],b:[q.x+off*Math.cos(q.arm),q.y+off*Math.sin(q.arm),q.h-level],
          sag:sag*R(.95,1.05)*(thick?1.5:1),width:(thick?1.9:1)*(.7+.8*age),pair:[a,b]});
      }
    }
    // The same page is a floor in both towers: a wire from wall to wall, for the three newest.
    const floorOf=t=>new Map(towers[t].boxes.filter(x=>x.kind==='f').map(x=>[words[t].pages[x.page].id,x]));
    const fa=floorOf(a),fb=floorOf(b);
    for(const p of shared.slice(-3)){
      const u=fa.get(p.id),v=fb.get(p.id),dx=v.x-u.x,dy=v.y-u.y,l=Math.hypot(dx,dy)||1,old=ageOf(model,p.created);
      const from=[u.x+dx/l*Math.min(u.w,u.d),u.y+dy/l*Math.min(u.w,u.d),R(u.z0+.15,u.z1-.1)],to=[v.x-dx/l*Math.min(v.w,v.d),v.y-dy/l*Math.min(v.w,v.d),R(v.z0+.15,v.z1-.1)];
      wires.push({a:from,b:to,sag:Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2])*R(.07,.11)*(.6+1.1*old),width:.9+.9*old,pair:[a,b],floor:true});
    }
    // The line that comes down from the pole to a floor that has both words.
    for(const [t,p] of [[a,P],[b,Q]]){
      if(drops[t]>=3)continue;drops[t]++;
      const floors=[...(t===a?fa:fb).entries()].filter(([id])=>shared.some(s=>s.id===id)).map(([,x])=>x);
      const x=floors.reduce((best,f)=>Math.abs((f.z0+f.z1)/2-p.h)<Math.abs((best.z0+best.z1)/2-p.h)?f:best,floors[0]);
      wires.push({a:[p.x,p.y,p.h-3],b:[x.x,x.y,(x.z0+x.z1)/2],sag:Math.hypot(p.x-x.x,p.y-x.y)*.12,width:.8,pair:[a,b]});
    }
  }
  // No wire hangs into a roof: the lowest point stays above the lower end's two thirds.
  for(const w of wires)w.sag=Math.min(w.sag,Math.min(w.a[2],w.b[2])*.34);
  for(let i=0;i<T;i++)if(degree[i]>=2){const p=poleOf.get(i+':0'),a=p.arm+R(.6,2.5);p.transformer=true;p.guy=[p.x+p.h*.32*Math.cos(a),p.y+p.h*.32*Math.sin(a)]}
  const radius=CELL*1.02*Math.sqrt(N+.6);
  return {towers,houses,poles,wires,radius,pairs:pairs.size};
}

// Places to stand. A pose is {eye:[x,y,z], look:[x,y,z], fov}.
const outward=t=>{const l=Math.hypot(t.x,t.y);return l>2?[t.x/l,t.y/l]:[Math.cos(-1.9),Math.sin(-1.9)]};
// From the valley between the towers, lower than the roofs behind.
export function widePose(tower){
  const [ox,oy]=outward(tower),far=Math.max(27,tower.h*1.15);
  return {eye:[tower.x+ox*far,tower.y+oy*far,Math.max(9,tower.h*.5)],look:[tower.x-ox*20,tower.y-oy*20,tower.h*.62],fov:62};
}
// From a little above the roofs around it, at a low angle: the sky stays behind the tower.
export function midPose(tower){
  const [ox,oy]=outward(tower),far=Math.max(24,tower.h*1.25);
  return {eye:[tower.x+ox*far,tower.y+oy*far,tower.h*.4+4],look:[tower.x,tower.y,tower.h*.56],fov:56};
}
const within=(b,x,y,z,grow=0)=>{
  if(z<b.z0-grow||z>b.z1+grow)return false;
  const c=Math.cos(-b.a),s=Math.sin(-b.a),u=(x-b.x)*c-(y-b.y)*s,v=(x-b.x)*s+(y-b.y)*c;
  return Math.abs(u)<=b.w+grow&&Math.abs(v)<=b.d+grow;
};
// The floor to stand in front of: one whose page has another of the words (the window opens on
// that word), with clear air in front of a wall. Returns null when the tower has none.
// skip: words not to open on (the ones already walked through).
const LINES=[-.44,-.22,0,.22,.44].flatMap(s=>[.1,.5,.9].map(v=>[s,v]));
export function nearPlan(model,layout,index,skip=[]){
  const tower=layout.towers[index],word=model.words[index],others=new Map();
  model.words.forEach((w,i)=>{if(i!==index&&!skip.includes(i))for(const p of w.pages){if(!others.has(p.id))others.set(p.id,i)}});   // the largest other word of each page
  const around=[...tower.boxes,...layout.towers.filter(t=>t!==tower&&Math.hypot(t.x-tower.x,t.y-tower.y)<CELL*4).flatMap(t=>t.boxes),
    ...layout.houses.filter(h=>Math.hypot(h.x-tower.x,h.y-tower.y)<CELL*4).flatMap(h=>h.boxes)];
  let best=null;
  for(const b of tower.boxes){
    if(b.kind!=='f'||!others.has(word.pages[b.page].id))continue;
    for(let e=0;e<4;e++){
      const p0=b.q[e],p1=b.q[(e+1)%4],wide=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]);
      if(wide<1.7)continue;
      const nx=(p1[1]-p0[1])/wide,ny=-(p1[0]-p0[0])/wide,mx=(p0[0]+p1[0])/2,my=(p0[1]+p1[1])/2,mz=(b.z0+b.z1)/2,far=(b.z1-b.z0)*2.4;
      // Fifteen lines of sight from the wall to where the eye will be: five across, three high.
      const ex=mx+nx*far,ey=my+ny*far,ez=mz+.25,reach=far+wide;let clear=8;
      const close=around.filter(x=>x!==b&&Math.hypot(x.x-mx,x.y-my)<reach+x.w+x.d);
      for(const [s,zz] of LINES.map(([s,v])=>[s,b.z0+(b.z1-b.z0)*v])){let free=0;const sx=mx+(p1[0]-p0[0])*s+nx*.06,sy=my+(p1[1]-p0[1])*s+ny*.06;
        for(let i=1;i<=8;i++){const u=i/8;if(close.some(x=>within(x,sx+(ex-sx)*u,sy+(ey-sy)*u,zz+(ez-zz)*u,.1)))break;free++}
        clear=Math.min(clear,free)}
      const score=clear*10+Math.min(1,mz/Math.max(1,tower.h))*4+wide;
      if(clear>=8&&(!best||score>best.score))best={score,box:b,edge:e,p0,p1,normal:[nx,ny],far,target:others.get(word.pages[b.page].id)};
    }
  }
  if(!best)return null;
  const {box:b,p0,p1,normal:[nx,ny],far}=best,mx=(p0[0]+p1[0])/2,my=(p0[1]+p1[1])/2,mz=(b.z0+b.z1)/2;
  // The window is three wide to two high, at the right of the wall. The eye sees about 1.5 x far of the wall.
  const wide=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]),high=b.z1-b.z0,span=Math.min(.6,1.5*.78*high/wide),u1=.95,u0=u1-span,seen=1.49*far/wide;
  const at=Math.max(.5,Math.min(u0+span/2,.99-seen*.48))-.5,left=Math.max(.03,.5+at-seen*.42);
  return {box:b,edge:best.edge,target:best.target,page:word.pages[b.page],
    // The window is the right part of the wall; the title is cut into the rest.
    window:[u0,u1,.14,.92],title:[left,Math.max(left+.1,u0-.06)],far,shift:[(p1[0]-p0[0])*(u0+span/2-.5-at),(p1[1]-p0[1])*(u0+span/2-.5-at)],front:{x:mx,y:my,nx,ny,wide,floor:b.z0,top:b.z1},
    // The eye stands a little toward the window's side of the wall.
    pose:{eye:[mx+(p1[0]-p0[0])*at+nx*far,my+(p1[1]-p0[1])*at+ny*far,mz+.2],look:[mx+(p1[0]-p0[0])*at,my+(p1[1]-p0[1])*at,mz],fov:50}};
}
// Where the view opens: low, under the arms of one of the word's own poles, looking up at the
// tower past the wires. Several places; the view takes the one that leaves most sky.
export function introPoses(layout,index){
  const tower=layout.towers[index],out=[];
  for(const p of layout.poles){
    if(p.of!==index)continue;
    const l=Math.hypot(p.x-tower.x,p.y-tower.y)||1,bx=(p.x-tower.x)/l,by=(p.y-tower.y)/l;
    for(const side of [-3.2,3.2])for(const down of [5,8])
      out.push({eye:[p.x+bx*4-by*side,p.y+by*4+bx*side,p.h-down],look:[tower.x,tower.y,tower.h*.8],fov:80});
  }
  return out;
}
// The air: 0 clear, towards 1 gone into the haze. reach is how far the eye is from what it looks at.
export const haze=(distance,reach,radius)=>{const from=reach*.5,to=Math.max(reach*2.2,radius*.95);return clamp((distance-from)/(to-from),0,.93)**1.1};
