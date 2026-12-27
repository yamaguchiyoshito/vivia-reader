// Finds the words this library writes most and the order in which each page writes them (覆字,
// DESIGN.md), and stores them in data/word-writes.json. Read-only and anonymous: no credentials and
// no writes to Cosense. Every shelf page is read, one at a time; only which of the chosen words a
// page writes, and in what order, is kept: never a sentence or a page body.
// The library sync does not run this: the file is as of the day it was built. Run:
//   node scripts/build-word-writes.mjs            read the public project (about ten minutes)
//   --out <file>   write somewhere else      --limit <n>   read at most n pages (a check)
import {readFileSync,writeFileSync} from 'node:fs';
import {fetchJSON,listPages,libraryLines} from './public-cosense.mjs';
import {buildWordWrites,validWordWrites} from '../apps/reader/src/experiences/traces/model.js';

const arg=name=>{const i=process.argv.indexOf('--'+name);return i<0?null:process.argv[i+1]};
const out=arg('out')??'data/word-writes.json',limit=Number(arg('limit')??Infinity);
// The same lines the library sync keeps out of every published body.
const privateLine=/元のChatGPT会話|chatgpt\.com\/c\//i;
const delay=ms=>new Promise(r=>setTimeout(r,ms));

const shelf=JSON.parse(readFileSync('data/shelf.json','utf8'));
const list=await listPages(fetchJSON,delay),pages=[];
for(const book of shelf){
  if(pages.length>=limit)break;
  const page=list.get(book.id);
  // A page that changed its title or left since the shelf was built is skipped, not guessed.
  if(!page||page.title!==book.title)continue;
  const lines=(await libraryLines(page,fetchJSON)).filter(line=>!privateLine.test(line.text));
  pages.push({id:book.id,text:lines.map(line=>line.text).join('\n')});
  await delay(150);
}
const data=buildWordWrites(pages,Math.floor(Date.now()/1000));
if(!validWordWrites(data))throw Error('Invalid word writes');
writeFileSync(out,JSON.stringify(data)+'\n');
console.log('word writes',JSON.stringify({read:pages.length,words:data.words,pages:data.pages.length,
  writes:data.pages.reduce((n,page)=>n+page[1].length,0),out}));
