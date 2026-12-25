// 銀河: the pages that links hold together, and how those galaxies formed day by day.
// A galaxy is made by its members' links, not by an observer; a line an observer draws is a 星座.
// The model is pure. data/galaxy.json holds stars in order of birth, lines in order of
// appearance and one frame of positions per epoch; everything here is read from those facts.

const byTitle=(a,b)=>a.localeCompare(b,'ja');
export const normalize=text=>text.replace(/_/g,' ').normalize('NFKC').trim().toLowerCase();

export function validGalaxyData(data){
  return data?.schemaVersion===1&&[data.days,data.stars,data.lines,data.frames].every(Array.isArray)&&
    data.frames.length===data.days.length&&Number.isFinite(data.width)&&Number.isFinite(data.height);
}

// books: data/shelf.json (optional, for excerpts); reviewed: ids that open in 試読;
// tidy(title,excerpt) -> {text,quote} reads the stored notation, as 図鑑 does.
export function galaxyModel(data,books=null,reviewed=new Set(),tidy=(title,excerpt)=>({text:excerpt,quote:false})){
  if(!validGalaxyData(data))throw Error('Invalid galaxy');
  const excerpts=new Map((books??[]).map(book=>[book.id,book.excerpt]));
  const stars=data.stars.map(([id,title,epoch],index)=>({index,id,title,epoch,key:normalize(title),
    excerpt:tidy(title,excerpts.get(id)??'').text,reviewed:reviewed.has(id)}));
  const lines=data.lines.map(([a,b,epoch,cited])=>({a,b,epoch,cited:cited===1}));
  // Stars and lines are sorted by epoch, so those present at an epoch are a prefix.
  const prefix=list=>data.days.map((_,epoch)=>{let n=0;while(n<list.length&&list[n].epoch<=epoch)n++;return n});
  return {days:data.days,width:data.width,height:data.height,frames:data.frames,stars,lines,
    starCount:prefix(stars),lineCount:prefix(lines),cache:new Map()};
}

export const lastEpoch=model=>model.days.length-1;
export const clampEpoch=(model,value)=>Math.max(0,Math.min(lastEpoch(model),Math.round(Number(value))||0));

// The sky of one epoch: who is linked to whom, and which galaxy each star belongs to.
// A galaxy is called by its star with the most lines, as a network is on the rail.
export function skyAt(model,epoch){
  const at=clampEpoch(model,epoch);
  if(model.cache.has(at))return model.cache.get(at);
  const stars=model.starCount[at],lines=model.lineCount[at];
  const near=Array.from({length:stars},()=>[]);
  for(let i=0;i<lines;i++){const {a,b}=model.lines[i];near[a].push(b);near[b].push(a)}
  const group=new Int32Array(stars).fill(-1),galaxies=[];
  for(let first=0;first<stars;first++){
    if(group[first]>=0||!near[first].length)continue;
    const members=[first];group[first]=galaxies.length;
    for(const member of members)for(const next of near[member])if(group[next]<0){group[next]=galaxies.length;members.push(next)}
    const hub=members.reduce((best,i)=>near[i].length>near[best].length||
      (near[i].length===near[best].length&&byTitle(model.stars[i].title,model.stars[best].title)<0)?i:best);
    galaxies.push({hub,members,lines:members.reduce((sum,i)=>sum+near[i].length,0)/2});
  }
  // Renumber by size so that a star's group is its galaxy's rank.
  const order=galaxies.map((_,i)=>i).sort((p,q)=>galaxies[q].members.length-galaxies[p].members.length||
    byTitle(model.stars[galaxies[p].hub].title,model.stars[galaxies[q].hub].title));
  const rank=new Int32Array(order.length);order.forEach((old,now)=>{rank[old]=now});
  for(let i=0;i<stars;i++)if(group[i]>=0)group[i]=rank[group[i]];
  const sky={epoch:at,day:model.days[at],stars,lines,near,group,galaxies:order.map(i=>galaxies[i]),
    single:stars-galaxies.reduce((sum,c)=>sum+c.members.length,0),
    newStars:stars-(at?model.starCount[at-1]:0),newLines:lines-(at?model.lineCount[at-1]:0)};
  model.cache.set(at,sky);
  return sky;
}

export function dayLabel(day){
  const [year,month,date]=day.split('-').map(Number);
  return year+'年'+month+'月'+date+'日';
}
export function summary(sky){
  return dayLabel(sky.day)+'　星 '+sky.stars+' · 線 '+sky.lines+' · 銀河 '+sky.galaxies.length+' · 結ばれていない星 '+sky.single;
}

// Stars of the epoch whose title contains the term: exact first, then leading, then by title.
export function searchStars(model,sky,term,limit=10){
  const key=normalize(term);
  if(!key)return {matches:[],more:0};
  const found=model.stars.slice(0,sky.stars).filter(star=>star.key.includes(key)).sort((a,b)=>
    Number(b.key===key)-Number(a.key===key)||Number(b.key.startsWith(key))-Number(a.key.startsWith(key))||byTitle(a.title,b.title));
  return {matches:found.slice(0,limit),more:Math.max(0,found.length-limit)};
}

// What can be said of one star at one epoch, in words.
export function describeStar(model,sky,index){
  const star=model.stars[index];
  if(!star||index>=sky.stars)return null;
  const neighbours=sky.near[index].map(i=>model.stars[i]).sort((a,b)=>byTitle(a.title,b.title));
  const galaxy=sky.group[index]>=0?sky.galaxies[sky.group[index]]:null;
  return {star,born:dayLabel(model.days[star.epoch]),neighbours,
    galaxy:galaxy&&{name:model.stars[galaxy.hub].title,stars:galaxy.members.length,isHub:galaxy.hub===index}};
}

// What became of the galaxies from one epoch to the next, newest first. A galaxy descends from the
// earlier galaxy that gave it the most stars; the others it holds were absorbed. Its centre is its
// star with the most lines, so a centre can change while the galaxy goes on; that is told only of
// galaxies of at least RECENTRE_MIN_STARS, because among two or three stars it is a tie broken by title.
export const RECENTRE_MIN_STARS=5;
export function chronicle(model){
  const events=[],name=(sky,galaxy)=>model.stars[galaxy.hub].title;
  for(let epoch=1;epoch<model.days.length;epoch++){
    const before=skyAt(model,epoch-1),now=skyAt(model,epoch),merged=[],recentred=[],founded=[];
    for(const galaxy of now.galaxies){
      const parts=new Map();
      for(const i of galaxy.members)if(i<before.stars&&before.group[i]>=0)parts.set(before.group[i],(parts.get(before.group[i])??0)+1);
      const sources=[...parts.keys()].sort((p,q)=>before.galaxies[q].members.length-before.galaxies[p].members.length||p-q).map(i=>before.galaxies[i]);
      if(!sources.length){founded.push({name:name(now,galaxy),stars:galaxy.members.length});continue}
      const [main,...absorbed]=sources;
      if(absorbed.length)merged.push({into:name(now,galaxy),stars:galaxy.members.length,
        from:[main,...absorbed].map(source=>({name:name(before,source),stars:source.members.length}))});
      if(main.hub!==galaxy.hub&&galaxy.members.length>=RECENTRE_MIN_STARS)recentred.push({from:name(before,main),to:name(now,galaxy),stars:galaxy.members.length});
    }
    if(merged.length||recentred.length||founded.length)events.push({epoch,day:model.days[epoch],merged,recentred,founded});
  }
  return events.reverse();
}

// Positions between two frames. A star absent from `from` stands at its place in `to`.
export function tween(from,to,progress,out=new Float32Array(to.length)){
  const t=Math.max(0,Math.min(1,progress)),eased=t*t*(3-2*t);
  for(let k=0;k<to.length;k++)out[k]=k<from.length?from[k]+(to[k]-from[k])*eased:to[k];
  return out;
}

// View transform helpers: screen = field*scale + offset.
export function fitView(model,width,height,margin=16){
  const scale=Math.max(.02,Math.min((width-2*margin)/Math.max(model.width,1),(height-2*margin)/Math.max(model.height,1),1.6));
  return {scale,x:(width-model.width*scale)/2,y:(height-model.height*scale)/2,fit:scale};
}
export function zoomView(view,factor,x,y){
  const scale=Math.min(6,Math.max(view.fit/2,.02,view.scale*factor));
  return {...view,scale,x:x-(x-view.x)*scale/view.scale,y:y-(y-view.y)*scale/view.scale};
}
export function nearestStar(positions,count,view,x,y,reach){
  let best=-1,distance=reach;
  for(let i=0;i<count;i++){
    const d=Math.hypot(positions[2*i]*view.scale+view.x-x,positions[2*i+1]*view.scale+view.y-y);
    if(d<distance){best=i;distance=d}
  }
  return best;
}
