// 海線 (#seatrain, prototype): a train that crosses a shallow sea and does not come back.
// A station is a page and the track is a link: from the page boarded, the first link is taken,
// one station at a time, never to a station already passed, six times at most. What stands off
// the track is what was not joined: pages written within half an hour of a station's page and
// linked to nothing, the links not taken, and the words not yet written.
// Pure: no DOM, no clock. Titles compare as Cosense does (case, spaces and underscores ignored).
export const SEATRAIN_SPEC=Object.freeze({stations:6,nearSeconds:1800,houses:5,riders:3,sectionSeconds:40,dwellSeconds:5,signs:3,branches:2});
const S=SEATRAIN_SPEC;
export const norm=title=>String(title??'').toLowerCase().replace(/[\s_]+/g,'');
const KAN=['〇','一','二','三','四','五','六','七','八','九','十'];
export const kan=n=>n>=0&&n<=10?KAN[n]:String(n);
export const stationName=i=>i===0?'乗った駅':kan(i)+'つ目の駅';

// {pages, out, into, lonely}: every page of the shelf, the links each one writes in the order
// written (to a page, or to a word that has no page yet), who links to it, and the pages that
// are joined to nothing, by the time they were made.
export function trainIndex(books,railway){
  const pages=new Map(),byKey=new Map();
  for(const book of books??[]){
    if(!book?.id||pages.has(book.id))continue;
    const page={id:book.id,title:String(book.title??''),created:Number(book.created)||0,lit:String(book.excerpt??'').trim().length>0,excerpt:String(book.excerpt??'').trim()};
    pages.set(page.id,page);const key=norm(page.title);if(key&&!byKey.has(key))byKey.set(key,page);
  }
  const out=new Map(),into=new Map();
  for(const entry of railway??[]){
    const from=pages.get(entry?.id);if(!from)continue;
    const seen=new Set([norm(from.title)]),links=[];
    for(const title of entry.links??[]){
      const key=norm(title);if(!key||seen.has(key))continue;seen.add(key);
      const to=byKey.get(key)??null;links.push({title:to?to.title:String(title),id:to?to.id:null});
      if(to){if(!into.has(to.id))into.set(to.id,new Set());into.get(to.id).add(from.id)}
    }
    out.set(from.id,links);
  }
  const joined=id=>(into.get(id)?.size??0)>0||(out.get(id)??[]).some(link=>link.id);
  const lonely=[...pages.values()].filter(page=>!joined(page.id)).sort((a,b)=>a.created-b.created||(a.id<b.id?-1:1));
  return {pages,out,into,lonely};
}
const onward=(index,id)=>(index.out.get(id)??[]).filter(link=>link.id);
// The pages one can board at, the most lately written first: only those whose ride reaches the
// last station (owner, 2026-12-29). A track that ends sooner is not a line of this railway.
const boards=new WeakMap();
export function boardingPages(index,limit=S.stations){
  const key=String(limit);if(!boards.has(index))boards.set(index,new Map());const kept=boards.get(index);
  if(!kept.has(key))kept.set(key,[...index.pages.values()].filter(page=>onward(index,page.id).length>0&&reaches(index,page.id,limit)).sort((a,b)=>b.created-a.created||(a.id<b.id?-1:1)));
  return kept.get(key);
}
// Whether the first links from a page run to the last station.
export function reaches(index,startId,limit=S.stations){
  const seen=new Set([startId]);let id=startId;
  for(let n=0;n<limit;n++){const next=onward(index,id).find(link=>!seen.has(link.id));if(!next)return false;seen.add(next.id);id=next.id}
  return true;
}
export function startFor(index,turn=0,limit=S.stations){
  const all=boardingPages(index,limit);return all.length?all[((turn%all.length)+all.length)%all.length].id:null;
}
// The ride from one page. Each station: the pages that point at it besides the one come from
// (others), the links not taken (away: out to the open sea; back: to a station already passed;
// ahead: to a station that is still to come), and the words with no page (unwritten).
export function rideFrom(index,startId,limit=S.stations){
  const first=index.pages.get(startId);if(!first)return null;
  const ids=[first.id],at=new Map([[first.id,0]]);
  while(ids.length<=limit){
    const next=onward(index,ids[ids.length-1]).find(link=>!at.has(link.id));
    if(!next)break;at.set(next.id,ids.length);ids.push(next.id);
  }
  const stations=ids.map((id,i)=>{
    const page=index.pages.get(id),links=index.out.get(id)??[],taken=ids[i+1]??null,inbound=index.into.get(id)??new Set();
    const rest=links.filter(link=>link.id&&link.id!==taken);
    return {id,title:page.title,created:page.created,lit:page.lit,excerpt:page.excerpt,
      others:inbound.size-(i>0&&inbound.has(ids[i-1])?1:0),
      away:rest.filter(link=>!at.has(link.id)).map(link=>({id:link.id,title:link.title})),
      back:rest.filter(link=>at.get(link.id)<i).map(link=>at.get(link.id)),
      ahead:rest.filter(link=>at.get(link.id)>i).map(link=>at.get(link.id)),
      unwritten:links.filter(link=>!link.id).map(link=>link.title)};
  });
  // A house stands once, by the station whose page was written nearest in time.
  const houses=stations.map(()=>[]);
  for(const page of index.lonely){
    let best=-1,gap=Infinity;
    stations.forEach((station,i)=>{const d=Math.abs(page.created-station.created);if(d<gap){gap=d;best=i}});
    if(best>=0&&gap<=S.nearSeconds)houses[best].push({id:page.id,title:page.title,lit:page.lit,minutes:Math.round(gap/60)});
  }
  stations.forEach((station,i)=>{
    const all=houses[i].sort((a,b)=>a.minutes-b.minutes||(a.id<b.id?-1:1));
    station.houses=all.slice(0,S.houses);station.more=Math.max(0,all.length-S.houses);
  });
  return {stations,last:stations.length-1,ends:stations.length-1<limit,canGoOn:stations.length-1===limit&&reaches(index,ids[ids.length-1],limit)};
}
// How many of those who get off at the next station are seen in the car: few, and sometimes none.
export const ridersShown=others=>others<=0?0:others===1?1:others<=3?2:Math.min(S.riders,3);
const FIGURES=[13,6,20,34,7,41,25,10];
// What the window shows between station k and station k+1.
export function sectionAt(ride,k){
  if(!ride||k<0||k>=ride.last)return null;
  const from=ride.stations[k],to=ride.stations[k+1];
  const back=ride.stations.some((station,j)=>j>k&&station.back.some(i=>i<=k));
  const riders=ridersShown(to.others),off=Array.from({length:riders},(_,i)=>FIGURES[(k*3+i)%FIGURES.length]);
  const signs=from.unwritten.slice(0,S.signs),branches=Math.min(S.branches,from.away.length);
  // The houses by the station ahead; on the first section, those by the station boarded as well.
  const all=[...to.houses.map(house=>({...house,by:k+1})),...(k===0?from.houses.map(house=>({...house,by:0})):[])].sort((a,b)=>a.minutes-b.minutes);
  const near=all.slice(0,S.houses),more=to.more+(k===0?from.more:0)+all.length-near.length;
  const said=[];
  if(near.length)said.push(more?'つながずに書いたページが'+kan(near.length+more)+'。近い'+kan(near.length)+'つが海に建ち、ほかは沖の灯りです。':'つながずに書いたページが'+kan(near.length)+'つ、海に建っています。');
  if(from.unwritten.length)said.push('名前だけの駅が'+kan(from.unwritten.length)+'つ。');
  if(from.away.length)said.push('線路が'+kan(from.away.length)+'本、分かれていきます。');
  if(back)said.push('戻る線路が並んで走っています。電車は通りません。');
  if(!said.length)said.push('線路の外には、何も建っていません。');
  if(!riders)said.push('次の駅で降りる影は、いません。');
  return {k,pos:k+.5,from:stationName(k),to:stationName(k+1),title:from.title,
    houses:near.map(house=>[house.title,house.minutes,house.lit?1:0,house.id,house.by]),more,signs,branches,back:back?1:0,off,head:said.join('')};
}
// The words of the outside view at a place on the line: 0 is the station boarded, ride.last the last.
export function wordsAt(ride,pos){
  const last=ride.last,arrived=pos>=last-1e-6,boarding=pos<.02,at=Math.min(last,Math.floor(pos+1e-6)),soon=!arrived&&pos-at>.88,left=last-at;
  const head=boarding?'戻りの電車はありません。行き先は、数でしか分かりません。'
    :arrived?(ride.ends?'線路はここまでです。'+stationName(last)+'が終点でした。':kan(last)+'つ目の駅です。この先へ行く電車だけがあります。')
    :'戻りの電車はありません。'+(ride.ends?'線路は、あと'+kan(left)+'駅で尽きます。':kan(last)+'つ目の駅まで、あと'+kan(left)+'つ。');
  const name=arrived?(ride.ends?'終点　'+stationName(last):stationName(last)):boarding?kan(last)+'つ目の駅に届くページのうち、いちばん最近書いたページから乗ります'
    :soon?'まもなく'+stationName(at+1):stationName(at)+'を出ました';
  const station=ride.stations[at];
  const sub=at===0?'':station.others?'ほかに'+kan(station.others)+'つのページが、この駅を指しています。':'この駅を指すページは、ほかにありません。';
  return {head,name,title:station.title,id:station.id,sub,arrived,boarding,at};
}
// Where the train is, t seconds after leaving a station: it gathers way, runs, and slows.
export function runAt(u){
  const x=Math.max(0,Math.min(1,u));return .7*x+.3*x*x*(3-2*x);
}
// What the picture needs of the ride: the numbers only.
export function pictureOf(ride){
  const houses=[],branches={},back=[];
  ride.stations.forEach((station,i)=>{
    station.houses.forEach((house,j)=>houses.push([i,house.minutes,house.lit?1:0,j]));
    if(station.away.length)branches[i]=Math.min(S.branches+1,station.away.length);
    for(const to of new Set(station.back))back.push([i,to]);
  });
  return {ride:ride.stations.map(station=>[station.title,station.others]),last:ride.last,ends:ride.ends,houses,branches,back};
}

// What the copy icon copies once the last station is reached: the stations in the order the
// train took them, as one succession to be read for its meaning (owner, 2026-12-31). The
// neighbours were joined by the writer; the whole line was not meant by anyone, and it says so.
const dayOf=created=>created>0?new Date((created+9*3600)*1000).toISOString().slice(0,10):'';
export function chainPrompt(ride,urlOf=()=>''){
  const stations=ride?.stations??[];if(stations.length<2)return '';
  const count=kan(stations.length),last=stationName(stations.length-1);
  const article=(station,i)=>[stationName(i)+'「'+station.title+'」',urlOf(station),dayOf(station.created)&&'書いた日 '+dayOf(station.created),station.excerpt||'（本文抜粋なし）'].filter(Boolean).join('\n');
  return [
    '次の'+count+'つの記事は、書いた本人が一本の道として並べたものではありません。それぞれの記事が本文で最初に張ったリンクを、戻らずに一つずつたどったら、この順に連なりました。隣り合う二つは本人がつないでいますが、乗った駅から'+last+'までの連なり全体は、だれも意図していません。この連なりを、意味のある一つの流れとして読んでください。',
    ...stations.map(article),
    '1. 隣り合う駅のあいだで、何が受け渡され、何が置いていかれたかを、区間ごとに一行で示してください。抜粋の具体的な記述に沿ってください。',
    '2. 乗った駅から'+last+'までを通すと、考えはどこからどこへ動きましたか。一つの文で言い切ってください。',
    '3. 乗った駅の記事を、'+last+'の記事から読み返すと、何が別のものに見えますか。',
    '4. 連なりがいちばん大きく飛んでいる区間を一つ挙げてください。無理になじませず、飛んだまま残してください。',
    '5. この連なりを通して初めて出てくる問いを一つだけ示してください。どれか一つの記事だけでは出てこない問いにしてください。',
    '記事から読み取れることと、あなたの仮説を区別してください。抜粋がない箇所は資料不足として扱ってください。'
  ].join('\n\n');
}
