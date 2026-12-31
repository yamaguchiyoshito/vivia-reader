// 街 — pure model. Pages that link to each other form a cluster, and each cluster is one city.
// The shape of a cluster's links is the shape of its city: no city is drawn from anything else.
// A city is a stack of cut papers (layers); the reader only fills them and lets them cast shadows.
// Pages that link to nothing and are linked from nothing belong to no city: they are pressed
// into the base paper, the plain between two cities.

// Titles are compared as Cosense compares them: letter case, spaces and underscores do not count.
const titleKey=title=>title.toLowerCase().replace(/[ _]/g,'');
export function rng(seed){
  let s=seed>>>0;
  return ()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
}
const hash=text=>{let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);return h>>>0};

// ---- the clusters ---------------------------------------------------------------------------
export const VAST=40;   // a cluster this large is never seen whole
// One sentence a city says: the first plain sentence of a page's stored excerpt. Quotations,
// tags, code and tables are another person's words or not sentences, and are passed over.
export function plainSentence(excerpt){
  if(typeof excerpt!=='string')return null;
  for(const raw of excerpt.split('\n')){
    const line=raw.trim();
    if(line.length<8||/^[>#`/※\[〇・\-*]/.test(line)||/\t|https?:/.test(line))continue;
    const stop=line.indexOf('。'),text=stop>=0&&stop<70?line.slice(0,stop+1):line.length<=70?line:null;
    if(text&&text.length>=8)return text;
  }
  return null;
}
const quotedTitle=title=>/^[「『>"“‘']/.test(title);

// railway: [{id,title,links}]. shelf: [{id,excerpt}] or null (then no city says a sentence).
export function cityModel(railway,shelf){
  const pages=Array.isArray(railway)?railway.filter(page=>page&&typeof page.id==='string'&&typeof page.title==='string'):[];
  const excerpts=new Map(Array.isArray(shelf)?shelf.filter(book=>book&&typeof book.excerpt==='string').map(book=>[book.id,book.excerpt]):[]);
  const born=new Map(Array.isArray(shelf)?shelf.filter(book=>book&&Number(book.created)>0).map(book=>[book.id,Number(book.created)]):[]);
  const index=new Map();pages.forEach((page,i)=>{const key=titleKey(page.title);if(key&&!index.has(key))index.set(key,i)});
  const out=pages.map(()=>new Set()),into=pages.map(()=>new Set()),ghosts=pages.map(()=>new Map());
  pages.forEach((page,i)=>{
    for(const link of Array.isArray(page.links)?page.links:[]){
      if(typeof link!=='string')continue;const key=titleKey(link);if(!key)continue;
      const j=index.get(key);
      if(j===undefined)ghosts[i].has(key)||ghosts[i].set(key,link);
      else if(j!==i){out[i].add(j);into[j].add(i)}
    }
  });
  const near=pages.map((_,i)=>new Set([...out[i],...into[i]])),seen=new Uint8Array(pages.length),cities=[],lone=[];
  for(let start=0;start<pages.length;start++){
    if(seen[start])continue;seen[start]=1;
    if(!near[start].size){lone.push({id:pages[start].id,title:pages[start].title});continue}
    const members=[start];
    for(let k=0;k<members.length;k++)for(const j of near[members[k]])if(!seen[j]){seen[j]=1;members.push(j)}
    cities.push(describe(members,pages,out,into,near,ghosts,excerpts,born));
  }
  cities.sort((a,b)=>b.n-a.n||(a.pages[0].id<b.pages[0].id?-1:1));
  return {cities,lone,pages:pages.length};
}
function distances(from,inside,near){
  const dist=new Map([[from,0]]),queue=[from];
  for(let k=0;k<queue.length;k++)for(const j of near[queue[k]])if(inside.has(j)&&!dist.has(j)){dist.set(j,dist.get(queue[k])+1);queue.push(j)}
  return {dist,order:queue};
}
function describe(members,pages,out,into,near,ghosts,excerpts,born){
  const inside=new Set(members),n=members.length;
  let edges=0,mutual=0;
  for(const i of members){edges+=near[i].size;for(const j of out[i])if(out[j].has(i))mutual++}
  edges/=2;mutual/=2;
  // The longest shortest way through the city, and one of its ends. Exact for cities of ordinary
  // size; for a very large one, two sweeps (never more than the truth).
  let end=members[0],steps=0;
  const sweep=from=>{const {dist,order}=distances(from,inside,near),last=order[order.length-1];return [last,dist.get(last)]};
  if(n<=600)for(const i of members){const [,far]=sweep(i);if(far>steps){steps=far;end=i}}
  else{const [a]=sweep(members[0]);const [,far]=sweep(a);end=a;steps=far}
  const walk=distances(end,inside,near).order;   // from one end, nearest first
  const degree=i=>near[i].size,hub=members.reduce((best,i)=>degree(i)>degree(best)?i:best,members[0]);
  const words=new Map();
  for(const i of members)for(const [key,word] of ghosts[i]){let entry=words.get(key);if(!entry)words.set(key,entry={word,pages:0});entry.pages++}
  const unwritten=[...words.values()].sort((a,b)=>b.pages-a.pages||(a.word<b.word?-1:1));
  const forks=members.filter(i=>degree(i)>2).length;
  const kind=n>=VAST?'vast':unwritten.length>n?'unbuilt':n===2?'pair':mutual*2>=edges||(edges>n-1&&n<=8)?'ring'
    :n>=4&&degree(hub)===n-1?'gather':'line';
  const page=i=>({id:pages[i].id,title:pages[i].title});
  let sentence=null;
  for(const i of [...members].sort((a,b)=>degree(b)-degree(a)||(pages[a].id<pages[b].id?-1:1))){
    if(quotedTitle(pages[i].title))continue;
    const text=plainSentence(excerpts.get(pages[i].id));
    if(text){sentence={text,id:pages[i].id,title:pages[i].title};break}
  }
  const city={kind,n,steps,forks,mutual,unwritten,sentence,seed:hash(pages[walk[0]].id),
    pages:walk.map(page),hub:page(hub),hubBare:!plainSentence(excerpts.get(pages[hub].id))};
  // For the copy icon alone: every page, oldest first, with what it points at inside the city
  // (by its place in this list) and the unwritten words it points at.
  const old=[...members].sort((a,b)=>(born.get(pages[a].id)??0)-(born.get(pages[b].id)??0)||(pages[a].id<pages[b].id?-1:1)),place=new Map(old.map((i,k)=>[i,k]));
  city.book=old.map(i=>({id:pages[i].id,title:pages[i].title,created:born.get(pages[i].id)??0,excerpt:excerpts.get(pages[i].id)??'',
    to:[...out[i]].map(j=>place.get(j)).sort((a,b)=>a-b),words:[...ghosts[i].values()]}));
  if(kind==='pair'){   // the one that points first; when both point, both have windows
    const [a,b]=members,first=out[a].has(b)?a:b,second=first===a?b:a;
    city.pages=[page(first),page(second)];
  }
  if(kind==='gather'){
    city.inward=into[hub].size>=out[hub].size;
    city.pages=[page(hub),...walk.filter(i=>i!==hub).map(page)];
  }
  if(kind==='line'){   // pages off the longest way stand to one side of it
    const along=new Set();let at=walk[walk.length-1];const back=distances(end,inside,near).dist;
    along.add(at);while(back.get(at)>0){at=[...near[at]].find(j=>inside.has(j)&&back.get(j)===back.get(at)-1);along.add(at)}
    city.aside=walk.map(i=>!along.has(i));
  }
  return city;
}
// What a city is, in one line. The numbers are counts, not a judgement.
export function citySays(city){
  const {kind,n,steps}=city;
  if(kind==='pair')return '二軒だけの街。'+(city.mutual?'互いを指しています。':'片方だけが、もう片方を指しています。');
  if(kind==='ring')return '互いを指し合う街。'+n+'ページ。';
  if(kind==='gather')return (city.inward?'みなが一つを指す街。':'一つがみなを指す街。')+n+'ページ。'+(city.hubBare?'真ん中の一枚は題名だけ。':'');
  if(kind==='unbuilt')return '建っていない家のほうが多い街。'+n+'ページ、まだ書かれていない言葉'+city.unwritten.length+'。';
  if(kind==='vast')return '端の見えない街。'+n+'ページ、端から端まで'+steps+'歩。';
  return city.forks?'道が分かれる街。'+n+'ページ、いちばん長い道は'+steps+'歩。':'道が一本だけの街。'+n+'ページ、端から端まで'+steps+'歩。';
}
// What the copy icon in the head copies: the city the traveller is in, as one text for ChatGPT
// (owner, 2026-12-31). Every page, oldest first: title, address, day written, which pages of the
// city it points at, which unwritten words it points at, and the opening the shelf keeps. Then
// the unwritten words, each with the pages that point at it. The text says the city was cut out
// by following links and not by the writer. It asks what each page does in the city, what the
// city says as a whole, what was to be written under each unwritten word, what the pages rely on
// without saying, and for the one page the city lacks: a title and three sentences. The answer
// is not fixed to an unwritten word, and a page that already does the work is to be named
// instead of a new one. The screen itself says none of this. Of the city whose ends are out of
// sight only the fold the traveller stands at is carried, and the text says it is a part.
// The Reader calls no model and sends nothing.
const dayOf=created=>created>0?new Date((created+9*3600)*1000).toISOString().slice(0,10):'';
export function cityPrompt(city,urlOf=()=>'',fold){
  const book=city?.book??[];if(book.length<2)return '';
  const part=city.kind==='vast';
  const here=part?new Set(facePages(city,fold??Math.floor(folds(city)/2)).flat().map(page=>page.id)):null;
  const pages=book.map((page,k)=>({...page,k})).filter(page=>!here||here.has(page.id));
  if(pages.length<2)return '';
  const n=pages.length,number=new Map(pages.map((page,i)=>[page.k,i+1])),unwritten=new Map();
  const blocks=pages.map((page,i)=>{
    const inside=page.to.filter(k=>number.has(k)).map(k=>number.get(k)),outside=page.to.filter(k=>!number.has(k)).map(k=>book[k].title);
    for(const word of page.words){const key=titleKey(word);if(!unwritten.has(key))unwritten.set(key,{word,from:[]});unwritten.get(key).from.push(i+1)}
    return [(i+1)+'. 「'+page.title+'」',urlOf(page),dayOf(page.created)&&'書いた日 '+dayOf(page.created),
      '指しているページ '+(inside.length?inside.join('、'):'なし'),
      outside.length&&'指している、ここに載せていない街のページ '+outside.map(title=>'「'+title+'」').join(''),
      page.words.length&&'指している、まだ書かれていない言葉 '+page.words.map(word=>'［'+word+'］').join(''),
      page.excerpt.replace(/\s*\n\s*/g,' ').trim()||'（本文抜粋なし）'].filter(Boolean).join('\n');
  });
  const words=[...unwritten.values()].sort((a,b)=>b.from.length-a.from.length||(a.word<b.word?-1:1)),town=part?'街のこの一角':'この街';
  return [
    '次の '+n+' ページは、一人の書き手が別々の日に書いたものです。'+(part
      ?'この書き手のページのうち '+city.n+' ページは、互いへのリンクをたどると一つにつながります。ここではこのまとまりを「街」と呼びます。街が大きいので、ここに載せるのは、その中で隣り合う '+n+' ページだけです。'
      :'この '+n+' ページは、互いへのリンクをたどると一つにつながり、書き手のほかのページとはつながっていません。ここではこのまとまりを「街」と呼びます。')
      +'街を区切ったのは本人ではなく、リンクをたどった結果です。ページは古い順に並んでいます。「指しているページ」の数字は、この並びの番号です。# で始まる語はタグで、リンクと同じ働きをします。> で始まる抜粋は、書き手がほかの人の文を写したものです。',
    ...blocks,
    words.length?[(part?'ここに載せたページ':'この街のページ')+'が指しているのに、まだ書かれていない言葉が '+words.length+' あります。リンクだけがあり、ページはありません。',...words.map(one=>'［'+one.word+'］ 指しているページ '+one.from.join('、'))].join('\n')
      :(part?'ここに載せたページ':'この街')+'には、指しているのにまだ書かれていない言葉はありません。',
    '題名の印象ではなく、抜粋の具体的な記述と、どのページがどのページを指しているかに沿って読んでください。',
    '1. ページごとに、'+town+'の中でしている仕事を一行で示してください。ほかのページの前提を置いているのか、言い換えているのか、例を出しているのか、別の話を持ち込んでいるのか。',
    '2. '+town+'は、全体で何を言おうとしていますか。一つの文で言い切ってください。その言い切りに入らないページは、無理になじませず、外れたまま挙げてください。',
    words.length?'3. まだ書かれていない言葉のそれぞれについて、指しているページの書き方から、そこに何が書かれるはずだったかを一行で示してください。読み取れないものは、資料不足としてください。'
      :'3. リンクがあるのに、指す側と指される側で話がつながっていない所を挙げてください。なければ、ないと示してください。',
    '4. どのページも言葉にしていないのに、二つ以上のページが当てにしている前提を一つ挙げてください。どのページのどの記述が当てにしているかを添えてください。',
    '5. '+town+'に欠けている一ページを、一つだけ選んでください。'+(words.length?'3 の言葉の一つでも、':'')+'4 の前提でも、どちらでもないものでもかまいません。題名と、本文を三文で書いてください。そのページが、上のどのページから指され、どのページを指すのかを番号で示してください。上のページのどれかがすでにその役をしているなら、新しく作らずに、その番号を挙げてください。',
    'ページから読み取れることと、あなたの仮説を区別してください。抜粋は書き出しだけです。抜粋にない内容は、資料不足として扱ってください。'
  ].join('\n\n');
}
// The order of the journey. The traveller does not choose: the kinds take turns, in an order
// drawn for this visit, so that two cities of one kind do not follow each other while others wait.
export function journey(cities,random=Math.random){
  const shuffle=list=>{for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list};
  const byKind=new Map();
  cities.forEach((city,i)=>{if(!byKind.has(city.kind))byKind.set(city.kind,[]);byKind.get(city.kind).push(i)});
  const queues=shuffle([...byKind.values()].map(shuffle)),order=[];
  let last=-1;
  while(queues.some(queue=>queue.length)){
    // the fullest queue that is not the one just used; when only one is left, it goes on
    let pick=-1;
    queues.forEach((queue,i)=>{if(queue.length&&i!==last&&(pick<0||queue.length>queues[pick].length))pick=i});
    if(pick<0)pick=last;
    order.push(queues[pick].pop());last=pick;
  }
  return order;
}

// ---- the papers -----------------------------------------------------------------------------
// A scene is {W,H,layers,anchors,text}. A layer is one sheet: {press,tone,lift,around,shapes,box}.
// shapes: [{points:[x,y,…],hole}] — a hole is cut out of the sheet (a window, an arch).
// press: the sheet is not laid; only its outline is pressed into the paper under it.
// anchors: [{id,x,y}] where a page stands, or {word,pages,x,y} for a word not yet written.
export const FRAME={wide:{W:1440,H:900},narrow:{W:390,H:520}};
const sheet=(tone,lift,extra={})=>({press:false,tone,lift,around:false,shapes:[],...extra});
const poly=(layer,points,hole=false)=>{layer.shapes.push({points:points.flat(),hole})};
const rect=(layer,x0,y0,x1,y1,hole=false)=>poly(layer,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],hole);
function boxed(layer){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const shape of layer.shapes)if(!shape.hole)for(let i=0;i<shape.points.length;i+=2){
    const x=shape.points[i],y=shape.points[i+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  layer.box=[x0,y0,x1,y1];return layer;
}
// A building as one mass: from its foot (bx,by) along the angle, in steps. No roof, no dome:
// 'taper' narrows, 'spire' narrows to a point, 'corbel' widens upward and may stand on legs.
function mass(layer,bx,by,w,h,angle,r,{slits=true,style='taper'}={}){
  const ux=Math.cos(angle),uy=Math.sin(angle),vx=-uy,vy=ux,T=(a,b)=>[bx+ux*a+vx*b,by+uy*a+vy*b];
  const between=(a,b)=>a+(b-a)*r();
  let steps=style==='flat'?1:[1,2,2,3][Math.floor(r()*4)],half=w/2,off=0,lo=-12,leg=null;
  let cuts=Array.from({length:steps-1},()=>between(.45,.9)).sort((a,b)=>a-b);
  if(style==='spire')cuts=[between(.42,.58),between(.72,.86)];
  if(style==='corbel'){
    half*=.62;steps=[2,2,3][Math.floor(r()*3)];cuts=Array.from({length:steps-1},()=>between(.3,.88)).sort((a,b)=>a-b);
    if(r()<.6)leg=[between(.08,.2)*h,half*between(.3,.5)];
  }
  cuts.push(1);
  cuts.forEach((cut,index)=>{
    const hi=h*cut;
    poly(layer,[T(lo-2,off-half),T(hi,off-half),T(hi,off+half),T(lo-2,off+half)]);
    if(leg&&!index)poly(layer,[T(-14,-leg[1]),T(leg[0],-leg[1]),T(leg[0],leg[1]),T(-14,leg[1])],true);
    if(slits){
      const columns=Math.max(1,Math.floor(half*2/13));
      for(let c=0;c<columns;c++){
        if(r()<.45)continue;
        const b=off-half+(c+.5)*(2*half)/columns;let a0=Math.max(lo+10,6)+between(0,14);
        while(a0+9<hi-6){const a1=Math.min(a0+between(7,22),hi-6);poly(layer,[T(a0,b-1.6),T(a1,b-1.6),T(a1,b+1.6),T(a0,b+1.6)],true);a0=a1+between(8,26)}
      }
    }
    lo=hi-1;
    const shrink=style==='corbel'?between(1.06,1.26):style==='spire'?between(.45,.62):between(.55,.8);
    if(style!=='spire')off+=(r()*2-1)*half*(1-shrink);
    half*=shrink;
  });
}
// A rounded opening with a little unevenness, so that it is not a drawn circle.
function opening(cx,cy,rx,ry,r,count=140){
  const p=[r()*6.3,r()*6.3,r()*6.3],points=[];
  for(let i=0;i<count;i++){
    const t=i/count*Math.PI*2,k=1+.05*Math.sin(2*t+p[0])+.035*Math.sin(3*t+p[1])+.02*Math.sin(5*t+p[2]),c=Math.cos(t),s=Math.sin(t);
    points.push([cx+rx*k*Math.sign(c)*Math.abs(c)**(2/2.6),cy+ry*k*Math.sign(s)*Math.abs(s)**(2/2.6)]);
  }
  return points;
}
const UP=-Math.PI/2;

// みなが一つを指す街: the city stands on the inside of a bowl, and everything in it points at the middle.
function gather(city,narrow){
  const {W,H}=FRAME[narrow?'narrow':'wide'],r=rng(city.seed),cx=W*.5,cy=H*(narrow?.5:.52),u=narrow?W/620:1;
  const towers=city.pages.slice(1),rings=Math.min(3,Math.max(1,Math.ceil(towers.length/4)));
  const shapes=[[W*.215,H*.255,.12,[70,150],[25,42]],[W*.335,H*.40,.42,[130,250],[38,65]],[W*.485,H*.585,.82,[230,380],[62,100]]]
    .slice(3-rings).map(ring=>narrow?[ring[0]*1.4,ring[1]*.86,ring[2],ring[3],ring[4]]:ring);
  // towers are shared out from the far ring; a crowded ring keeps its towers thin
  const share=shapes.map((_,i)=>Math.floor(towers.length/rings)+(i<towers.length%rings?1:0)),layers=[],anchors=[{...city.pages[0],x:cx,y:cy}];
  let next=0;
  shapes.forEach(([rx,ry,tone,length,width],i)=>{
    const layer=sheet(tone,7+i*4,{around:true}),edge=opening(cx,cy,rx,ry,r),count=share[i],start=r();
    rect(layer,-60,-60,W+60,H+60);poly(layer,edge,true);
    for(let j=0;j<count;j++){
      const [px,py]=edge[Math.floor(((start+(j+(r()-.5)*.44)/count)%1+1)%1*edge.length)],angle=Math.atan2(cy-py,cx-px);
      const long=(length[0]+(length[1]-length[0])*r())*u,wide=(width[0]+(width[1]-width[0])*r())*u*Math.min(1,6/count);
      mass(layer,px-Math.cos(angle)*6,py-Math.sin(angle)*6,wide,long,angle,r,{style:'spire'});
      anchors.push({...towers[next++],x:px+Math.cos(angle)*long*.45,y:py+Math.sin(angle)*long*.45});
    }
    layers.push(layer);
  });
  return {W,H,layers:layers.map(boxed),anchors,text:{x:cx,y:cy,w:narrow?190:330,ink:'ink',middle:true}};
}
// 道が一本だけの街: one gate behind another. Each sheet is one page; the way runs into the paper.
function line(city,narrow){
  const {W,H}=FRAME[narrow?'narrow':'wide'],r=rng(city.seed),n=city.n,layers=[],anchors=[];
  for(let i=n-1;i>=0;i--){   // far sheets first
    const f=n>1?i/(n-1):0,e=f**.72,aside=city.aside?.[i]?(i%2?1:-1):0;
    const gx=W*(.5+(narrow?.05:.075)*Math.sin(f*4.4+.6)*(1-.3*f)+aside*.05*(1-e)),gw=W*((narrow?.66:.5)*(1-e)**1.25+(narrow?.08:.04));
    const floor=H*(.95-.37*e),top=H*(-.12+.5*e),layer=sheet(1-e*.93,5+9*(1-f));
    for(const side of [-1,1]){
      const xIn=gx+side*gw/2,xOut=side<0?-40:W+40,span=Math.abs(xOut-xIn),steps=Math.max(2,Math.floor(span/(W*.07)));
      let x=xIn,y=top+r()*30*(1-f*.5);const points=[[xIn,floor+4],[x,y]];
      for(let s=0;s<steps;s++){x+=side*span/steps;points.push([x,y]);y=Math.max(y+(r()*130-70)*(1-f*.65),top-60);points.push([x,y])}
      points.push([xOut,floor+4]);poly(layer,points);
      const columns=Math.floor(span/(30+26*(1-f)));
      for(let c=0;c<columns;c++){
        if(r()<.5)continue;
        const sx=xIn+side*(c+.6)*span/Math.max(1,columns),half=1.7*(1-f*.5);let sy=top+90*(1-f*.5)+r()*60;
        while(sy<floor-40){const long=(10+24*r())*(1-f*.6);rect(layer,sx-half,sy,sx+half,sy+long,true);sy+=long+(16+44*r())*(1-f*.5)}
      }
    }
    rect(layer,-40,floor,W+40,H+80);
    layers.push(layer);
    anchors.unshift({...city.pages[i],x:gx-gw/2-(narrow?14:30)*(1-f*.6),y:floor-(narrow?40:70)*(1-f*.7)});
  }
  // the sentence lies on the nearest sheet, left of the way
  return {W,H,layers:layers.map(boxed),anchors,text:{x:narrow?16:40,y:H*.64,w:narrow?90:250,ink:'cream'}};
}
// 建っていない家のほうが多い街: the words not yet written are pressed into the paper, wider than what stands.
function unbuilt(city,narrow){
  const {W,H}=FRAME[narrow?'narrow':'wide'],r=rng(city.seed),u=narrow?.5:1,base=H*(narrow?.84:.86),built=city.n,words=city.unwritten;
  const pressed=sheet(0,0,{press:true,depth:.2}),anchors=[],crowd=Math.min(1,9/words.length);
  words.forEach((word,i)=>{
    const x=W*(.04+.92*(i+.5)/words.length)+(r()*36-18)*u,h=(.34+.36*r())*H*(narrow?.8:1),w=(78+72*r())*u*Math.max(.35,crowd);
    mass(pressed,x,base+10,w,h,UP+(r()*.06-.03),r,{slits:false,style:'corbel'});
    anchors.push({word:word.word,pages:word.pages,x,y:base-h*.55});
  });
  const order=Array.from({length:built},(_,i)=>i).sort((a,b)=>Math.abs(b-(built-1)/2)-Math.abs(a-(built-1)/2));
  const groups=[order.slice(0,Math.ceil(built/3)),order.slice(Math.ceil(built/3),Math.ceil(built*2/3)),order.slice(Math.ceil(built*2/3))];
  const layers=[pressed],room=Math.min(1,5/built);
  groups.forEach((group,g)=>{
    if(!group.length)return;
    const layer=sheet(.45+g*.2,6+g*3);
    for(const i of group){
      const x=W*((narrow?.14:.3)+(narrow?.72:.4)*(i+.5)/built)+(r()*28-14)*u*room,h=(.2+.2*r())*H*(narrow?.8:1),w=(70+50*r())*u*Math.max(.4,room);
      mass(layer,x,base+10,w,h,UP+(r()*.04-.02),r,{style:'corbel'});
      anchors.push({...city.pages[i],x,y:base-h*.5});
    }
    layers.push(layer);
  });
  const ground=sheet(.98,9),edge=[[-40,base+6]];
  for(let t=0;t<=12;t++)edge.push([W*t/12,base-Math.sin(t/12*Math.PI)*H*.018+4]);
  edge.push([W+40,base+6],[W+40,H+80],[-40,H+80]);poly(ground,edge);layers.push(ground);
  return {W,H,layers:layers.map(boxed),anchors,text:{x:narrow?16:40,y:narrow?10:44,w:narrow?300:620,ink:'ink'}};
}
// 互いを指し合う街: the sheets lie over one another in a ring, and none of them is the top one.
function ring(city,narrow){
  const {W,H}=FRAME[narrow?'narrow':'wide'],r=rng(city.seed),n=Math.max(3,city.n),cx=W*(narrow?.5:.6),cy=H*(narrow?.5:.5),R=Math.min(W,H)*(narrow?.3:.25);
  const corner=i=>[cx+R*Math.cos(UP+i*Math.PI*2/n+.2),cy+R*.92*Math.sin(UP+i*Math.PI*2/n+.2)],layers=[],anchors=[];
  for(let i=0;i<n;i++){
    const [x0,y0]=corner(i),[x1,y1]=corner(i+1),angle=Math.atan2(y1-y0,x1-x0),long=Math.hypot(x1-x0,y1-y0)*1.16;
    const layer=sheet([.46,.6,.52,.68,.56][i%5],7);
    mass(layer,x0-Math.cos(angle)*long*.07,y0-Math.sin(angle)*long*.07,R*(.3+.08*r())*Math.min(1,5/n+.2),long,angle,rng(city.seed+i*7),{style:'flat'});
    layers.push(layer);
    if(city.pages[i])anchors.push({...city.pages[i],x:(x0+x1)/2,y:(y0+y1)/2});
  }
  // the first sheet is laid once more, only where it meets the last, so that the ring closes
  const [x0,y0]=corner(0);
  layers.push({...layers[0],again:{x:x0,y:y0,r:R*.55},grain:0});
  return {W,H,layers:layers.map(boxed),anchors,text:{x:narrow?16:110,y:narrow?H*.86:H*.4,w:narrow?358:360,ink:'ink'}};
}
// 二軒だけの街: two sheets on a wide paper. Only the one that points has windows, on the side of the other.
function pair(city,narrow){
  const {W,H}=FRAME[narrow?'narrow':'wide'],r=rng(city.seed),u=narrow?.62:1,base=H*(narrow?.72:.7),xa=W*(narrow?.4:.56),xb=W*(narrow?.62:.66);
  const windows=(layer,x,w,h,side)=>{
    let y=base-h*.88;
    while(y<base-30*u){
      const long=(10+14*r())*u;rect(layer,x+side*(w/2-15*u),y,x+side*(w/2-11.5*u),y+long,true);
      if(r()<.5)rect(layer,x+side*(w/2-26*u),y+4*u,x+side*(w/2-22.5*u),y+long*.7,true);
      y+=long+(10+12*r())*u;
    }
  };
  const pointed=sheet(.34,7),hb=250*u,wb=62*u;
  poly(pointed,[[xb-wb/2,base],[xb-wb/2+5*u,base-hb],[xb+wb/2,base-hb*.93],[xb+wb/2,base]]);
  if(city.mutual)windows(pointed,xb,wb,hb*.93,-1);
  const pointing=sheet(.78,9),ha=320*u,wa=70*u;
  poly(pointing,[[xa-wa/2,base],[xa-wa/2,base-ha*.95],[xa+wa/2-4*u,base-ha],[xa+wa/2,base]]);
  windows(pointing,xa,wa,ha,1);
  return {W,H,layers:[pointed,pointing].map(boxed),text:{x:narrow?16:110,y:narrow?H*.82:H*.4,w:narrow?358:360,ink:'ink'},
    anchors:[{...city.pages[0],x:xa,y:base-ha*.5},{...city.pages[1],x:xb,y:base-hb*.5}]};
}
// 端の見えない街: one long sheet, folded. It crosses the paper once and leaves it at both ends;
// only the face the traveller stands at can be read. A pair of faces holds FACE pages.
export const FACE=[13,4],HERE=8;
export const folds=city=>Math.ceil(city.n/(FACE[0]+FACE[1]));
export function facePages(city,fold){
  const start=fold*(FACE[0]+FACE[1]);
  return fold<0||fold>=folds(city)?[[],[]]:[city.pages.slice(start,start+FACE[0]),city.pages.slice(start+FACE[0],start+FACE[0]+FACE[1])];
}
// at: which fold the traveller stands at (may be between two while the sheet is turned).
function vast(city,narrow,at=Math.floor(folds(city)/2)){
  const {W,H}=FRAME[narrow?'narrow':'wide'],q=narrow?W/760:1,ratio=.93,S0=1.5,layers=[],anchors=[];
  const [A,a,B,b]=narrow?[92,150,30,30]:[150,150,50,30],X0=narrow?-.16*W:-.09*W,Y0=narrow?H*1.05:H*1.07;
  const whole=Math.floor(at),part=(at-whole)*2,scale=u=>S0*ratio**u*q;
  const fold=u=>{const g=S0*(1-ratio**u)/(1-ratio*ratio)*q;return [X0+(A+ratio*B)*g,Y0-(a-ratio*b)*g]};
  for(let k=34;k>=-6;k--){   // far faces first
    const u=k-part,even=k-(k&1),[ex,ey]=fold(even-part),se=scale(even-part),front=!(k&1);
    const [x0,y0]=front?[ex,ey]:[ex+se*A,ey-se*a],[x1,y1]=front?[ex+se*A,ey-se*a]:fold(even+2-part);
    if(Math.max(x0,x1)<-80||Math.min(x0,x1)>W+80||Math.max(y0,y1)<-200)continue;
    const sa=scale(u),sb=scale(u+1),ha=150*sa,hb=150*sb,paper=(even-HERE)/2+whole,pages=facePages(city,paper)[front?0:1];
    const here=front&&Math.abs(u-HERE)<1,r=rng(city.seed+paper*31+(front?0:17)),f=Math.min(1,Math.max(0,u/24));
    const layer=sheet(here?.86:.8-.62*f+(front?0:.14),3+6*(1-f),{grain:((paper*2+(front?0:1))%17+17)%17+3});
    poly(layer,[[x0,y0],[x1,y1],[x1,y1-hb],[x0,y0-ha]]);
    pages.forEach((page,j)=>{
      const t=(j+.5+(r()-.5)*.5)/pages.length,bx=x0+(x1-x0)*t,by=y0+(y1-y0)*t-(ha+(hb-ha)*t),s=sa+(sb-sa)*t;
      const w=Math.abs(x1-x0)/pages.length*(.7+.35*r()),h=(18+56*r())*s;
      rect(layer,bx-w/2,by-h,bx+w/2,by+Math.abs(y1-y0)/pages.length+4*s);
      if(r()<.4){const w2=w*(.35+.25*r());rect(layer,bx-w2/2,by-h*(1.2+.3*r()),bx+w2/2,by)}
      if(here){   // only here are the windows cut
        let y=by-h+7*s;const foot=by+(ha+(hb-ha)*t)-16*s;
        while(y<foot){const long=(8+12*r())*s;if(r()<.7)rect(layer,bx-1.8*s,y,bx+1.8*s,y+long,true);y+=long+(8+10*r())*s}
        anchors.push({...page,x:bx,y:by+(ha+(hb-ha)*t)*.4});
      }
    });
    layers.push(layer);
  }
  return {W,H,layers:layers.map(boxed),anchors,text:{x:narrow?16:110,y:narrow?12:H*.12,w:narrow?300:330,ink:'ink'}};
}
// The plain between two cities: the base paper itself. The pages of no city are pressed into it,
// a few near ones large and with their titles, the far ones shallower until the paper takes them.
// Not every page is set down: the count is said in words.
export function plain(lone,narrow,seed=9){
  const {W,H}=FRAME[narrow?'narrow':'wide'],r=rng(seed),u=narrow?W/700:1,layers=[],titles=[];
  if(!lone.length)return {W,H,layers,titles,anchors:[]};
  const bands=[[46,.36,.47,10,26,7,14,.045],[22,.47,.6,24,60,14,28,.085],[9,.6,.76,60,130,30,54,.14]];
  let left=lone.length;
  const near=Math.min(narrow?3:5,left);left-=near;
  for(const [count,y0,y1,h0,h1,w0,w1,depth] of [...bands].reverse()){   // nearer bands take their share first
    const layer=sheet(0,0,{press:true,depth});
    for(let i=Math.min(count,left);i>0;i--,left--)
      mass(layer,(r()*1.1-.05)*W,(y0+(y1-y0)*r())*H,(w0+(w1-w0)*r())*u,(h0+(h1-h0)*r())*u,UP+(r()*.06-.03),r,{slits:false});
    if(layer.shapes.length)layers.unshift(layer);
  }
  // the near ones are drawn from the whole plain, so a different few stand near on another passage;
  // a title that fits beside its neighbours is preferred; titles stand clear below the pressings, on two rows by turns. Each is its own pressing, with its title.
  const fits=narrow?11:16,short=lone.filter(page=>page.title.length<=fits),pool=short.length>=near?short:lone;
  const picked=[];for(let i=0;i<near;i++){let j;do j=Math.floor(r()*pool.length);while(picked.includes(j));picked.push(j)}
  picked.forEach((j,i)=>{
    const half=Math.min(pool[j].title.length,fits+4)*(narrow?15:21)*.52+8;
    const x=Math.min(W-half,Math.max(half,(.12+.76*(i+.5)/near+(r()*.04-.02))*W)),y=(narrow?.74:.8)*H,h=(.22+.18*r())*H;
    const title={...pool[j],x,y:y+(narrow?18:30)+(i%2?(narrow?26:38):0)},front=sheet(0,0,{press:true,depth:.2,title});
    mass(front,x,y,(90+40*r())*u,h,UP+(r()*.04-.02),r,{slits:false,style:'corbel'});
    layers.push(front);titles.push({...title,top:y-h});
  });
  return {W,H,layers:layers.map(boxed),titles,anchors:[]};
}
const SCENES={gather,line,unbuilt,ring,pair,vast};
export function cityScene(city,narrow=false,at){return SCENES[city.kind](city,!!narrow,at)}

// ---- the passage ----------------------------------------------------------------------------
// Leaving: the sheets are drawn out one at a time, the nearest first, and the plain shows.
// Arriving: the sheets of the next city come in one at a time, the farthest first.
export const PASSAGE={leave:1.2,stagger:.4,plain:.9,arrive:1.1,spread:1.8,fold:1.1};
export const ease=p=>p<=0?0:p>=1?1:p*p*(3-2*p);
// from, to: how many sheets the city left and the city reached have (0: the plain itself).
export function passage(from,to){
  const out=from?PASSAGE.leave+PASSAGE.stagger*(Math.min(from,6)-1):0,begin=out*.6+PASSAGE.plain;
  return {out,begin,total:to?begin+(to>1?PASSAGE.spread:0)+PASSAGE.arrive:begin};
}
// How deep the plain is pressed at time t: it comes up as the sheets go and sinks as they come.
export function plainDepth(t,{out,begin,total},from,to){
  const up=from?ease(t/(out*.7+.01)):1,down=to?1-ease((t-begin)/((total-begin)*.8)):1;
  return up*down;
}
// Where sheet `index` of `count` is at time t: [how far it is drawn away (0 lying, 1 gone), whether it is there].
export function sheetLeaving(index,count,t){
  const goes=Math.min(count,6),rank=Math.floor((count-1-index)*goes/count);   // the nearest first, in at most six goes
  const p=ease((t-rank*PASSAGE.stagger)/PASSAGE.leave);
  return [p*p,p<1];
}
export function sheetArriving(index,count,t,begin){
  const p=ease((t-begin-(count>1?index/count*PASSAGE.spread:0))/PASSAGE.arrive);
  return [(1-p)**2,p>0];
}
