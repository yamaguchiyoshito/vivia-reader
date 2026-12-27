// Browser integration and performance on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.TRACES_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const shelf=JSON.parse(readFileSync(resolve(root,'data/shelf.json'),'utf8'));
const norm=s=>String(s??'').normalize('NFKC').toLocaleLowerCase('ja');
const expected=shelf.filter(b=>b.created>0&&(norm(b.title).includes('認識')||norm(b.excerpt).includes('認識'))).length;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#traces'),art=ui.locator('.traces-art'),ready=()=>page.waitForFunction(()=>document.querySelector('#traces > div')?.shadowRoot?.querySelector('.traces-art')?.dataset.tracesReady==='true',null,{timeout:60000});
  const started=Date.now();await page.goto(base+'/#traces');await ready();const initial=Date.now()-started;
  assert.equal(await page.title(),'痕 | vivia.');
  const initialMarks=await ui.locator('canvas').evaluate(c=>c.markData.length);assert.equal(initialMarks,expected);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  const initialGeometry=await ui.locator('canvas').evaluate(c=>c.markData.map(({id,x,y,rot,fs})=>({id,x,y,rot,fs})));
  if(screenshots){mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,'traces-'+width+'-single.png'),fullPage:true})}
  const compareStart=Date.now();await ui.getByRole('button',{name:'4方式を比較'}).click();await ready();const compare=Date.now()-compareStart;
  assert.deepEqual(await ui.locator('canvas').evaluateAll(xs=>xs.map(c=>c.markData.length)),Array(4).fill(expected));
  assert.equal(new Set(await ui.locator('canvas').evaluateAll(xs=>xs.map(c=>c.toDataURL()))).size,4);
  assert.deepEqual(await ui.locator('canvas').first().evaluate(c=>c.markData.map(({id,x,y,rot,fs})=>({id,x,y,rot,fs}))),initialGeometry);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  if(screenshots)await page.screenshot({path:resolve(screenshots,'traces-'+width+'-compare.png'),fullPage:true});
  await ui.getByRole('button',{name:'記事一覧'}).click();
  await ui.locator('.traces-list button').first().click();assert.match(await ui.locator('.traces-detail a').last().getAttribute('href'),/^https:\/\/scrapbox.io\/vivia\//);
  await ui.locator('[data-time]').evaluate(e=>{e.value=0;e.dispatchEvent(new Event('input'))});await ready();
  const earliest=await ui.locator('canvas').evaluateAll(xs=>xs.map(c=>c.markData.length));assert.equal(new Set(earliest).size,1);assert.ok(earliest[0]<=expected);
  await page.evaluate(()=>location.hash='shidoku');await page.waitForFunction(()=>!document.querySelector('#shidoku').hidden);
  await page.evaluate(()=>location.hash='traces');await ready();assert.equal(await ui.locator('canvas').count(),4);assert.deepEqual(await ui.locator('canvas').evaluateAll(xs=>xs.map(c=>c.markData.length)),earliest);
  await ui.locator('#traces-term').fill('NO_MATCH_7ab92');await ui.getByRole('button',{name:'描く',exact:true}).click();await ready();assert.deepEqual(await ui.locator('canvas').evaluateAll(xs=>xs.map(c=>c.markData.length)),[0,0,0,0]);
  await ui.getByRole('button',{name:'積層',exact:true}).click();await ready();assert.equal(await ui.locator('canvas').count(),1);
  assert.deepEqual(errors,[]);assert.ok(requests.some(u=>u.endsWith('/data/shelf.json')));
  // Conservative regression ceiling: a slow CI runner must still complete. Timings are measured, not 60fps claims.
  assert.ok(initial<30000,'cold draw '+initial+'ms');assert.ok(compare<60000,'comparison '+compare+'ms');
  console.log('TRACES_BROWSER '+JSON.stringify({width,articles:expected,initialMs:initial,compareMs:compare,earliest:earliest[0],overflow:0,errors:0,source:true,resume:true}));
  await page.close();
 }
}finally{await browser?.close();server.close()}
