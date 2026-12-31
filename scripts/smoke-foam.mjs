// 泡沫 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.FOAM_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
// The count is the record book's own: every page made is one bubble.
const pages=JSON.parse(readFileSync(resolve(root,'data/record-book.json'),'utf8')).pages.length;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#foam'),stage=ui.locator('.foam-stage'),canvas=ui.locator('.foam-stage canvas'),says=ui.locator('.foam-head p'),time=ui.locator('.foam-band input'),sheet=ui.locator('.foam-card');
  const shown=()=>canvas.evaluate(c=>({...c.dataset}));
  const settled=n=>page.waitForFunction(n=>{const c=document.querySelector('#vivia-foam')?.shadowRoot?.querySelector('.foam-stage canvas');return c?.dataset.ready==='true'&&c.dataset.playing==='false'&&c.dataset.moving==='false'&&(n===undefined||c.dataset.bubbles===String(n))},n,{timeout:60000});
  const chosen=n=>page.waitForFunction(n=>document.querySelector('#vivia-foam').shadowRoot.querySelector('.foam-stage canvas').dataset.chosen===String(n),n);
  await page.goto(base+'/#foam');await settled(pages);
  assert.equal(await page.title(),'泡沫 | vivia.');
  assert.equal(await page.locator('#pack-visit').isVisible(),true,'a pack that is not added is shown as a visit');
  assert.match(await says.textContent(),new RegExp('^'+pages.toLocaleString('ja-JP')+'ページ · 膜を分けあう [\\d,]+ · 膜 [\\d,]+$'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control')}
  // The data it asks for: the links, the record book and the catalogue.
  const asked=requests.filter(p=>p.startsWith('/data/')).sort();assert.deepEqual(asked.filter(p=>!/catalog|record-book|railway/.test(p)),[],'only the railway, the record book and the catalogue: '+asked);
  // The foam stands whole and at rest: drawn, with films, and nothing plays by itself.
  const first=await shown();assert.ok(Number(first.films)>0,'films are drawn');assert.ok(['webgl2','webgl2-direct','2d'].includes(first.painter));
  const lit=await page.evaluate(async()=>{const c=document.querySelector('#vivia-foam').shadowRoot.querySelector('.foam-stage canvas'),copy=document.createElement('canvas');copy.width=200;copy.height=120;
   await new Promise(r=>requestAnimationFrame(r));const g=copy.getContext('2d');g.drawImage(c,0,0,200,120);const d=g.getImageData(0,0,200,120).data;let lo=255,hi=0;for(let i=1;i<d.length;i+=4){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i])}return hi-lo});
  if(first.painter==='2d')assert.ok(lit>40,'the foam is lit: '+lit);
  if(screenshots){mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,'foam-'+width+'.png'),fullPage:true})}
  // An earlier day holds fewer bubbles; the last day holds all of them.
  await time.focus();await page.keyboard.press('Home');await settled(0);
  await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>Number(document.querySelector('#vivia-foam').shadowRoot.querySelector('.foam-stage canvas').dataset.bubbles)>0);
  const early=Number((await shown()).bubbles);assert.ok(early>0&&early<pages);assert.match(await says.textContent(),/ · \d\d\/\d\d まで$/);
  await page.keyboard.press('End');await settled(pages);
  // Keys choose a page: its name, when it was made, how long it is, and a way out to it.
  await stage.focus();await page.keyboard.press('Enter');await sheet.waitFor();
  assert.match(await sheet.textContent(),/\d\d\/\d\d \d\d:\d\d に作成 · [\d,]+字 · 膜/);
  const href=await sheet.locator('a').getAttribute('href');assert.ok(href.startsWith('#shidoku/')||href.startsWith('https://scrapbox.io/'),'a way out: '+href);
  await chosen(pages-1);
  await page.keyboard.press('ArrowUp');await chosen(pages-2);
  await page.keyboard.press('Escape');await sheet.waitFor({state:'detached'});
  // Pressing the foam chooses the bubble there; the pages it shares films with are a way on.
  await settled(pages);const box=await stage.boundingBox();await page.mouse.click(box.x+box.width*.5,box.y+box.height*.45);await sheet.waitFor();
  const link=sheet.locator('ul button').first();
  if(await link.count()){const to=await link.getAttribute('data-link');await link.click();await chosen(to)}
  await sheet.getByRole('button',{name:'閉じる'}).click();await sheet.waitFor({state:'detached'});
  // The legend says what is data and what is scenery.
  const info=ui.getByRole('button',{name:'この画面の読み方'});await info.click();assert.match(await ui.locator('.foam-legend').textContent(),/ページ一枚が泡一つ.*データではありません/s);await info.click();
  // Playing starts before the first page, moves, and can be halted.
  await ui.getByRole('button',{name:'再生'}).click();
  await page.waitForFunction(n=>{const c=document.querySelector('#vivia-foam').shadowRoot.querySelector('.foam-stage canvas'),b=Number(c.dataset.bubbles);return c.dataset.playing==='true'&&b>0&&b<n&&c.dataset.fps},pages,{timeout:30000});
  const moving=await shown();
  await ui.getByRole('button',{name:'止める'}).click();
  assert.equal(await ui.locator('[data-play]').getAttribute('aria-pressed'),'false');
  const pace=ui.locator('[data-pace]');assert.match(await pace.getAttribute('aria-label'),/^速さ: 全体を一分半で/);await pace.click();assert.match(await pace.getAttribute('aria-label'),/^速さ: 一枚ずつゆっくり/);await pace.click();
  // With reduced motion it goes a day at a time, at rest.
  await page.emulateMedia({reducedMotion:'reduce'});
  await time.focus();await page.keyboard.press('Home');await settled(0);
  await ui.getByRole('button',{name:'再生'}).click();
  await page.waitForFunction(()=>Number(document.querySelector('#vivia-foam').shadowRoot.querySelector('.foam-stage canvas').dataset.bubbles)>0,null,{timeout:10000});
  await ui.getByRole('button',{name:'止める'}).click();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await time.focus();await page.keyboard.press('End');await settled(pages);
  // Full screen and back.
  await ui.getByRole('button',{name:/全画面/}).first().click();await page.waitForTimeout(300);await settled(pages);
  await page.keyboard.press('Escape');await page.waitForTimeout(300);await settled(pages);
  assert.deepEqual(errors,[],'no errors at '+width);
  console.log('foam',width,'ok',JSON.stringify({bubbles:pages,films:first.films,painter:first.painter,early,fps:moving.fps,frameMs:moving.frameMs}));
  await page.close();
 }
}finally{await browser?.close();server.close()}
