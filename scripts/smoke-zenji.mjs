// 全字 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.ZENJI_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
// 全字 reads the record book alone: the count is the book's own.
const data=JSON.parse(readFileSync(resolve(root,'data/record-book.json'),'utf8'));
const expected=data.pages.reduce((n,p)=>n+p.chars,0),pages=data.pages.filter(p=>p.chars>0).length;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#zenji'),canvas=ui.locator('.zenji-stage canvas'),sum=ui.locator('[data-sum]'),time=ui.locator('.zenji-band input');
  const shown=()=>canvas.evaluate(c=>({...c.dataset}));
  const written=n=>page.waitForFunction(n=>{const c=document.querySelector('#zenji > div')?.shadowRoot?.querySelector('.zenji-stage canvas');return c?.dataset.ready==='true'&&c.dataset.playing==='false'&&(n===undefined||c.dataset.written===String(n))},n,{timeout:60000});
  await page.goto(base+'/#zenji');await written(expected);
  assert.equal(await page.title(),'全字 | vivia.');
  assert.equal(await page.locator('#pack-visit').isVisible(),true,'a pack that is not added is shown as a visit');
  assert.ok((await sum.textContent()).startsWith(expected.toLocaleString('ja-JP')+'字 · '+pages.toLocaleString('ja-JP')+'ページ · '));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control')}
  // The data it asks for: the record book and the catalogue, nothing else of the writing.
  const asked=requests.filter(p=>p.startsWith('/data/')).sort();assert.deepEqual(asked.filter(p=>!/catalog|record-book/.test(p)),[],'only the record book and the catalogue');
  // The surface is laid whole and at rest: written, not one flat colour, and nothing sounds yet.
  const inked=await canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lo=255,hi=0;for(let i=2;i<d.length;i+=40){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i])}return hi-lo});
  assert.ok(inked>60,'surface has writing');
  assert.equal((await shown()).audio,undefined,'no sound before a press');
  if(screenshots){mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,'zenji-'+width+'.png'),fullPage:true})}
  // The plate under the work: its name, its rule, the day and the scale.
  assert.match(await ui.locator('.zenji-plate').textContent(),/^全字一字が一画素、一ページが一打。\d{4}-\d\d-\d\d · 一字 \d+\.\d\d 画素$/);
  // An earlier day holds less; the last day holds all of it.
  const last=Number(await time.getAttribute('max'));assert.ok(last>=48);
  await time.focus();await page.keyboard.press('Home');await page.waitForFunction(n=>document.querySelector('#zenji > div').shadowRoot.querySelector('.zenji-stage canvas').dataset.written!==String(n),expected);
  const early=Number((await shown()).written);assert.ok(early>0&&early<expected);
  await page.keyboard.press('End');await written(expected);
  // Pressing the surface names the page that wrote there, with a way out to it.
  const box=await canvas.boundingBox();await page.mouse.click(box.x+box.width*.4,box.y+box.height*.3);
  const sheet=ui.locator('.zenji-sheet');await sheet.waitFor();
  assert.match(await sheet.textContent(),/\d\d\/\d\d \d\d:\d\d に作成 · [\d,]+字/);
  const href=await sheet.locator('a').getAttribute('href');assert.ok(href.startsWith('#shidoku/')||href.startsWith('https://scrapbox.io/'),'a way out: '+href);
  await sheet.getByRole('button',{name:'閉じる'}).click();assert.equal(await sheet.isVisible(),false);
  // Playing starts before the first page, moves, sounds only after the press, and can be halted.
  await ui.getByRole('button',{name:'再生'}).click();
  await page.waitForFunction(n=>{const c=document.querySelector('#zenji > div').shadowRoot.querySelector('.zenji-stage canvas'),w=Number(c.dataset.written);return c.dataset.playing==='true'&&w>0&&w<n&&c.dataset.fps},expected,{timeout:30000});
  const moving=await shown();assert.ok(['running','suspended'].includes(moving.audio),'sound woke with the press: '+moving.audio);
  await ui.getByRole('button',{name:'止める'}).click();
  assert.equal(await ui.locator('[data-play]').getAttribute('aria-pressed'),'false');
  const halted=Number((await shown()).written);assert.ok(halted>0&&halted<expected);
  // The sound and the pace are each one icon that says what it is.
  const sound=ui.locator('[data-sound]');assert.match(await sound.getAttribute('aria-label'),/^音: 入/);await sound.click();assert.match(await sound.getAttribute('aria-label'),/^音: 切/);await sound.click();
  const pace=ui.locator('[data-pace]');assert.match(await pace.getAttribute('aria-label'),/^速さ: 全体を一分で/);await pace.click();assert.match(await pace.getAttribute('aria-label'),/^速さ: 一日を一分で/);await pace.click();
  // With reduced motion it goes a day at a time, at rest.
  await page.emulateMedia({reducedMotion:'reduce'});
  await time.focus();await page.keyboard.press('Home');await page.waitForFunction(n=>Number(document.querySelector('#zenji > div').shadowRoot.querySelector('.zenji-stage canvas').dataset.written)<n,halted===early?expected:expected);
  const before=Number((await shown()).written);
  await ui.getByRole('button',{name:'再生'}).click();
  await page.waitForFunction(n=>Number(document.querySelector('#zenji > div').shadowRoot.querySelector('.zenji-stage canvas').dataset.written)>n,before,{timeout:10000});
  await ui.getByRole('button',{name:'止める'}).click();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await time.focus();await page.keyboard.press('End');await written(expected);
  // Full screen and back.
  await ui.getByRole('button',{name:/全画面/}).first().click();await page.waitForTimeout(300);await written(expected);
  await page.keyboard.press('Escape');await page.waitForTimeout(300);await written(expected);
  assert.deepEqual(errors,[],'no errors at '+width);
  console.log('zenji',width,'ok',JSON.stringify({written:expected,early,fps:moving.fps,frameMs:moving.frameMs}));
  await page.close();
 }
}finally{await browser?.close();server.close()}
