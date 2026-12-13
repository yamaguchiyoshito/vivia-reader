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
  const requests=[];page.on('request',req=>{const u=new URL(req.url());if(u.origin===base)requests.push(u.pathname)});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  return {page,errors,requests};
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
const publicEntry={shidoku:'reader.js',rail:'rail.js',map:'map.js',wandering:'wandering.js',rain:'rain.js',ripple:'ripple.js',shoreline:'shoreline.js',shoka:'shelf.js',trail:'trail.js',islands:'islands.js',discovery:'discovery.js',observe:'observe.js'};
function assertSelectedOnly(requests,id){const paths=new Set(requests);assert.ok(paths.has('/'+publicEntry[id]),'Selected module missing: '+id);const unwanted=Object.entries(publicEntry).filter(([name,file])=>name!==id&&paths.has('/'+file)).map(([name])=>name);assert.deepEqual(unwanted,[],'Unrelated entrypoints: '+id);}
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const e of EXPERIENCES){
    const {page,errors,requests}=await createPage();
    try{await page.goto(base+'/#'+e.id,{waitUntil:'domcontentloaded'});await ready(page,e);assert.deepEqual(errors,[],e.id);assertSelectedOnly(requests,e.id);}
    finally{await page.close()}
  }
  console.log('READER_DIRECT_ROUTES '+JSON.stringify({passed:EXPERIENCES.length,unrelatedEntrypoints:0}));
  for(const width of [390,1440]){
    const {page,errors,requests}=await createPage(width);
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
      const beforeCount=requests.filter(p=>p==='/data/'+article+'.json').length;
      assert.ok(beforeCount>=1);
      await page.evaluate(id=>location.hash='shidoku/'+id,article);
      await page.waitForFunction(id=>location.hash==='#shidoku/'+id&&document.getElementById('shidoku')?.firstElementChild?.shadowRoot?.querySelector('.sheet:not([inert]) .quote')?.getAttribute('aria-expanded')==='true',article,{timeout:30000});
      await ready(page,entry('shidoku'));
      const resumed=await page.evaluate(id=>JSON.parse(localStorage.getItem('vivia-reader:passage:'+id)),article);
      assert.deepEqual(resumed,saved);
      const afterCount=requests.filter(p=>p==='/data/'+article+'.json').length;
      assert.equal(afterCount,beforeCount,'Saved article must be reused from shared data cache');
      console.log('READER_ARTICLE_REUSE '+JSON.stringify({width,articleRequestsBefore:beforeCount,articleRequestsAfter:afterCount,additionalRequests:afterCount-beforeCount}));
      await page.evaluate(()=>location.hash='unknown');await ready(page,entry('shidoku'));
      assert.deepEqual(errors,[]);
      console.log('READER_NAVIGATION '+JSON.stringify({width,passed:EXPERIENCES.length,alias:true,resume:true,unknown:true}));
    }finally{await page.close()}
  }
  // A pending route must not attach UI after the user leaves it.
  {
    const {page,errors}=await createPage();
    let release,requested;
    const gate=new Promise(r=>{release=r}),started=new Promise(r=>{requested=r});
    try{
      await page.route('**/map.js*',async route=>{
        requested();await gate;await route.continue().catch(()=>{});
      });
      await page.goto(base+'/#map',{waitUntil:'domcontentloaded'});
      await started;
      await page.evaluate(()=>location.hash='observe');
      await ready(page,entry('observe'));
      release();
      await page.evaluate(async()=>{await import('./map.js?v=vds020-r04c1');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
      assert.equal(await page.locator('#map').evaluate(p=>p.childElementCount),0,'Canceled mount attached hidden UI');
      await page.evaluate(()=>location.hash='map');
      await ready(page,entry('map'));
      const host=await page.locator('#map').evaluate(p=>{p.firstElementChild.dataset.lifecycleProbe='retained';return p.firstElementChild.dataset.lifecycleProbe});
      await page.evaluate(()=>location.hash='observe');
      await ready(page,entry('observe'));
      await page.evaluate(()=>location.hash='map');
      await ready(page,entry('map'));
      assert.equal(await page.locator('#map').evaluate(p=>p.firstElementChild.dataset.lifecycleProbe),host);
      assert.deepEqual(errors,[]);
      console.log('READER_LIFECYCLE '+JSON.stringify({staleMount:false,retained:true,reopened:true}));
    }finally{release();await page.close()}
  }
  // Newly lazy entry modules must recover from an initial failed import.
  for(const id of ['shidoku','rail']){
    const {page}=await createPage();
    try{
      let blocked=true;
      await page.route('**/'+publicEntry[id]+'*',route=>blocked?route.fulfill({status:503,body:'temporary module failure'}):route.continue());
      await page.goto(base+'/#'+id);
      const retry=page.locator('#'+id+' .status').getByRole('button',{name:'再読み込み'});
      await retry.waitFor({state:'visible',timeout:30000});
      blocked=false;
      await retry.click();
      await page.waitForURL(url=>url.searchParams.has('retry')&&url.hash==='#'+id);
      await ready(page,entry(id));
      console.log('READER_MODULE_RECOVERY '+JSON.stringify({id,passed:true}));
    }finally{await page.close()}
  }
  // A failed data fetch must stay retryable without reloading the document.
  {
  const {page}=await createPage();
  try{
    let blocked=true;
    await page.route('**/data/landscape.json*',route=>blocked?route.fulfill({status:503,body:'temporary data failure'}):route.continue());
    await page.goto(base+'/#map');
    await page.evaluate(()=>window.__viviaRetryProbe=1);
    const retry=page.locator('#map .status').getByRole('button',{name:'再読み込み'});
    await retry.waitFor({state:'visible',timeout:30000});
    blocked=false;await retry.click();await ready(page,entry('map'));
    assert.equal(await page.evaluate(()=>window.__viviaRetryProbe),1);
    console.log('READER_DATA_RECOVERY '+JSON.stringify({id:'map',passed:true}));
  }finally{await page.close()}
  }
  // Compare actual repeated public body reads with the prior uncached contract.
  const fixture=JSON.parse(readFileSync(resolve(root,'data/catalog.json'),'utf8')).find(p=>/^[a-f0-9]{24}$/.test(p.id)&&existsSync(resolve(root,'data',p.id+'.json')));
  assert.ok(fixture);
  const {page,requests}=await createPage();
  try{
    await page.goto(base+'/#observe');await ready(page,entry('observe'));
    const id=fixture.id,path='/data/'+id+'.json',before=requests.filter(p=>p===path).length;
    const measured=await page.evaluate(async id=>{
      const {readPage}=await import('./articles.js?v=r04c1');
      const {readerData}=await import('./reader-resources.js?v=r04c1');
      const start=performance.now();
      const values=await Promise.all(Array.from({length:8},()=>readPage(id)));
      const sharedMs=performance.now()-start;
      values[0].lines[0].text='changed by one consumer';
      if(values[1].lines[0].text==='changed by one consumer')throw Error('Shared mutation');
      for(let i=0;i<8;i++)await readPage(id);
      return {sharedMs,stats:readerData.stats().articles};
    },id);
    const additional=requests.filter(p=>p===path).length-before;
    assert.equal(additional,1);assert.equal(measured.stats.started,1);assert.equal(measured.stats.joined,7);assert.equal(measured.stats.hits,8);
    console.log('READER_SHARED_REQUESTS '+JSON.stringify({calls:16,networkRequests:additional,joined:measured.stats.joined,hits:measured.stats.hits,sharedMs:measured.sharedMs}));
  }finally{await page.close()}
}finally{await browser?.close();await new Promise(r=>server.close(r))}
