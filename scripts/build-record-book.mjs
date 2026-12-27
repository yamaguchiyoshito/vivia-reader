// Builds the record book (記録帳, apps/reader/src/data/record-book.js) of the public project and
// stores it in data/record-book.json. Read-only and anonymous: no credentials and no writes to
// Cosense. Every shelf page is read, one at a time; a body is counted and let go: the file holds
// times, sizes, the order of the chosen words and the days of the lines, never a sentence.
// The library sync does not run this: the file is as of the day it was built. Run:
//   node scripts/build-record-book.mjs            read the public project (about ten minutes)
//   --out <file>   write somewhere else      --limit <n>   read at most n pages (a check)
import {readFileSync,writeFileSync} from 'node:fs';
import {fetchJSON,listPages,libraryLines} from './public-cosense.mjs';
import {buildRecordBook,validRecordBook} from '../apps/reader/src/data/record-book.js';

const arg=name=>{const i=process.argv.indexOf('--'+name);return i<0?null:process.argv[i+1]};
const out=arg('out')??'data/record-book.json',limit=Number(arg('limit')??Infinity);
// The same lines the library sync keeps out of every published body.
const privateLine=/元のChatGPT会話|chatgpt\.com\/c\//i;
const delay=ms=>new Promise(r=>setTimeout(r,ms));

const shelf=JSON.parse(readFileSync('data/shelf.json','utf8'));
const list=await listPages(fetchJSON,delay),pages=[];
for(const book of shelf){
  if(pages.length>=limit)break;
  const page=list.get(book.id);
  // A page that changed its title or left since the shelf was built is skipped, not guessed.
  if(!page||page.title!==book.title||!(book.created>0))continue;
  const lines=(await libraryLines(page,fetchJSON)).filter(line=>!privateLine.test(line.text));
  if(!lines.length)continue;
  pages.push({id:book.id,title:book.title,created:book.created,updated:Math.max(book.created,page.updated),
    lines:lines.map(line=>({text:line.text,created:line.created}))});
  await delay(150);
}
const data=buildRecordBook(pages,{asOf:Math.floor(Date.now()/1000),source:{kind:'cosense',project:'vivia'}});
if(!validRecordBook(data))throw Error('Invalid record book');
writeFileSync(out,JSON.stringify(data)+'\n');
console.log('record book',JSON.stringify({read:pages.length,words:data.words,
  writes:data.pages.reduce((n,page)=>n+page.words.length,0),lines:data.pages.reduce((n,page)=>n+page.lines,0),out}));
