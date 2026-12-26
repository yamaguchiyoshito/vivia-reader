// 図鑑 (zukan): every shelf page as a card. Ported from the vivia. project user script
// (the 図鑑 tab: card grid, grid controls, sort order). Pure and safe to import from Node.
import {linkIndex} from '../strata/model.js?v=strata2';

export const FIGURES_VERSION=1;
// An image is published only as an https URL, without credentials, on a host the project's
// pages already use for figures: Cosense files, Gyazo and YouTube thumbnails. Any other host
// is left out, so a visitor's browser is never sent to an arbitrary site by a card.
const figureHosts=url=>(url.hostname==='scrapbox.io'&&url.pathname.startsWith('/files/'))||
  url.hostname==='gyazo.com'||url.hostname==='i.gyazo.com'||url.hostname==='i.ytimg.com';
export function figureURL(value){
  if(typeof value!=='string'||!/^https:\/\//i.test(value))return null;
  try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&figureHosts(url)?url.href:null}catch{return null}
}
export function validFigures(index){
  return index?.schemaVersion===FIGURES_VERSION&&index.images!==null&&typeof index.images==='object'&&!Array.isArray(index.images)&&
    Object.entries(index.images).every(([id,url])=>/^[a-f0-9]{24}$/.test(id)&&figureURL(url)===url);
}
// The list image of each shelf page, in shelf order.
export function buildFigures(shelf,list){
  const images={};
  for(const book of shelf){const url=figureURL(list.get(book.id)?.image);if(url)images[book.id]=url}
  return {schemaVersion:FIGURES_VERSION,images:Object.fromEntries(Object.entries(images).sort(([a],[b])=>a.localeCompare(b)))};
}
// Cosense serves a small rendition of its own files.
export function thumbURL(src){return /^https:\/\/scrapbox\.io\/files\/[^?#]+$/.test(src)?src+'?type=thumbnail':src}

// Join the shelf with the rail index (links), the strata facts (updated) and the figures.
export function zukanRecords(shelf,rail,strata,figures){
  const links=linkIndex((rail??[]).map(page=>({id:page.id,title:page.title,links:page.links}))),linked=new Map();
  for(const targets of links.values())for(const id of targets)linked.set(id,(linked.get(id)??0)+1);
  const facts=strata?.facts??{},images=validFigures(figures)?figures.images:{};
  return shelf.map(book=>({id:book.id,title:book.title,excerpt:book.excerpt??'',
    created:Number.isFinite(book.created)?book.created:null,
    updated:Number.isFinite(facts[book.id]?.[0])?facts[book.id][0]:null,
    linked:linked.get(book.id)??0,image:Object.hasOwn(images,book.id)?images[book.id]:null}));
}

// A stored excerpt as it should be read on a card or a slip. The stored text keeps the
// page's own notation; this removes what is notation rather than words: code ticks,
// heading marks, a leading list mark, bold brackets, bare addresses, the quote mark, and the title
// when the page repeats it as its first line. `quote` tells that the page opens by quoting.
export function tidyExcerpt(title,excerpt){
  let text=typeof excerpt==='string'?excerpt:'';
  const quote=/^\s*>/.test(text);
  text=text.replace(/`{3,}\w*/g,' ').replace(/\\?`/g,' ')
    .replace(/https?:\/\/\S+/g,' ')
    .replace(/\[\*+\s*/g,'').replace(/[\[\]]/g,'')
    .replace(/(^|\s)(?:#{1,6}|>)\s*(?=\S)/g,'$1')
    .replace(/\s+/g,' ').trim().replace(/^[-*+]\s+/,'');
  const head=typeof title==='string'?title.trim():'';
  if(head&&text.startsWith(head)&&(text.length===head.length||/\s/.test(text[head.length])))text=text.slice(head.length).trim();
  return {text,quote:quote&&text!==''};
}

export const SORTS=Object.freeze([['created','作成日時'],['updated','更新日時'],['linked','被リンク数'],['title','タイトル']]);
export const WORDS=Object.freeze({created:['古い順','新しい順'],updated:['古い順','新しい順'],linked:['少ない順','多い順'],title:['A→Z','Z→A']});
export const naturalOrder=key=>key==='title'?'asc':'desc';
// Ascending by key, title as the tie-break; pages without a value come last in either direction.
export function sortRecords(records,key,order){
  if(!Object.hasOwn(WORDS,key))throw Error('Unknown sort: '+key);
  const byTitle=(a,b)=>a.title.localeCompare(b.title,'ja'),sign=order==='asc'?1:-1;
  const known=records.filter(r=>key==='title'||r[key]!==null),unknown=records.filter(r=>key!=='title'&&r[key]===null);
  known.sort(key==='title'?(a,b)=>sign*byTitle(a,b):(a,b)=>sign*(a[key]-b[key])||byTitle(a,b));
  return known.concat(unknown.sort(byTitle));
}

export const GRID_DEFAULTS=Object.freeze({columns:'auto',size:147,ratio:'1.1',gap:12,sort:'created',order:''});
export const RATIOS=Object.freeze([['0.5','横長 2:1'],['0.65','横長'],['0.8','やや横長'],['1','正方形'],['1.1','標準'],['1.5','縦長'],['2','縦長 1:2']]);
const clamp=(value,min,max,fallback)=>Number.isFinite(Number(value))?Math.min(max,Math.max(min,Math.round(Number(value)))):fallback;
// Anything read back from storage is reduced to the values the controls can produce.
export function gridSettings(raw){
  const d=GRID_DEFAULTS,s=raw!==null&&typeof raw==='object'?raw:{};
  const columns=s.columns==='auto'||(Number.isInteger(Number(s.columns))&&Number(s.columns)>=2&&Number(s.columns)<=12)?String(s.columns):d.columns;
  return {columns,size:clamp(s.size,100,400,d.size),ratio:RATIOS.some(([value])=>value===s.ratio)?s.ratio:d.ratio,
    gap:clamp(s.gap,2,32,d.gap),sort:Object.hasOwn(WORDS,s.sort)?s.sort:d.sort,order:s.order==='asc'||s.order==='desc'?s.order:''};
}
export function gridStyle(settings){
  return {columns:settings.columns==='auto'?'repeat(auto-fill, minmax('+settings.size+'px, 1fr))':'repeat('+settings.columns+', minmax(0, 1fr))',
    ratio:'1 / '+settings.ratio,gap:settings.gap+'px'};
}
