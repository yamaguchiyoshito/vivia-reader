// Build a single-file, offline Wandering review from the exact staged Reader site.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname,posix} from 'node:path';
const root=resolve(process.argv[2]??'_site'),out=resolve(process.argv[3]??'review-wandering/散策-preview.html');
const read=p=>readFileSync(resolve(root,p),'utf8'),json=p=>JSON.parse(read(p)),b64=s=>'data:text/javascript;base64,'+Buffer.from(s,'utf8').toString('base64');
const names=['shelf','landscape','connections','catalog'],snapshots=names.map(n=>json('data/'+n+'.json')),pages={};
for(const p of snapshots[3]){if(!/^[a-f0-9]{24}$/.test(p.id))continue;try{pages[p.id]=json('data/'+p.id+'.json')}catch{}}
const imports={},seen=new Set(),prefix='vv/';
imports[prefix+'preview-data.js']=b64('export const snapshots='+JSON.stringify(snapshots)+';\nexport const pages='+JSON.stringify(pages)+';');
// Follow every relative import from a module of the staged site (a public name at the root, or
// the built module it passes on) and give each module a name in the page's import map.
function visit(name){
 if(seen.has(name))return;seen.add(name);
 const source=read(name).replace(/((?:\bfrom\s*|\bimport\s*\(?\s*)['"`])(\.{1,2}\/[^'"`?#]+\.js)(?:\?[^'"`]*)?(['"`])/g,(_,a,dep,b)=>{
  const target=posix.normalize(posix.join(posix.dirname(name),dep));
  if(target.startsWith('../'))throw Error('Import leaves the staged site: '+dep);
  visit(target);return a+prefix+target+b});
 imports[prefix+name]=b64(source);
}
// The page carries its article bodies. The built article module keeps every other export; only
// readPage is answered from the page (an own export stands before a passed-on one).
function carryArticles(){
 const built=/^export \* from "\.\/(m\/[^"]+\/articles\.js)";/.exec(read('articles.js'))?.[1];
 if(!built||!seen.has(built))throw Error('Article module changed');
 imports[prefix+'preview-articles.js']=imports[prefix+built];
 imports[prefix+built]=b64("export * from 'vv/preview-articles.js';\nimport {pages} from 'vv/preview-data.js';\nexport async function readPage(id,signal){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const page=pages[id];if(!page)throw Error('記事を読み込めませんでした。');return {...page,lines:page.lines.map(text=>({text}))};}\n");
}
visit('wandering.js');visit('world-encounter.js');visit('articles.js');carryArticles();
const styles=['vds-interface.css','style.css','world.css','wandering.css'].map(read).join('\n');
const logo='data:image/svg+xml;base64,'+Buffer.from(read('assets/logo-icon-light.svg')).toString('base64');
const map=JSON.stringify({imports}).replace(/</g,'\\u003c');
const html='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>散策 | vivia. 評価版</title><style>'+styles.replace(/<\/style/gi,'<\\/style')+'</style><script type="importmap">'+map+'</script></head><body data-system="interface"><header class="masthead"><div class="bar"><a class="wordmark" href="https://scrapbox.io/vivia/" target="_blank" rel="noopener noreferrer"><img width="36" height="36" src="'+logo+'" alt=""><span>vivia.</span></a><nav class="tabs" aria-label="評価対象"><a href="#wandering" aria-current="page" id="link-wandering">散策</a></nav><span class="original">Landscape Continuity / 評価版</span></div></header><main><section id="wandering" aria-labelledby="link-wandering"><p class="status">風景を読み込み中…</p></section></main><script type="module">\n'+
 "import {mount} from 'vv/wandering.js';import {makeWorld} from 'vv/world-encounter.js';import {snapshots} from 'vv/preview-data.js';const panel=document.getElementById('wandering'),controller=new AbortController();try{mount(panel,makeWorld(...snapshots),controller.signal)}catch(e){panel.textContent='散策を読み込めませんでした。'+String(e?.message??e);console.error(e)}\n"+'</script></body></html>';
mkdirSync(dirname(out),{recursive:true});writeFileSync(out,html);console.log('Offline preview',out,'modules',seen.size,'local article bodies',Object.keys(pages).length,'bytes',Buffer.byteLength(html));
