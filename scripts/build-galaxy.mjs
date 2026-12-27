// 銀河の変遷: how the project's galaxies formed, reconstructed from what is already published.
// A star is dated by its page's creation time. A line is dated by the identifier of the line of
// text that carries the link: a Cosense identifier usually begins with the second it was made.
// "Usually": a page or a line brought in by an import has an arbitrary identifier, which would
// read as any year at all. So an identifier dates a line only when it falls within the life of
// the page that carries it, and never dates a star when the creation time is known.
// Nothing here is a recording: every run rebuilds the whole past from the current index, so a
// page or a link that was deleted is absent from every epoch.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {railGraph} from './build-rail-history.mjs';

export const GALAXY_VERSION=1;
// Epochs kept at most. Older days are thinned evenly; the newest day always stays.
export const MAX_EPOCHS=120;
// Field units. A line rests at restLength; unlinked stars keep about clearance apart.
export const LAYOUT=Object.freeze({restLength:30,clearance:66,spring:.2,repel:6,gravity:.0006,
  firstIterations:320,iterations:200,stepCap:8,margin:48});

// A page's first lines are often made a second or two before the page's own creation time.
export const CLOCK_SLACK_SECONDS=600;
const identifier=/^[a-f0-9]{24}$/;
const DAY_SECONDS=86400,JST_SECONDS=9*3600,GOLDEN_ANGLE=Math.PI*(3-Math.sqrt(5));
export const bornSeconds=id=>parseInt(id.slice(0,8),16);
// Days are counted in Japan, as the Reader's nights are.
export const dayNumber=seconds=>Math.floor((seconds+JST_SECONDS)/DAY_SECONDS);
export const dayName=number=>new Date(number*DAY_SECONDS*1000).toISOString().slice(0,10);

// Stars in order of birth and undirected lines in order of appearance, under the rail's link rules.
// times: {created, updated}, each a Map of page id -> seconds. With times, every star must have a
// creation time. Without times (fixtures only) a star is dated by its identifier.
// A line is `cited` when the line of text that carries the link is known and its identifier is a
// time within the life of that page (created to updated, give or take CLOCK_SLACK_SECONDS; to the
// latest known time when the update time is unknown). Otherwise the line is dated to the later birth of its two stars, the earliest
// it can have existed.
export function galaxyGraph(rail,connections,times=null){
  const {stations}=railGraph(rail),seconds=value=>Number.isSafeInteger(value)&&value>0;
  const stars=[...stations].map(([id,station])=>{
    if(!identifier.test(id))throw Error('Invalid star identifier '+id);
    const born=times?times.created.get(id):bornSeconds(id);
    if(!seconds(born))throw Error('No creation time for star '+id);
    return {id,title:station.title,born,near:station.near};
  }).sort((a,b)=>a.born-b.born||(a.id<b.id?-1:1));
  const index=new Map(stars.map((star,i)=>[star.id,i]));
  // Without times there is nothing to bound a line by but its page's birth.
  const horizon=times?stars.reduce((latest,star)=>Math.max(latest,star.born,times.updated?.get(star.id)??0),0):Infinity;
  const citedAt=(from,to)=>{
    const lineId=connections?.edges?.[from]?.[to]?.[0];
    if(typeof lineId!=='string'||!identifier.test(lineId))return null;
    const written=bornSeconds(lineId),source=stars[index.get(from)],until=times?.updated?.get(from);
    return written>=source.born-CLOCK_SLACK_SECONDS&&written<=(seconds(until)?until:horizon)+CLOCK_SLACK_SECONDS?written:null;
  };
  const lines=[];
  for(const star of stars)for(const other of star.near){
    if(!(star.id<other))continue;
    const a=index.get(star.id),b=index.get(other),earliest=Math.max(star.born,stars[b].born);
    const written=[citedAt(star.id,other),citedAt(other,star.id)].filter(time=>time!==null);
    lines.push({a:Math.min(a,b),b:Math.max(a,b),born:written.length?Math.max(earliest,Math.min(...written)):earliest,cited:written.length>0});
  }
  lines.sort((p,q)=>p.born-q.born||p.a-q.a||p.b-q.b);
  // How many days after it was written a page was last touched (in Japan's days, as 庭 counts a
  // returning hand); 0 when it was not touched on a later day, or when the times are not known.
  const turned=star=>{const until=times?.updated?.get(star.id);return seconds(until)?Math.max(0,dayNumber(until)-dayNumber(star.born)):0};
  return {stars:stars.map(star=>({id:star.id,title:star.title,born:star.born,turned:turned(star)})),lines};
}

// The days on which a star was born or a line appeared, thinned to at most `limit`.
export function epochDays(stars,lines,limit=MAX_EPOCHS){
  const days=[...new Set([...stars,...lines].map(item=>dayNumber(item.born)))].sort((a,b)=>a-b);
  if(days.length<=limit)return days;
  const step=Math.ceil(days.length/limit);
  return days.filter((_,i)=>(days.length-1-i)%step===0);
}

// An unlinked star waits on a sunflower spiral in order of birth: older stars nearer the middle.
function spiral(i){
  const radius=LAYOUT.clearance/1.9*Math.sqrt(i+.5),angle=i*GOLDEN_ANGLE;
  return [radius*Math.cos(angle),radius*Math.sin(angle)];
}

// One overdamped relaxation of the first `count` stars. Deterministic: no clock and no chance.
function relax(x,y,count,active,iterations){
  const {restLength,clearance,spring,repel,gravity,stepCap}=LAYOUT;
  const fx=new Float64Array(count),fy=new Float64Array(count);
  for(let it=0;it<iterations;it++){
    fx.fill(0);fy.fill(0);
    const cells=new Map();
    for(let i=0;i<count;i++){
      const key=Math.floor(x[i]/clearance)*65536+Math.floor(y[i]/clearance);
      const cell=cells.get(key);if(cell)cell.push(i);else cells.set(key,[i]);
    }
    for(let i=0;i<count;i++){
      const cx=Math.floor(x[i]/clearance),cy=Math.floor(y[i]/clearance);
      for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++){
        const cell=cells.get((cx+ox)*65536+cy+oy);if(!cell)continue;
        for(const j of cell){
          if(j<=i)continue;
          let dx=x[j]-x[i],dy=y[j]-y[i],d=Math.hypot(dx,dy);
          if(d>=clearance)continue;
          // Two stars on one point part along a direction fixed by their order of birth.
          if(d<1e-6){dx=Math.cos((i+j)*GOLDEN_ANGLE);dy=Math.sin((i+j)*GOLDEN_ANGLE);d=1}
          const push=repel*(1-d/clearance)/d;
          fx[i]-=dx*push;fy[i]-=dy*push;fx[j]+=dx*push;fy[j]+=dy*push;
        }
      }
    }
    for(const {a,b} of active){
      const dx=x[b]-x[a],dy=y[b]-y[a],d=Math.hypot(dx,dy)||1,pull=spring*(d-restLength)/d;
      fx[a]+=dx*pull;fy[a]+=dy*pull;fx[b]-=dx*pull;fy[b]-=dy*pull;
    }
    const cap=stepCap*(1-it/iterations)+.02;
    for(let i=0;i<count;i++){
      const mx=fx[i]-x[i]*gravity,my=fy[i]-y[i]*gravity,m=Math.hypot(mx,my),scale=m>cap?cap/m:1;
      x[i]+=mx*scale;y[i]+=my*scale;
    }
  }
}

// Positions of the stars born by each epoch. Every epoch starts from the one before it, so a star
// moves only as far as its new lines and neighbours carry it: that drift is its proper motion.
export function layoutEpochs(stars,lines,days){
  const x=new Float64Array(stars.length),y=new Float64Array(stars.length);
  const near=stars.map(()=>[]),active=[],frames=[];
  let count=0,drawn=0;
  days.forEach((day,epoch)=>{
    const first=count;
    while(count<stars.length&&dayNumber(stars[count].born)<=day)count++;
    while(drawn<lines.length&&dayNumber(lines[drawn].born)<=day){
      const line=lines[drawn++];near[line.a].push(line.b);near[line.b].push(line.a);active.push(line);
    }
    for(let i=first;i<count;i++){
      // A star born with lines to earlier stars appears beside them; one without waits on the spiral.
      const anchors=near[i].filter(j=>j<i);
      if(!anchors.length){[x[i],y[i]]=spiral(i);continue}
      const angle=i*GOLDEN_ANGLE;
      x[i]=anchors.reduce((sum,j)=>sum+x[j],0)/anchors.length+LAYOUT.restLength*.6*Math.cos(angle);
      y[i]=anchors.reduce((sum,j)=>sum+y[j],0)/anchors.length+LAYOUT.restLength*.6*Math.sin(angle);
    }
    relax(x,y,count,active,epoch?LAYOUT.iterations:LAYOUT.firstIterations);
    frames.push({x:x.slice(0,count),y:y.slice(0,count)});
  });
  return frames;
}

// data/galaxy.json: stars [id,title,epoch,turned], lines [a,b,epoch,cited], and one frame of
// integer x,y pairs per epoch for the stars born by then. Stars are in order of birth, so the
// stars of an epoch are a prefix of the list.
export function buildGalaxy(rail,connections,times=null,limit=MAX_EPOCHS){
  const {stars,lines}=galaxyGraph(rail,connections,times);
  const days=epochDays(stars,lines,limit);
  const epochOf=seconds=>{const day=dayNumber(seconds),i=days.findIndex(d=>d>=day);return i<0?days.length-1:i};
  const frames=layoutEpochs(stars,lines,days);
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const frame of frames)for(let i=0;i<frame.x.length;i++){
    left=Math.min(left,frame.x[i]);right=Math.max(right,frame.x[i]);top=Math.min(top,frame.y[i]);bottom=Math.max(bottom,frame.y[i]);
  }
  if(!frames.length)left=top=right=bottom=0;
  const {margin}=LAYOUT;
  return {schemaVersion:GALAXY_VERSION,days:days.map(dayName),
    width:Math.ceil(right-left)+2*margin,height:Math.ceil(bottom-top)+2*margin,
    stars:stars.map(star=>[star.id,star.title,epochOf(star.born),star.turned]),
    lines:lines.map(line=>[line.a,line.b,epochOf(line.born),Number(line.cited)]),
    frames:frames.map(frame=>Array.from({length:frame.x.length*2},(_,k)=>
      Math.round(k%2?frame.y[k>>1]-top+margin:frame.x[k>>1]-left+margin)))};
}

// The times the published files carry: creation from the shelf, update from the 堆層 facts.
export function publishedTimes(shelf,strata=null){
  return {created:new Map(shelf.map(book=>[book.id,book.created])),
    updated:new Map(Object.entries(strata?.facts??{}).map(([id,fact])=>[id,fact[0]]))};
}

export function validGalaxy(data){
  if(data?.schemaVersion!==GALAXY_VERSION||![data.days,data.stars,data.lines,data.frames].every(Array.isArray))return false;
  const {days,stars,lines,frames,width,height}=data,epoch=value=>Number.isInteger(value)&&value>=0&&value<days.length;
  if(frames.length!==days.length||!Number.isInteger(width)||!Number.isInteger(height))return false;
  if(days.some((day,i)=>typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||(i&&days[i-1]>=day)))return false;
  if(stars.some((star,i)=>!Array.isArray(star)||star.length!==4||!Number.isInteger(star[3])||star[3]<0||!identifier.test(star[0])||typeof star[1]!=='string'||!star[1]||
     !epoch(star[2])||(i&&stars[i-1][2]>star[2])))return false;
  if(new Set(stars.map(star=>star[0])).size!==stars.length)return false;
  if(lines.some((line,i)=>!Array.isArray(line)||line.length!==4||!Number.isInteger(line[0])||!Number.isInteger(line[1])||
     line[0]<0||line[0]>=line[1]||line[1]>=stars.length||!epoch(line[2])||line[2]<stars[line[1]][2]||
     (line[3]!==0&&line[3]!==1)||(i&&lines[i-1][2]>line[2])))return false;
  let born=0;
  return frames.every((frame,i)=>{
    while(born<stars.length&&stars[born][2]<=i)born++;
    return Array.isArray(frame)&&frame.length===born*2&&
      frame.every((value,k)=>Number.isInteger(value)&&value>=0&&value<=(k%2?height:width));
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  // Usage: node scripts/build-galaxy.mjs [repository-root]
  const root=resolve(process.argv[2]??'.'),read=path=>JSON.parse(readFileSync(join(root,path),'utf8'));
  const connections=existsSync(join(root,'data/connections.json'))?read('data/connections.json'):null;
  const galaxy=buildGalaxy(read('data/railway.json'),connections,publishedTimes(read('data/shelf.json'),
    existsSync(join(root,'data/strata.json'))?read('data/strata.json'):null));
  if(!validGalaxy(galaxy))throw Error('Invalid galaxy');
  writeFileSync(join(root,'data/galaxy.json'),JSON.stringify(galaxy)+'\n');
  console.log('Galaxy',JSON.stringify({days:galaxy.days.length,stars:galaxy.stars.length,
    lines:galaxy.lines.length,cited:galaxy.lines.filter(line=>line[3]).length,width:galaxy.width,height:galaxy.height}));
}
