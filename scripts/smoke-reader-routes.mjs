// Browser contract against the exact published layout, without external network.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {existsSync,readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {EXPERIENCES} from '../apps/reader/src/app/experiences.js';

const root=resolve(process.argv[2]??'_site');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  try{
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));
    if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    const bytes=readFileSync(path);res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
async function createPage(width=1440){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await page.addInitScript(()=>{let seed=246813579;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  return {page,errors};
}
async function ready(page,entry){
  await page.waitForFunction(id=>{
    const p=document.getElementById(id);
    if(!p||p.hidden||!p.firstElementChild||p.firstElementChild.classList.contains('status'))return false;
    if(id==='observe')return !!p.querySelector('select')||p.textContent.includes('初回の観測データを収集中');
    if(id==='wandering')return !!p.querySelector('[data-walk-frame]');
    if(id==='shoreline')return !!p.querySelector('[data-shore-frame]');
    return p.firstElementChild.getBoundingClientRect().height>0;
  },entry.id,{timeout:30000});
  await page.waitForFunction(id=>document.querySelector('nav.tabs a[aria-current="page"]')?.id==='link-'+id,entry.id);
  assert.equal(await page.title(),entry.title+' | vivia.');
  assert.deepEqual(await page.locator('main > section:not([hidden])').evaluateAll(xs=>xs.map(x=>x.id)),[entry.id]);
  assert.equal(await page.locator('nav.tabs a[aria-current="page"]').count(),1);
}
const entry=id=>EXPERIENCES.find(x=>x.id===id);
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const e of EXPERIENCES){
    const {page,errors}=await createPage();
    try{await page.goto(base+'/#'+e.id,{waitUntil:'domcontentloaded'});await ready(page,e);assert.deepEqual(errors,[],e.id);}
    finally{await page.close()}
  }
  console.log('READER_DIRECT_ROUTES '+JSON.stringify({passed:EXPERIENCES.length}));
  for(const width of [390,1440]){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#shidoku');await ready(page,entry('shidoku'));
      // Save the actual opening passage, not a guessed excerpt from metadata.
      const quote=page.locator('#shidoku .sheet:not([inert]) .quote');
      await quote.click();
      await page.waitForFunction(()=>{try{return !!JSON.parse(sessionStorage.getItem('vivia-reader:last-article'))?.id}catch{return false}});
      const article=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('vivia-reader:last-article')).id);
      assert.match(article,/^[a-f0-9]{24}$/);assert.ok(existsSync(resolve(root,'data',article+'.json')));
      const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem('vivia-reader:passage:'+id)),article);
      assert.ok(saved?.text&&saved.seed);
      for(const e of EXPERIENCES.slice(1)){await page.locator('#link-'+e.id).click();await ready(page,e)}
      await page.evaluate(()=>location.hash='bottle');await ready(page,entry('shoreline'));await page.waitForURL(/#shoreline$/);
      await page.evaluate(()=>location.hash='shidoku');await ready(page,entry('shidoku'));
      await page.evaluate(id=>location.hash='shidoku/'+id,article);
      await page.waitForFunction(id=>location.hash==='#shidoku/'+id&&document.getElementById('shidoku')?.firstElementChild?.shadowRoot?.querySelector('.sheet:not([inert]) .quote')?.getAttribute('aria-expanded')==='true',article,{timeout:30000});
      await ready(page,entry('shidoku'));
      const resumed=await page.evaluate(id=>JSON.parse(localStorage.getItem('vivia-reader:passage:'+id)),article);
      assert.deepEqual(resumed,saved);
      await page.evaluate(()=>location.hash='unknown');await ready(page,entry('shidoku'));
      assert.deepEqual(errors,[]);
      console.log('READER_NAVIGATION '+JSON.stringify({width,passed:EXPERIENCES.length,alias:true,resume:true,unknown:true}));
    }finally{await page.close()}
  }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
