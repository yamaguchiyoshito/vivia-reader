// 堆層 (strata): pages laid down in creation order. Ported from the vivia. project script
// (scrapbox.io/vivia/custom-scripts, strata.js). Pure and safe to import from Node.
export const SECTION='section';
const stripTitle=s=>String(s??'').replace(/_/g,' ').normalize('NFKC').toLowerCase().trim();
export function hashKey(s){let n=2166136261;for(const c of String(s)){n=Math.imul(n^c.codePointAt(0),16777619)}return n>>>0}
const graphemes=new Intl.Segmenter('ja',{granularity:'grapheme'});
const sentences=new Intl.Segmenter('ja',{granularity:'sentence'});
function mediaURL(raw){
  if(!/^(?:https?:\/\/|\/files\/)/i.test(raw))return false;
  try{
    const u=new URL(raw,'https://scrapbox.io');
    return /\.(?:avif|bmp|gif|heic|jpe?g|png|svg|webp)$/i.test(u.pathname)||
      (/^(?:www\.)?gyazo\.com$/i.test(u.hostname)&&/^\/[a-f0-9]{32}(?:\/raw)?\/?$/i.test(u.pathname));
  }catch{return false}
}
const remote=/^(?:https?:\/\/|\/files\/)/i;
function embeds(s,representative=''){
  // Only actual source tokens. CSS, inline code and video poster metadata are not embeds.
  const tokens=s.match(/\[[^\[\]\n]+\]/g)||[];
  for(const token of tokens){
    const parts=token.slice(1,-1).trim().split(/\s+/);
    if(parts.length===1&&mediaURL(parts[0]))return true;
    if(parts.length===2&&parts.every(part=>remote.test(part))&&mediaURL(parts[0]))return true;
  }
  return !!representative&&mediaURL(representative)&&s.trim()===representative;
}
function proseOf(s){
  let t=s.trim().replace(/^>+\s*/,'').replace(/(?:^|\s)#[^\s\[\]]+/gu,' ').trim();
  const atoms=t.match(/\[[^\[\]]*\]|\S+/g)||[];
  if(atoms.length&&atoms.every(a=>/^\[[^\[\]]+\]$/.test(a)&&!/^\[[*\/~_-]+\s/.test(a)||remote.test(a)))return '';
  for(let i=0;i<5;i++){
    const prev=t;
    t=t.replace(/\[([^\[\]]+)\]/g,(_,inner)=>{
      const val=inner.trim(),w=val.split(/\s+/);
      if(w.every(p=>remote.test(p))||/\.icon(?:\*\d+)?$/i.test(val))return '';
      if(/^[*\/~_-]+\s/.test(val))return val.replace(/^[*\/~_-]+\s+/,'');
      if(remote.test(w[0]))return w.slice(1).join(' ');
      if(remote.test(w.at(-1)))return w.slice(0,-1).join(' ');
      return val;
    });
    if(t===prev)break;
  }
  return t.replace(/https?:\/\/[^\s\[\]]+/g,'').replace(/\s+/gu,' ').trim();
}
function lengthOK(text){let n=0;for(const part of graphemes.segment(text))if(++n>60)return false;return true}
function isShort(text){
  if(!text||!/[\p{L}\p{N}]/u.test(text))return false;
  if(!lengthOK(text))return false;
  return [...sentences.segment(text)].filter(x=>/[\p{L}\p{N}]/u.test(x.segment)).length===1;
}
// Two facts about one page body: it embeds an image; its prose is one sentence of at most 60 graphemes.
export function articleFacts(detail){
  if(!Array.isArray(detail?.lines))throw Error('本文の形式が異なります');
  let block=null,image=false,body='',tooLong=false;
  for(const line of detail.lines.slice(1)){
    const raw=typeof line==='string'?line:line.text;if(typeof raw!=='string')throw Error('本文の形式が異なります');
    if(!raw.trim())continue;
    const indent=raw.length-raw.trimStart().length;
    if(block!==null&&indent>block)continue;block=null;
    if(/^(?:code|table):/i.test(raw.trimStart())){block=indent;continue}
    const text=raw.replace(/`[^`]*`/g,'');
    if(!image)image=embeds(text,detail.image);
    if(!tooLong){
      const p=proseOf(text);
      if(p){body+=(body?(/[、，,]$/.test(body)?'':'\n'):'')+p;if(!lengthOK(body))tooLong=true}
    }
    if(image&&tooLong)break;
  }
  return {image,short:!tooLong&&isShort(body)};
}
// The list description is a preview. Use it only when it proves BOTH facts.
export function previewFacts(p){
  const d=p.descriptions;if(!Array.isArray(d)||!mediaURL(p.image||''))return null;
  if(!d.some(s=>typeof s==='string'&&s.trim()==='['+p.image+']'))return null;
  const long=d.some(s=>typeof s==='string'&&s.length>60&&!/[\[\]\x60<>#]/.test(s)&&!/^\s*(?:https?:|code:|table:)/i.test(s)&&!lengthOK(s.trim()));
  return long?{image:true,short:false}:null;
}
export function linkIndex(records){
  const exact=new Map(),folded=new Map(),out=new Map();
  for(const p of records){exact.set(p.title,p.id);const k=stripTitle(p.title);folded.set(k,folded.has(k)?null:p.id)}
  for(const p of records){
    const targets=new Set();
    for(const title of p.links||[]){const to=exact.get(title)||folded.get(stripTitle(title));if(to&&to!==p.id)targets.add(to)}
    out.set(p.id,targets);
  }
  return out;
}
export function textureModel(pages,lookup,links){
  const grains=[],lines=[],targets=new Map();let run=[];
  const flush=()=>{if(run.length>=3)for(const i of run)lines.push(i);run=[]};
  for(let i=0;i<pages.length;i++){
    const p=pages[i],f=lookup(p);
    if(f?.image)grains.push(i);
    if(f?.short)run.push(i);else flush();
    for(const to of links?.get(p.id)||[]){if(!targets.has(to))targets.set(to,[]);targets.get(to).push(i)}
  }
  flush();return {grains,lines,targets};
}
export function traceIndex(records,pages,owners){
  const links=linkIndex(records),byTarget=new Map();
  for(let i=pages.length-1;i>=0;i--){
    const p=pages[i];
    for(const id of links.get(p.id)||[]){
      if(!byTarget.has(id))byTarget.set(id,{sources:[],beds:new Set()});
      const hit=byTarget.get(id);hit.sources.push(p);hit.beds.add(owners.get(p)[90]);
    }
  }
  return {links,byTarget};
}
export function createTitlePicker(random=Math.random){
  const usedBeds=new Set(),usedPages=new WeakMap();let previousBed=null,previousPage=null;
  const take=(all,used,previous)=>{
    let fresh=all.filter(x=>!used.has(x));if(!fresh.length){used.clear();fresh=all}
    if(fresh.length>1&&fresh.includes(previous))fresh=fresh.filter(x=>x!==previous);
    const x=fresh[Math.floor(random()*fresh.length)];used.add(x);return x;
  };
  return options=>{
    if(!options.size)return null;
    const g=take([...options.keys()],usedBeds,previousBed);
    if(!usedPages.has(g))usedPages.set(g,new Set());
    const p=take(options.get(g),usedPages.get(g),previousPage);
    previousBed=g;previousPage=p;return [g,p];
  };
}
export const stratumDepth=(count,i)=>(count-i-.5)/count;
export const MINERALS=Object.freeze(['#809886','#b29d75','#849ba0']);
// This is a display scale, not an additional temporal partition.
export function sectionHeight(count){return 22+9*Math.sqrt(Math.max(1,count))}
export function seamStrength(seconds){
  const ratio=Math.max(1,seconds/5400);
  return .14+.80*(1-Math.pow(ratio,-1/2.7));
}
// A new layer starts when the gap to the previous page reaches 90 minutes (or 15 at the fine scale).
export function groupStrata(input){
  const pages=input.filter(p=>Number.isFinite(p.created)&&p.created>0)
    .sort((a,b)=>a.created-b.created||a.title.localeCompare(b.title,'ja'));
  const groups=new Map([[90,[]],[15,[]]]),owners=new Map();
  pages.forEach((p,i)=>{
    const gap=i?p.created-pages[i-1].created:Infinity,owner={};
    for(const [m,layers] of groups){
      if(gap>=m*60)layers.push({pages:[],bands:[],index:layers.length});
      owner[m]=layers.at(-1);owner[m].pages.push(p);
    }
    if(gap>=900){
      const band={color:MINERALS[owner[90].index%3],pages:owner[15].pages};
      owner[90].bands.push(band);owner[15].bands.push(band);
    }
    owner[SECTION]=owner[90];owners.set(p,owner);
  });
  for(const layers of groups.values())layers.reverse();
  groups.set(SECTION,groups.get(90));
  return {groups,owners,pages,missing:input.length-pages.length};
}
// Keep the same screen coordinate even at a scroll limit or with a one-row result.
export function anchorPlan(delta,room){
  const shift=Math.round(delta);
  return {before:Math.max(0,-shift),after:Math.max(0,shift-room),scroll:Math.max(0,shift),fraction:shift-delta};
}

// Published facts index: {schemaVersion, facts:{id:[updated, image 0|1, short 0|1]}}.
export const STRATA_VERSION=1;
export function validStrata(index){
  return index?.schemaVersion===STRATA_VERSION&&index.facts!==null&&typeof index.facts==='object'&&!Array.isArray(index.facts)&&
    Object.entries(index.facts).every(([id,f])=>/^[a-f0-9]{24}$/.test(id)&&Array.isArray(f)&&f.length===3&&Number.isFinite(f[0])&&
      (f[1]===0||f[1]===1)&&(f[2]===0||f[2]===1));
}
// Join the shelf (creation time), the rail index (links) and the facts into the records the view draws.
export function strataRecords(shelf,rail,index){
  const links=new Map((rail??[]).map(page=>[page.id,page.links])),facts=validStrata(index)?index.facts:{};
  return shelf.map(book=>{
    const f=Object.hasOwn(facts,book.id)?facts[book.id]:null;
    return {id:book.id,title:book.title,created:book.created,links:links.get(book.id)??[],
      facts:f?{image:f[1]===1,short:f[2]===1}:null};
  });
}
