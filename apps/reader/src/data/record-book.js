// The record book (記録帳): everything a work may read about one person's writing, in one file.
// It holds when each page was made and changed, how much it holds, which of the words written
// most it writes and in what order, and on which days its lines were written. It never holds a
// sentence or a page body: the builder reads a body, counts, and lets it go. Pure: no DOM.
//
// Tiers. Required: id, title, created, updated, chars, lines. Standard: words (the order in which a
// page writes the chosen words) and days (how many of its lines were written on which day).
// Links and views are optional and not stored yet. A work says which tiers it reads.
import {buildWordWrites,validWordWrites,WORD_COUNT,DAY} from '../experiences/traces/model.js?v=traces10';

export const RECORD_BOOK_SCHEMA=1;
const jstDay=seconds=>Math.floor((seconds+9*3600)/DAY);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const whole=x=>Number.isInteger(x)&&x>=0;

// pages: [{id,title,created,updated,lines:[{text,created?}]}] → the book. The order of `pages`
// is kept. `text` is used for counting only and is not stored.
export function buildRecordBook(pages,{asOf,source,count=WORD_COUNT}){
  const texts=pages.map(page=>page.lines.map(line=>line.text).join('\n'));
  const writes=buildWordWrites(pages.map((page,i)=>({id:page.id,text:texts[i]})),asOf,count);
  const order=new Map(writes.pages);
  return {schemaVersion:RECORD_BOOK_SCHEMA,asOf,source,words:writes.words,pages:pages.map(page=>{
    const first=jstDay(page.created),days=new Map();
    for(const line of page.lines){
      // A line with no time of its own is counted on the day the page was made.
      const day=Math.max(0,(Number.isFinite(line.created)&&line.created>0?jstDay(line.created):first)-first);
      days.set(day,(days.get(day)??0)+1);
    }
    return {id:page.id,title:page.title,created:page.created,updated:page.updated,
      chars:page.lines.reduce((n,line)=>n+[...line.text].length,0),lines:page.lines.length,
      words:order.get(page.id)??'',days:[...days].sort((a,b)=>a[0]-b[0])};
  })};
}

export function validRecordBook(x){
  if(!object(x)||x.schemaVersion!==RECORD_BOOK_SCHEMA||!Number.isFinite(x.asOf)||!object(x.source)||typeof x.source.kind!=='string'||!Array.isArray(x.words)||!Array.isArray(x.pages))return false;
  const ids=new Set();
  for(const page of x.pages){
    if(!object(page)||typeof page.id!=='string'||!page.id||ids.has(page.id)||typeof page.title!=='string'||!page.title)return false;
    if(!Number.isFinite(page.created)||page.created<=0||!Number.isFinite(page.updated)||page.updated<page.created)return false;
    if(!whole(page.chars)||!whole(page.lines)||page.lines<1||typeof page.words!=='string'||!Array.isArray(page.days))return false;
    let lines=0,last=-1;
    for(const entry of page.days){
      if(!Array.isArray(entry)||entry.length!==2||!whole(entry[0])||!whole(entry[1])||entry[1]<1||entry[0]<=last)return false;
      last=entry[0];lines+=entry[1];
    }
    if(lines!==page.lines)return false;
    ids.add(page.id);
  }
  return validWordWrites(wordWrites(x));
}

// What 覆字 reads, cut from the book: the order of the words, and the shelf it is laid on.
function wordWrites(book){
  return {schemaVersion:1,asOf:book.asOf,words:book.words,pages:book.pages.filter(page=>page.words).map(page=>[page.id,page.words])};
}
export function writingParts(book){
  return {writes:wordWrites(book),shelf:book.pages.map(page=>({id:page.id,title:page.title,created:page.created}))};
}

// A book as it stood at the end of an earlier day (Asia/Tokyo), for checking a work against less
// writing. Pages made later are left out; the words are not chosen again.
export function recordBookUntil(book,seconds){
  return {...book,asOf:Math.min(book.asOf,seconds),pages:book.pages.filter(page=>page.created<=seconds)};
}
