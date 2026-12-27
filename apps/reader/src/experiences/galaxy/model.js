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
  // turned: days after it was written on which the page was last touched (0: not on a later day, or not known).
  const stars=data.stars.map(([id,title,epoch,turned],index)=>({index,id,title,epoch,turned:Number.isInteger(turned)&&turned>0?turned:0,key:normalize(title),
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

// 銀河の成り立ち: where the stars of a galaxy came from. A galaxy that takes in another keeps going
// as one body; the one taken in ends, but its stars keep the mark of it. A star's origin is the body
// it first belonged to, and never changes. Bodies form a tree: each absorbed body records the day
// it was taken in and by which body.
export function lineage(model){
  if(model.lineage)return model.lineage;
  const origin=new Int32Array(model.stars.length).fill(-1),bodies=[];
  let before=null;
  for(let epoch=0;epoch<model.days.length;epoch++){
    const now=skyAt(model,epoch);
    for(const galaxy of now.galaxies){
      const sources=before?[...new Set(galaxy.members.filter(i=>i<before.stars&&before.group[i]>=0).map(i=>before.group[i]))].sort((p,q)=>p-q):[];
      let body;
      if(sources.length){
        // Galaxies are ranked by size, so the first source is the largest: its body goes on.
        const live=source=>rootAt(bodies,origin[before.galaxies[source].members.find(i=>origin[i]>=0)],epoch-1);
        body=live(sources[0]);
        for(const source of sources.slice(1)){
          const taken=bodies[live(source)];
          taken.absorbed=epoch;taken.into=body;taken.name=model.stars[before.galaxies[source].hub].title;taken.stars=before.galaxies[source].members.length;
        }
      }else{body=bodies.length;bodies.push({founded:epoch,absorbed:null,into:-1,name:null,stars:0})}
      for(const i of galaxy.members)if(origin[i]<0)origin[i]=body;
    }
    before=now;
  }
  return model.lineage={origin,bodies};
}
// The body a body is part of at an epoch: itself until it is taken in, then what took it in.
function rootAt(bodies,body,epoch){
  while(bodies[body].absorbed!==null&&bodies[body].absorbed<=epoch)body=bodies[body].into;
  return body;
}
// The stream a star belongs to at an epoch: the body, once a galaxy of its own, that was taken
// directly into the body its galaxy now is; or that body itself for a star that began in it.
export function streamOf(model,sky,index){
  const {origin,bodies}=lineage(model);
  if(!(index<sky.stars)||origin[index]<0||origin[index]>=bodies.length||bodies[origin[index]].founded>sky.epoch)return -1;
  let body=origin[index];
  while(bodies[body].absorbed!==null&&bodies[body].absorbed<=sky.epoch){
    const next=bodies[body].into;
    if(!(bodies[next].absorbed!==null&&bodies[next].absorbed<=sky.epoch))return body;
    body=next;
  }
  return body;
}
// The streams of one galaxy at an epoch: its own body first, then the galaxies it took in, by day.
export function streamsAt(model,sky,galaxyIndex){
  const galaxy=sky.galaxies[galaxyIndex],{bodies}=lineage(model),count=new Map();
  for(const i of galaxy.members){const stream=streamOf(model,sky,i);count.set(stream,(count.get(stream)??0)+1)}
  return [...count].map(([body,stars])=>{
    const own=bodies[body].absorbed===null||bodies[body].absorbed>sky.epoch;
    return {body,own,stars,name:own?model.stars[galaxy.hub].title:bodies[body].name,
      joined:own?null:model.days[bodies[body].absorbed],size:own?null:bodies[body].stars};
  }).sort((a,b)=>Number(b.own)-Number(a.own)||(a.joined<b.joined?-1:a.joined>b.joined?1:0)||b.stars-a.stars||byTitle(a.name,b.name));
}

// Light. A star is as bright as the logarithm of its lines, as magnitudes are: a star of eighteen
// lines does not drown one of a single line. Only the few brightest of a day carry spikes.
export const LIGHT=Object.freeze({spikes:5});
export const luminosity=lines=>Math.log2(1+lines);
export function brightest(sky,count=LIGHT.spikes){
  const linked=[];for(let i=0;i<sky.stars;i++)if(sky.near[i].length)linked.push(i);
  return linked.sort((a,b)=>sky.near[b].length-sky.near[a].length||a-b).slice(0,count);
}
// Whether a star came into its galaxy with another galaxy, and the day a stream joined.
export function fromOutside(model,sky,index){
  const stream=streamOf(model,sky,index);
  return stream>=0&&joinedEpoch(model,stream)!==null&&joinedEpoch(model,stream)<=sky.epoch;
}
export const joinedEpoch=(model,stream)=>lineage(model).bodies[stream]?.absorbed??null;
// The stars whose galaxy joined a larger one on the day shown, and that stood somewhere the day before.
export function arrivals(model,sky){
  if(sky.epoch<1)return [];
  const before=Math.min(sky.stars,model.frames[sky.epoch-1].length/2),out=[];
  for(let i=0;i<before;i++){const stream=streamOf(model,sky,i);if(stream>=0&&joinedEpoch(model,stream)===sky.epoch)out.push(i)}
  return out;
}

// Depth. Far is past: a page is set behind the field by its age on the last day, so the galaxy
// has the thickness of its history and a star keeps its depth whatever day is shown. Seen
// face-on nothing moves; tilting the field shows which neighbours are weeks apart. Past `soft` the
// field goes on to nearly edge-on (`max`): the disc thins to a band and its thickness is the time.
//
// The disc sags. The pages at the rim are the newer ones, so the rim does hang toward the reader, but by
// each page's own day alone the bend is too slight to be seen before the field is nearly edge-on, and
// made larger it tears the linked body into layers. So the sheet itself bends by the age of the pages
// around each place (`sag`, over a neighbourhood of `reach`), and a page stands off that sheet by how much
// older or newer it is than its neighbourhood (`thickness`). Both are the day a page was made, and nothing else.
export const DEPTH=Object.freeze({initial:55,max:85,soft:60,step:15,thickness:.1,sag:.22,reach:.11,camera:2.4});
// How old each page is on the last day, 1 (the first day) to 0. The pages of one day are in the order
// in which they were made, so they are spread through their day in that order and no day is a layer.
export function ages(model){
  const last=Math.max(1,lastEpoch(model)),born=model.days.map(()=>0),seen=model.days.map(()=>0);
  for(const star of model.stars)born[star.epoch]++;
  return Float32Array.from(model.stars,star=>(last-(star.epoch?star.epoch-1+(++seen[star.epoch])/born[star.epoch]:0))/last);
}
// Depth by a page's own age alone: what 星座 leans by, where the places are not those of the galaxy.
export function ownDepths(model){
  const span=DEPTH.thickness*model.height;
  return ages(model).map(age=>(age-.5)*span);
}
export function depths(model){
  const age=ages(model),at=model.frames[lastEpoch(model)]??[],count=age.length,reach=DEPTH.reach*model.height,span=DEPTH.thickness*model.height,sag=DEPTH.sag*model.height;
  return Float32Array.from(age,(own,i)=>{
    let sum=0,weight=0;
    for(let j=0;j<count;j++){
      const dx=at[2*j]-at[2*i],dy=at[2*j+1]-at[2*i+1];if(Math.abs(dx)>=reach||Math.abs(dy)>=reach)continue;
      const near=1-Math.hypot(dx,dy)/reach;if(near>0){sum+=age[j]*near;weight+=near}
    }
    const around=weight?sum/weight:own;
    return (around-.5)*sag+(own-around)*span;
  });
}
// Where a point of the field at a depth stands when the field is tilted about its middle line;
// perspective grows with the tilt, so the face-on field is exactly the flat one.
// 星座 leans about its observer (`pivot`), the galaxy about the middle of the field.
export function placer(degrees,width,height,pivot){
  const angle=degrees*Math.PI/180,sin=Math.sin(angle),cos=Math.cos(angle),cx=pivot?pivot[0]:width/2,cy=pivot?pivot[1]:height/2,eye=DEPTH.camera*height;
  return (x,y,z)=>{
    const away=(y-cy)*sin+z*cos,size=eye/(eye+away*sin);
    return [cx+(x-cx)*size,cy+((y-cy)*cos-z*sin)*size,size];
  };
}
// All stars at once: places (as positions), the size each is drawn at, and how far back it is (0 to 1).
export function project(positions,depth,degrees,width,height,out,pivot,span=(DEPTH.thickness+DEPTH.sag)*height){
  const count=positions.length/2,place=placer(degrees,width,height,pivot),share=Math.min(1,degrees/DEPTH.soft);
  const fresh=!out||out.place.length!==2*count,result=fresh?{place:new Float32Array(2*count),size:new Float32Array(count),far:new Float32Array(count)}:out;
  for(let i=0;i<count;i++){
    const [x,y,size]=place(positions[2*i],positions[2*i+1],depth[i]);
    result.place[2*i]=x;result.place[2*i+1]=y;result.size[i]=size;result.far[i]=Math.max(0,Math.min(1,depth[i]/span+.5))*share;
  }
  return result;
}
// Leaning past `soft` packs the same stars into a thinner band, so the faint light (halos, old lines)
// is thinned by the root of how much the field has narrowed; the dark between is kept.
export const crowding=degrees=>degrees<=DEPTH.soft?1:Math.sqrt(Math.cos(degrees*Math.PI/180)/Math.cos(DEPTH.soft*Math.PI/180));
export const clampTilt=degrees=>Math.max(0,Math.min(DEPTH.max,degrees));

// 星座: the same stars seen from one of them. A galaxy is made by its links; a constellation is
// what an observer standing on one star sees. Direction is the bearing the star has from the
// observer in the galaxy, distance grows with the number of links to it, so the figure changes with the
// observer although no star and no link does.
export const SEIZA=Object.freeze({ringStep:90,depth:.62,minArc:34,similar:4,similarScore:.12});
// The ring of stars `links` links away. Rings draw closer together with distance, as far things do:
// a chain of twenty links stays within one field.
export const ringRadius=links=>SEIZA.ringStep*Math.pow(links,SEIZA.depth);
const grams=text=>{
  const key=normalize(text).replace(/\s+/g,''),set=new Set(key.length===1?[key]:[]);
  for(let i=0;i<key.length-1;i++)set.add(key.slice(i,i+2));
  return set;
};
// Shared two-character sequences over all of them, as in the source's 概念の星座.
export function titleSimilarity(a,b){
  const x=grams(a),y=grams(b);let shared=0;
  for(const gram of x)if(y.has(gram))shared++;
  return shared/Math.max(1,x.size+y.size-shared);
}
// Stars of the epoch with no line to the observer whose titles resemble its title. A resemblance
// of titles is not a link: these are candidates only.
export function similarStars(model,sky,observer){
  const linked=new Set(sky.near[observer]),title=model.stars[observer].title,found=[];
  for(let i=0;i<sky.stars;i++){
    if(i===observer||linked.has(i))continue;
    const score=titleSimilarity(title,model.stars[i].title);
    if(score>=SEIZA.similarScore)found.push({index:i,score});
  }
  return found.sort((a,b)=>b.score-a.score||byTitle(model.stars[a.index].title,model.stars[b.index].title)).slice(0,SEIZA.similar).map(entry=>entry.index);
}
// Angles in ascending order, moved apart until neighbours on the circle keep `gap`; when the
// circle is too full for that, they are set evenly in the same order.
export function spreadAngles(angles,gap){
  const n=angles.length,turn=Math.PI*2,out=[...angles];
  if(n<2)return out;
  if(n*gap>=turn)return out.map((_,i)=>out[0]+i*turn/n);
  for(let pass=0;pass<80;pass++){
    let moved=false;
    for(let i=0;i<n;i++){
      const j=(i+1)%n,space=out[j]-out[i]+(j?0:turn);
      if(space<gap-1e-9){const half=(gap-space)/2;out[i]-=half;out[j]+=half;moved=true}
    }
    if(!moved)break;
  }
  return out;
}
// frame: the galaxy positions of the epoch. Returns positions for every star of the epoch; a star
// that is neither reachable from the observer nor a candidate has no position (NaN).
// `candidates` false leaves the title candidates out (they stand outside the figure and take no part in its turning).
export function constellationFrom(model,sky,observer,frame,candidates=true){
  if(!(observer>=0&&observer<sky.stars))return null;
  const hops=new Int16Array(sky.stars).fill(-1),parent=new Int32Array(sky.stars).fill(-1),rings=[[observer]];
  hops[observer]=0;
  for(let h=0;h<rings.length;h++)for(const star of rings[h])for(const next of sky.near[star])if(hops[next]<0){
    hops[next]=h+1;parent[next]=star;(rings[h+1]??=[]).push(next);
  }
  const similar=candidates?similarStars(model,sky,observer).filter(i=>hops[i]<0):[];
  const cx=model.width/2,cy=model.height/2,positions=new Float32Array(sky.stars*2).fill(NaN);
  const bearing=i=>Math.atan2(frame[2*i+1]-frame[2*observer+1],frame[2*i]-frame[2*observer]);
  const place=(members,ring)=>{
    const radius=ringRadius(ring),sorted=members.map(i=>[bearing(i),i]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    spreadAngles(sorted.map(entry=>entry[0]),SEIZA.minArc/radius).forEach((angle,k)=>{
      positions[2*sorted[k][1]]=cx+radius*Math.cos(angle);positions[2*sorted[k][1]+1]=cy+radius*Math.sin(angle);
    });
  };
  positions[2*observer]=cx;positions[2*observer+1]=cy;
  for(let h=1;h<rings.length;h++)place(rings[h],h);
  // Candidates stand beyond the farthest linked star: they are not part of the figure.
  const outer=Math.max(rings.length,2);
  if(similar.length)place(similar,outer);
  return {observer,hops,parent,positions,similar,rings:rings.length-1,reach:rings.reduce((sum,ring)=>sum+ring.length,0)-1,
    centre:[cx,cy],radius:ringRadius(similar.length?outer:Math.max(rings.length-1,1))};
}
// Depth in 星座 is still the age of a page, measured from the observer and in the measure of the
// figure: a tenth of its width from the oldest page to the newest, as in the galaxy.
export function constellationDepths(model,depth,constellation,observer){
  const measure=2*constellation.radius/Math.max(model.height,1);
  return Float32Array.from(depth,z=>(z-depth[observer])*measure);
}
// 公転 and 自転 (revision 10). Revolution is what a star does about another: as links are made, the
// place a star has in the galaxy shifts, and with it the bearing it has from the observer, so over the
// days it goes round the observer on its arc, and comes in to a nearer arc on the day a new link
// shortens the way. Rotation is what a page does by itself: its writer came back to it on a later day.
// trail: the days of its way a star keeps behind it. flatten: how much wider than high the light of a
// page touched `fullDays` after it was written is (1.56 is what the fastest-turning stars measured show).
export const ORBIT=Object.freeze({trail:7,flatten:.56,fullDays:21});
// For one observer, the figure of every day: each star's angle about the observer (unwrapped, so that
// from day to day it goes the short way round) and its distance.
// A star the links do not reach on a day has no angle that day (NaN).
export function orbits(model,observer){
  const count=model.stars.length,angle=[],radius=[];
  for(let epoch=0;epoch<=lastEpoch(model);epoch++){
    const sky=skyAt(model,epoch),figure=constellationFrom(model,sky,observer,model.frames[epoch],false);
    const a=new Float32Array(count).fill(NaN),r=new Float32Array(count).fill(NaN);
    if(figure)for(let i=0;i<sky.stars;i++){
      if(figure.hops[i]<0)continue;
      const x=figure.positions[2*i]-figure.centre[0],y=figure.positions[2*i+1]-figure.centre[1],before=epoch?angle[epoch-1][i]:NaN;
      let turn=Math.atan2(y,x);
      if(before===before)turn=before+(((turn-before+Math.PI)%(2*Math.PI))+2*Math.PI)%(2*Math.PI)-Math.PI;
      a[i]=turn;r[i]=Math.hypot(x,y);
    }
    angle.push(a);radius.push(r);
  }
  return {observer,angle,radius,reach:[]};
}
// Where star i stands partway into a day: [angle, distance, how far it has appeared]. A star the links
// reached the day before is on its way from its place then; one they reach only on this day stands at
// its place and appears with the day. null: not in the figure.
export function orbitAt(orbit,i,epoch,part=1){
  const to=orbit.angle[epoch]?.[i];if(!(to===to))return null;
  const from=epoch?orbit.angle[epoch-1][i]:NaN,t=Math.max(0,Math.min(1,part));
  if(!(from===from))return [to,orbit.radius[epoch][i],t];
  return [from+(to-from)*t,orbit.radius[epoch-1][i]+(orbit.radius[epoch][i]-orbit.radius[epoch-1][i])*t,1];
}
// The measure of the figure partway into a day (its outermost arc, title candidates included, as the
// figure of a whole day has it), for its depth. A day's measure is found when it is first asked for.
export function reachAt(model,orbit,epoch,part=1){
  const of=day=>orbit.reach[day]??=constellationFrom(model,skyAt(model,day),orbit.observer,model.frames[day])?.radius??NaN;
  const to=of(epoch),from=epoch?of(epoch-1):NaN,t=Math.max(0,Math.min(1,part));
  return from===from&&to===to?from+(to-from)*t:to;
}
// How much wider than high a page's light is: 1 for a page not touched after the day it was written,
// growing with the logarithm of the days until it was.
export const flattening=days=>days>0?1+ORBIT.flatten*Math.min(1,Math.log1p(days)/Math.log1p(ORBIT.fullDays)):1;
export function constellationView(constellation,width,height,margin=40){
  const scale=Math.max(.02,Math.min((width-2*margin)/(2*constellation.radius),(height-2*margin)/(2*constellation.radius),1.6));
  return {scale,x:width/2-constellation.centre[0]*scale,y:height/2-constellation.centre[1]*scale,fit:scale};
}

// The shape of time: for each day, the pages born on it, the galaxies that joined on it, and the
// day's light, which is the logarithm of its births against the fullest day (as a star's light is of its lines).
export function timeShape(model,events=chronicle(model)){
  const born=model.days.map((_,epoch)=>skyAt(model,epoch).newStars),joined=born.map(()=>0);
  for(const event of events)joined[event.epoch]=event.merged.length;
  const most=Math.log2(1+Math.max(1,...born));
  return {born,joined,light:born.map(count=>Math.log2(1+count)/most)};
}

// Positions between two frames. A star with no place in `from` stands at its place in `to`;
// a star with no place in `to` (NaN) is not drawn.
export function tween(from,to,progress,out=new Float32Array(to.length)){
  const t=Math.max(0,Math.min(1,progress)),eased=t*t*(3-2*t);
  for(let k=0;k<to.length;k++)out[k]=k<from.length&&from[k]===from[k]?from[k]+(to[k]-from[k])*eased:to[k];
  return out;
}

// Time between two days. The data holds whole days; between them the field is drawn on the way from
// one day to the next, so that the day does not jump. `at` is a day and a part of the next:
// the day being drawn is the one on its way in (`epoch`), and `part` is how far in it is (1 on a whole day).
export const TIME=Object.freeze({appear:.3});
export function momentAt(model,at){
  const last=lastEpoch(model),time=Math.max(0,Math.min(last,Number(at)||0)),epoch=Math.ceil(time);
  return {at:time,epoch,part:epoch?time-(epoch-1):1};
}
// Where the stars stand partway into a day: those of the day before are on their way from their
// place then; those born on the day stand at their place.
export function placesAt(model,epoch,part,out){
  const to=model.frames[epoch],from=epoch?model.frames[epoch-1]:to,result=out&&out.length===to.length?out:new Float32Array(to.length);
  const t=Math.max(0,Math.min(1,part));
  for(let k=0;k<to.length;k++)result[k]=k<from.length?from[k]+(to[k]-from[k])*t:to[k];
  return result;
}
// How far the `order`-th of the `count` stars (or lines) of a day has appeared partway into it, 0 to 1.
// They are in the order in which they were made, so they appear in that order; the hour is not kept,
// so they are spread evenly through the day. On the whole day all of them have appeared.
export function appeared(order,count,part){
  if(part>=1)return 1;
  const begins=count>1?order/count*(1-TIME.appear):0;
  return Math.max(0,Math.min(1,(part-begins)/TIME.appear));
}

// View transform helpers: screen = field*scale + offset.
export function fitView(model,width,height,margin=16){
  const scale=Math.max(.02,Math.min((width-2*margin)/Math.max(model.width,1),(height-2*margin)/Math.max(model.height,1),1.6));
  return {scale,x:(width-model.width*scale)/2,y:(height-model.height*scale)/2,fit:scale};
}
// The whole view of the leaning field: the ellipse the field holds, at its oldest and newest depth, is
// fitted as it stands on the screen. A field that leans back is lower, so it is fitted larger and
// fills a wide frame; face-on this is exactly fitView.
// A constellation is fitted the same way, as the circle of its outermost ring about its observer.
export function leanView(model,degrees,width,height,margin=16,figure=null){
  if(!degrees)return figure?constellationView(figure,width,height,margin):fitView(model,width,height,margin);
  const {left,right,top,bottom}=leanBounds(model,degrees,figure);
  const scale=Math.max(.02,Math.min((width-2*margin)/Math.max(right-left,1),(height-2*margin)/Math.max(bottom-top,1),1.6));
  return {scale,x:width/2-(left+right)/2*scale,y:height/2-(top+bottom)/2*scale,fit:scale};
}
// Where the leaning field (or figure) stands, in the units of the field.
export function leanBounds(model,degrees,figure=null){
  const place=placer(degrees,model.width,model.height,figure?.centre),half=(figure?DEPTH.thickness*2*figure.radius:(DEPTH.thickness+DEPTH.sag)*model.height)/2;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(let i=0;i<48;i++){
    const turn=i*Math.PI/24,px=figure?figure.centre[0]+figure.radius*Math.cos(turn):model.width/2*(1+Math.cos(turn)),py=figure?figure.centre[1]+figure.radius*Math.sin(turn):model.height/2*(1+Math.sin(turn));
    for(const z of [-half,half]){const [x,y]=place(px,py,z);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
  }
  return {left,right,top,bottom};
}
// The view the galaxy opens in: from inside it. The disc is wider than the frame, so it goes on past both
// sides, and the view is centred on a point of the leaning field (the middle of the linked pages) rather than
// on the middle of the field. The whole view stays one press away (`fit` is its scale).
export const OPEN=Object.freeze({breadth:1.25,least:1.5});
export function openView(model,degrees,width,height,centre){
  const whole=leanView(model,degrees,width,height),{left,right,top,bottom}=leanBounds(model,degrees);
  const scale=Math.min(1.6,Math.max(whole.scale*OPEN.least,OPEN.breadth*width/Math.max(right-left,1)));
  const [cx,cy]=centre??[(left+right)/2,(top+bottom)/2];
  return {scale,x:width/2-cx*scale,y:height/2-cy*scale,fit:whole.scale};
}
export function zoomView(view,factor,x,y){
  const scale=Math.min(6,Math.max(view.fit/2,.02,view.scale*factor));
  return {...view,scale,x:x-(x-view.x)*scale/view.scale,y:y-(y-view.y)*scale/view.scale};
}
export function nearestStar(positions,count,view,x,y,reach){
  let best=-1,distance=reach;
  for(let i=0;i<count;i++){
    const d=Math.hypot(positions[2*i]*view.scale+view.x-x,positions[2*i+1]*view.scale+view.y-y);
    // A star without a place has NaN here, which is never nearer.
    if(d<distance){best=i;distance=d}
  }
  return best;
}
