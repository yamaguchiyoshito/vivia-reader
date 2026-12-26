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
// What later writing stands on. A page is cited once for each later layer that links to it, however many
// pages of that layer do; a layer's count is the sum over its pages. Links inside one layer and links
// from an older layer to a newer page (a later edit) are not counted.
export function standing(records,pages,owners,limit=5){
  const links=linkIndex(records),byId=new Map(pages.map(p=>[p.id,p])),cites=new Map();
  for(const p of pages){
    const from=owners.get(p)[90];
    for(const id of links.get(p.id)||[]){
      const target=byId.get(id);if(!target)continue;
      if(from.index>owners.get(target)[90].index){if(!cites.has(target))cites.set(target,new Set());cites.get(target).add(from)}
    }
  }
  const cited=new Map();let total=0;
  for(const [page,layers] of cites){const g=owners.get(page)[90];cited.set(g,(cited.get(g)||0)+layers.size);total+=layers.size}
  const max=Math.max(0,...cited.values());
  // Returning thoughts: used again by at least two later layers; most layers first, then oldest.
  const returning=[...cites].filter(([,layers])=>layers.size>=2)
    .sort(([a,x],[b,y])=>y.size-x.size||a.created-b.created||a.title.localeCompare(b.title,'ja')).slice(0,limit)
    .map(([page,layers])=>({page,layers:[...layers].sort((x,y)=>x.index-y.index)}));
  return {cited,max,total,citedPages:cites.size,returning,weight:g=>max?Math.log1p(cited.get(g)||0)/Math.log1p(max):0};
}
// A layer has a word only when its titles keep saying it: at least three titles and 15% of the layer, and
// at least 40% of all the titles that say it are here. This is a repeated word, not a judgement of theme.
function titleWords(title){
  const out=new Set(),text=String(title??'').normalize('NFKC');
  for(const run of text.match(/\p{Script=Han}+/gu)||[])for(let n=2;n<=Math.min(6,run.length);n++)for(let i=0;i+n<=run.length;i++)out.add(run.slice(i,i+n));
  for(const run of text.match(/[\p{Script=Katakana}ー]{3,}/gu)||[])out.add(run);
  for(const run of text.match(/[A-Za-z]{3,}/g)||[])out.add(run.toLowerCase());
  return out;
}
export function layerWords(layers,pages){
  const words=new Map(pages.map(p=>[p,titleWords(p.title)])),all=new Map(),out=new Map();
  for(const set of words.values())for(const w of set)all.set(w,(all.get(w)||0)+1);
  for(const g of layers){
    const here=new Map();for(const p of g.pages)for(const w of words.get(p))here.set(w,(here.get(w)||0)+1);
    let best=null;
    for(const [word,count] of here){
      if(count<3||count/g.pages.length<.15||count/all.get(word)<.4)continue;
      const score=count*count/all.get(word)*(1+word.length*.15);
      if(!best||score>best.score||score===best.score&&word<best.word)best={word,count,score};
    }
    if(best)out.set(g,{word:best.word,count:best.count});
  }
  return out;
}
// Seam between two layers of the section, in px.
export const SEAM=2;
export const stratumDepth=(count,i)=>(count-i-.5)/count;
// This is a display scale, not an additional temporal partition.
// The section is fitted to the height it is given, so that いま and はじまり are seen together: a layer is
// `fit · (3 + 2.6·√pages)` px and a seam `fit · SEAM`, where fit is at most 1 and at least a floor that
// keeps a one-page layer visible.
export const SECTION_FIT=Object.freeze({min:.3,max:1});
export function sectionHeight(count,fit=1){return fit*(3+2.6*Math.sqrt(Math.max(1,count)))}
export function sectionFit(room,counts,seam=SEAM){
  const full=counts.reduce((sum,n)=>sum+sectionHeight(n),0)+seam*Math.max(0,counts.length-1);
  if(!(room>0)||!full)return SECTION_FIT.max;
  return Math.min(SECTION_FIT.max,Math.max(SECTION_FIT.min,room/full));
}
// Height of the gap between two separated layers, in px, from the seconds nobody wrote: long silences are
// visibly longer (1.5 h ≈ 19, 7 h ≈ 36, 21 h ≈ 66), bounded so that a week away does not empty the screen.
export function gapHeight(seconds){return Math.round(12+5.5*Math.pow(Math.min(Math.max(0,seconds),72*3600)/3600,.75))}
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
      const band={pages:owner[15].pages};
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

// The tone of a layer: percent of the rule colour in paper.
export const layerTone=weight=>4+54*Math.max(0,Math.min(1,weight));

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
