// Finds the words this library named (塔, DESIGN.md) and stores them in data/named-words.json.
// Read-only and anonymous: no credentials and no writes to Cosense. Every shelf page's body is
// read once, one at a time; only the naming sentence of a word is kept, never a page body.
// The library sync does not run this: the file is as of the day it was built. Run:
//   node scripts/build-named-words.mjs                 read the public project (about 10 minutes)
//   node scripts/build-named-words.mjs --from <dir>    read <dir>/<page id>.txt instead (one line per line)
//   --out <file>   write somewhere else      --limit <n>   read only the first n pages (a check)
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fetchJSON,listPages,libraryLines} from './public-cosense.mjs';
import {buildNamedWords,validNamedWords} from '../apps/reader/src/experiences/towers/model.js';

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
console.log('named words',JSON.stringify({pages:pages.length,words:data.words.length,used:data.words.filter(word=>word.uses.length).length,out}));
