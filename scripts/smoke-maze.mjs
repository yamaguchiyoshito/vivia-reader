// 歩成 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.MAZE_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#maze'),canvas=ui.locator('.maze-stage canvas'),sum=ui.locator('[data-sum]'),doors=ui.locator('.maze-door'),rooms=ui.locator('.maze-room'),sheet=ui.locator('.maze-sheet');
  const shown=()=>canvas.evaluate(c=>({...c.dataset}));
  const still=n=>page.waitForFunction(n=>{const c=document.querySelector('#maze > div')?.shadowRoot?.querySelector('.maze-stage canvas');return c?.dataset.ready==='true'&&c.dataset.moving==='false'&&(n===undefined||c.dataset.rooms===String(n))},n,{timeout:30000});
  await page.goto(base+'/#maze');await still(1);
  assert.equal(await page.title(),'歩成 | vivia.');
  assert.equal(await page.locator('#pack-visit').isVisible(),true,'a pack that is not added is shown as a visit');
  // Before a step there is one room, and its doors.
  assert.equal(await rooms.count(),1);const first=await doors.count();assert.ok(first>=1&&first<=3,'one to three doors');
  assert.equal(await ui.locator('[data-again]').isDisabled(),true,'nothing to walk again yet');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control: '+await control.getAttribute('aria-label')+' '+box.width+'x'+box.height)}
  // The data it asks for: the two word indexes, the shelf, the record book and the catalogue.
  const asked=requests.filter(p=>p.startsWith('/data/')).sort();assert.deepEqual(asked.filter(p=>!/catalog|record-book|shelf|named-words/.test(p)),[],'no other data');
  // The picture is the mass and one lit room: not one flat colour.
  const inked=await canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lo=255,hi=0;for(let i=0;i<d.length;i+=52){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i])}return hi-lo});
  assert.ok(inked>40,'a lit room in the mass');
  // Taking a door digs one room; the doors not taken stay as words in the wall and cannot be taken.
  const word=await doors.first().textContent();
  await doors.first().click();assert.equal((await shown()).moving,'true','the room is being dug');await still(2);
  assert.equal(await rooms.count(),2);assert.equal(await ui.locator('.maze-scar').count(),first-1);
  assert.match(await ui.locator('.maze-said').textContent(),/^「.+」の部屋。(扉は .+。|扉はありません。ほかの部屋へ戻れます。)$/);
  assert.equal(await rooms.nth(1).getAttribute('aria-current'),'true');
  let n=2;
  while(n<5&&await doors.count()){await doors.last().click();n++;await still(n)}
  if(screenshots){mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,'maze-'+width+'.png'),fullPage:true})}
  // A room names its page, with a way out to it and a way back into the room.
  await rooms.first().click();await sheet.waitFor();
  const href=await sheet.locator('a').getAttribute('href');assert.ok(href.startsWith('#shidoku/')||href.startsWith('https://scrapbox.io/'),'a way out: '+href);
  assert.match(await sheet.textContent(),/はじめの部屋/);
  await sheet.getByRole('button',{name:'この部屋へ戻る'}).click();await still(n);
  assert.equal(await rooms.first().getAttribute('aria-current'),'true');assert.equal(await rooms.count(),n,'going back digs nothing');
  // The walk is kept on this device, and is the same maze after a reload.
  const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:maze-walk')));
  assert.equal(kept.acts.length,n);assert.equal(kept.acts[0],word);assert.equal(kept.acts.at(-1),0);
  const places=()=>rooms.evaluateAll(list=>list.map(b=>b.textContent+'@'+b.style.transform));
  const before=await places();
  await page.reload();await still(n);assert.deepEqual(await places(),before);
  // Escape closes the sheet. With reduced motion a step is taken at once.
  await rooms.nth(1).click();await sheet.waitFor();await page.keyboard.press('Escape');assert.equal(await sheet.isVisible(),false);
  await page.emulateMedia({reducedMotion:'reduce'});
  if(await doors.count()){await doors.first().click();assert.equal((await shown()).moving,'false');n++;await still(n)}
  await page.emulateMedia({reducedMotion:'no-preference'});
  // Full screen and back.
  await ui.getByRole('button',{name:/全画面/}).first().click();await page.waitForTimeout(300);await still(n);
  await page.keyboard.press('Escape');await page.waitForTimeout(300);await still(n);
  // Walking again is asked once, and leaves one room.
  await ui.locator('[data-again]').click();await sheet.waitFor();assert.match(await sheet.textContent(),/この迷宮を閉じますか/);
  await sheet.getByRole('button',{name:'はじめの部屋から歩き直す'}).click();await still(1);
  assert.equal(await rooms.count(),1);assert.equal((await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:maze-walk')))).acts.length,0);
  assert.deepEqual(errors,[],'no errors at '+width);
  console.log('maze',width,'ok',JSON.stringify({rooms:n,firstDoors:first}));
  await page.close();
 }
}finally{await browser?.close();server.close()}
