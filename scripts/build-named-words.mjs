// Finds the words this library named (名, DESIGN.md) and stores them in data/named-words.json.
// Read-only and anonymous: no credentials and no writes to Cosense. Only the naming sentence of a
// word is kept, never a page body.
//
// The library sync keeps the file current a few pages at a time (namedPlan / namedAdvance below):
// it reads only the pages that changed since they were last read, and remembers what it has read
// in editorial/named-words-state.json. Running this file rebuilds everything at once instead:
//   node scripts/build-named-words.mjs                 read every public page (about 10 minutes)
//   node scripts/build-named-words.mjs --from <dir>    read <dir>/<page id>.txt instead (one line per line)
//   --out <file>   write somewhere else      --limit <n>   read only the first n pages (a check)
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fetchJSON,listPages,libraryLines} from './public-cosense.mjs';
import {buildNamedWords,validNamedWords,namedIn,termKey,NAMED_VERSION,MIN_TERM} from '../apps/reader/src/experiences/towers/model.js';

export const NAMED_STATE_VERSION=1;
// Bodies read per run only for the named words. The rest wait for a later run.
export const NAMED_FETCH_LIMIT=60;
// A state written by a whole rebuild: the next sync takes the stored words as read on their day.
export const seedState=()=>({schemaVersion:NAMED_STATE_VERSION,rule:NAMED_VERSION,seed:true});
export const validNamedState=state=>!!state&&state.schemaVersion===NAMED_STATE_VERSION&&state.rule===NAMED_VERSION&&!state.seed&&
  !!state.pages&&typeof state.pages==='object'&&!!state.words&&typeof state.words==='object';

// What is known before a run, and which pages to read. shelf: [{id, created}], list: Map id -> {updated}.
// state.pages: {id: [updated when read, [{term, en, sentence}]]}; state.words: {key: {page, uses, unchecked}}.
// `unchecked` are later pages that have not been read since the word was found.
export function namedPlan(state,named,shelf,list){
  let pages={},words={};
  if(validNamedState(state)){pages=state.pages;words=state.words}
  else if(state?.seed&&state.rule===NAMED_VERSION&&validNamedWords(named)){
    // Pages untouched since an hour before the rebuild are as the rebuild read them.
    const cut=named.asOf-3600;
    for(const book of shelf){const updated=list.get(book.id).updated;if(updated<=cut)pages[book.id]=[updated,[]]}
    for(const word of named.words){
      if(!pages[word.page])continue;
      pages[word.page][1].push({term:word.term,en:word.en,sentence:word.sentence});
      words[termKey(word.term)]={page:word.page,uses:word.uses.filter(id=>pages[id]),unchecked:[]};
    }
  }
  const ids=new Set(shelf.map(book=>book.id));
  const changed=shelf.filter(book=>pages[book.id]?.[0]!==list.get(book.id).updated).map(book=>book.id),first=new Set(changed);
  const unchecked=[...new Set(Object.values(words).flatMap(word=>word.unchecked))].filter(id=>ids.has(id)&&!first.has(id));
  return {pages,words,wanted:[...changed,...unchecked]};
}
// The state and the public file after a run. bodies: Map id -> [line text], private lines removed,
// for every page read in this run. The result equals a whole rebuild once nothing is waiting.
export function namedAdvance(plan,shelf,list,bodies,now){
  const created=new Map(shelf.map(book=>[book.id,book.created]));
  const order=(a,b)=>created.get(a)-created.get(b)||a.localeCompare(b),sorted=shelf.map(book=>book.id).sort(order);
  const pages={};
  for(const id of [...sorted].sort()){
    if(bodies.has(id))pages[id]=[list.get(id).updated,namedIn(bodies.get(id))];
    else if(plan.pages[id])pages[id]=plan.pages[id];
  }
  // A word belongs to the earliest page that names it.
  const owner=new Map(),entry=new Map();
  for(const id of sorted)for(const word of pages[id]?.[1]??[]){
    const key=termKey(word.term);
    if(!owner.has(key)){owner.set(key,id);entry.set(key,word)}
  }
  const words={};
  for(const [key,page] of owner){
    const before=plan.words[key],long=key.length>=MIN_TERM;
    if(!long)words[key]={page,uses:[],unchecked:[]};
    else if(before?.page===page)words[key]={page,uses:before.uses.filter(id=>created.has(id)),unchecked:before.unchecked.filter(id=>created.has(id))};
    // A new word, or one whose first naming moved: every later page has to be looked at again.
    else words[key]={page,uses:[],unchecked:sorted.filter(id=>id!==page&&created.get(id)>created.get(page))};
  }
  for(const [id,lines] of bodies){
    if(!created.has(id))continue;
    const text=termKey(lines.join('\n'));
    for(const [key,word] of Object.entries(words)){
      if(key.length<MIN_TERM)continue;
      word.uses=word.uses.filter(use=>use!==id);word.unchecked=word.unchecked.filter(use=>use!==id);
      if(id!==word.page&&created.get(id)>created.get(word.page)&&text.includes(key))word.uses.push(id);
    }
  }
  for(const word of Object.values(words))word.uses.sort(order);
  const named={schemaVersion:NAMED_VERSION,asOf:now,words:[...owner].map(([key,page])=>({...entry.get(key),page,uses:words[key].uses}))};
  const unread=sorted.filter(id=>!pages[id]).length,waiting=new Set(Object.values(words).flatMap(word=>word.unchecked));
  return {state:{schemaVersion:NAMED_STATE_VERSION,rule:NAMED_VERSION,pages,words:Object.fromEntries(Object.entries(words).sort(([a],[b])=>a.localeCompare(b)))},named,
    stats:{words:named.words.length,used:named.words.filter(word=>word.uses.length).length,read:[...bodies.keys()].filter(id=>created.has(id)).length,waiting:unread+[...waiting].filter(id=>pages[id]).length}};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
const arg=name=>{const i=process.argv.indexOf('--'+name);return i<0?null:process.argv[i+1]};
const from=arg('from'),out=arg('out')??'data/named-words.json',limit=Number(arg('limit')??Infinity);
// The same lines the library sync keeps out of every published body.
const privateLine=/元のChatGPT会話|chatgpt\.com\/c\//i;
const delay=ms=>new Promise(r=>setTimeout(r,ms));

const shelf=JSON.parse(readFileSync('data/shelf.json','utf8')).slice(0,limit);
const pages=[];
if(from){
  for(const book of shelf){
    const file=join(from,book.id+'.txt');
    if(!existsSync(file))throw Error('Missing body '+book.id);
    pages.push({id:book.id,title:book.title,created:book.created,lines:readFileSync(file,'utf8').split('\n')});
  }
}else{
  const list=await listPages(fetchJSON,delay);
  for(const book of shelf){
    const page=list.get(book.id);
    // A page that changed its title or left since the shelf was built is skipped, not guessed.
    if(!page||page.title!==book.title)continue;
    pages.push({id:book.id,title:book.title,created:book.created,lines:(await libraryLines(page,fetchJSON)).map(line=>line.text)});
    await delay(300);
  }
}
for(const page of pages)page.lines=page.lines.filter(line=>!privateLine.test(line));
const data=buildNamedWords(pages,Math.floor(Date.now()/1000));
if(!validNamedWords(data))throw Error('Invalid named words');
writeFileSync(out,JSON.stringify(data)+'\n');
// The sync starts again from this rebuild.
if(out==='data/named-words.json'&&limit===Infinity)writeFileSync('editorial/named-words-state.json',JSON.stringify(seedState())+'\n');
console.log('named words',JSON.stringify({pages:pages.length,words:data.words.length,used:data.words.filter(word=>word.uses.length).length,out}));
}
