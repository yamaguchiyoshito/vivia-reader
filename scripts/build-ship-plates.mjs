// Finds the pages that were mended on a later day (船, DESIGN.md) and stores their planks in
// data/ship-plates.json. Read-only and anonymous: no credentials and no writes to Cosense.
// Only a page whose last change falls on a later day than its making is read, one at a time; for
// each line the day it was last changed, whether that was a later day, its length, indent and kind
// are kept, the words of the later lines for the hull (at most 90 characters), and every line of
// the page with its mark for the copy icon (schema 2). All of it is already public in Cosense.
// The library sync does not run this: the file is as of the day it was built. Run:
//   node scripts/build-ship-plates.mjs            read the public project (a few minutes)
//   --out <file>   write somewhere else      --limit <n>   read at most n pages (a check)
import {readFileSync,writeFileSync} from 'node:fs';
import {fetchJSON,listPages,libraryLines} from './public-cosense.mjs';
import {buildShipPlates,validShipPlates,dayOf} from '../apps/reader/src/experiences/airships/model.js';

const arg=name=>{const i=process.argv.indexOf('--'+name);return i<0?null:process.argv[i+1]};
const out=arg('out')??'data/ship-plates.json',limit=Number(arg('limit')??Infinity);
// The same lines the library sync keeps out of every published body.
const privateLine=/元のChatGPT会話|chatgpt\.com\/c\//i;
const delay=ms=>new Promise(r=>setTimeout(r,ms));

const shelf=JSON.parse(readFileSync('data/shelf.json','utf8'));
const list=await listPages(fetchJSON,delay),pages=[];
for(const book of shelf){
  if(pages.length>=limit)break;
  const page=list.get(book.id);
  // A page that changed its title or left since the shelf was built is skipped, not guessed.
  if(!page||page.title!==book.title||dayOf(page.updated)<=dayOf(page.created))continue;
  const lines=(await libraryLines(page,fetchJSON)).filter(line=>!privateLine.test(line.text));
  if(lines.some(line=>!Number.isFinite(line.created)||!Number.isFinite(line.updated)))throw Error('Line without a time '+book.id);
  pages.push({id:book.id,created:page.created,lines});
  await delay(300);
}
const data=buildShipPlates(pages,Math.floor(Date.now()/1000));
if(!validShipPlates(data))throw Error('Invalid ship plates');
writeFileSync(out,JSON.stringify(data)+'\n');
console.log('ship plates',JSON.stringify({read:pages.length,ships:data.ships.length,planks:data.ships.reduce((a,s)=>a+s.plates.length,0),
  later:data.ships.reduce((a,s)=>a+s.words.length,0),out}));
