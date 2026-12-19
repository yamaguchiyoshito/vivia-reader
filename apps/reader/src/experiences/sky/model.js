// The sky is a temporary selection space, not a semantic map.
export const FIELD_SIZE=18;
export const MAX_ARTICLE_STARS=23;
export function sampleSky(pages,random=Math.random,count=FIELD_SIZE){
  const unique=[...new Map(pages.filter(p=>/^[a-f0-9]{24}$/.test(p.id)&&typeof p.title==='string'&&p.title.trim()).map(p=>[p.id,p])).values()];
  for(let i=unique.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[unique[i],unique[j]]=[unique[j],unique[i]];
  }
  return unique.slice(0,count);
}
const normalize=title=>title.replace(/_/g,' ').trim();
const links=page=>Array.isArray(page.links)?page.links:[];
function areLinked(a,b){
  return links(a).some(t=>typeof t==='string'&&normalize(t)===normalize(b.title))
    ||links(b).some(t=>typeof t==='string'&&normalize(t)===normalize(a.title));
}
// Direction is part of the evidence: "forward" means a links to b in the catalog.
export function linkDirection(a,b){
  const names=(from,to)=>links(from).some(t=>typeof t==='string'&&normalize(t)===normalize(to.title));
  const forward=names(a,b),backward=names(b,a);
  return forward&&backward?'both':forward?'forward':backward?'backward':null;
}
// Only real catalog edges count. Chance is explicitly not a semantic recommendation.
export function thirdStar(pages,a,b,excluded=new Set(),random=Math.random){
  if(!a||!b||a.id===b.id)return null;
  const pool=sampleSky(pages,random,pages.length).filter(p=>p.id!==a.id&&p.id!==b.id&&!excluded.has(p.id));
  let best=null,score=-1;
  for(const page of pool){
    const evidence=Number(areLinked(a,page))+Number(areLinked(b,page));
    if(evidence>score){best=page;score=evidence;if(score===2)break}
  }
  if(!best)return null;
  const relations=[a,b].map(endpoint=>({endpoint,direction:linkDirection(endpoint,best)})).filter(r=>r.direction);
  return {page:best,evidence:score,relations};
}
export function createConstellation(){
  const selected=new Set(),lines=[];
  let current=null,previous=null;
  return {
    selected,lines,get current(){return current},get previous(){return previous},
    select(id){
      if(id===current)return false;
      previous=current;
      if(previous&&!lines.some(([a,b])=>a===previous&&b===id||a===id&&b===previous))lines.push([previous,id]);
      selected.add(id);current=id;return true;
    },
    clear(){selected.clear();lines.length=0;current=null;previous=null}
  };
}
export function starPosition(index,compact,jitterX=0,jitterY=0){
  const cols=compact?4:6,rows=compact?6:4;
  return {x:((index%cols+.5+jitterX)/cols)*100,y:((Math.floor(index/cols)+.5+jitterY)/rows)*100};
}

// Randomize occupancy as well as local offsets so the field has no empty reserved row.
export function skySlots(random=Math.random){
  const slots=Array.from({length:24},(_,i)=>i);
  for(let i=slots.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];
  }
  return slots;
}

// A repeatable stream for "tonight's sky": the same seed gives every observer the same field.
export function seededRandom(seed){
  let hash=2166136261;
  for(const char of String(seed)){hash^=char.codePointAt(0);hash=Math.imul(hash,16777619)}
  let state=hash>>>0;
  return ()=>{
    state=(state+0x6D2B79F5)|0;
    let t=Math.imul(state^state>>>15,1|state);
    t=(t+Math.imul(t^t>>>7,61|t))^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
// A night belongs to the date of its evening in Japan: it runs from noon to the next noon.
export function skyNight(now=new Date()){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now.getTime()-12*3600*1000));
}
