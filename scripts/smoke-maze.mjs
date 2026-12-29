// 歩成 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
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
 for(const width of widths([390,768,1440])){
  const page=await browser.newPage({viewport:{width,height:900},permissions:['clipboard-read','clipboard-write']});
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
  assert.equal(await ui.locator('[data-carry]').isDisabled(),true,'one room is not yet a way to carry out');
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
  // A long walk does not fit the view; a room reached by the keyboard is brought into it.
  await rooms.first().focus();
  await page.waitForFunction(()=>{const root=document.querySelector('#maze > div').shadowRoot,s=root.querySelector('.maze-stage').getBoundingClientRect(),r=root.querySelector('.maze-room').getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return x>s.left&&x<s.right&&y>s.top&&y<s.bottom},null,{timeout:10000});
  await page.keyboard.press('Enter');await sheet.waitFor();
  const href=await sheet.locator('a').getAttribute('href');assert.ok(href.startsWith('#shidoku/')||href.startsWith('https://scrapbox.io/'),'a way out: '+href);
  assert.match(await sheet.textContent(),/はじめの部屋/);
  await sheet.getByRole('button',{name:'この部屋へ戻る'}).click();await still(n);
  assert.equal(await rooms.first().getAttribute('aria-current'),'true');assert.equal(await rooms.count(),n,'going back digs nothing');
  // The walk is kept on this device, and is the same maze after a reload.
  const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:maze-walk')).walks[0]);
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
  // The way walked is copied by the reader's own press, and nothing is sent.
  await ui.locator('[data-carry]').click();await sheet.waitFor();assert.match(await sheet.textContent(),/道すじを写しました/);
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.match(copied,/はじめの部屋/);assert.match(copied,/統合してください/);assert.equal((copied.match(/^\d+\. 「/gm)??[]).length,n);
  await page.keyboard.press('Escape');
  // Walking again from the same room leaves one room, and keeps the maze walked until now.
  const begun=await rooms.first().textContent();
  await ui.locator('[data-again]').click();await sheet.waitFor();assert.match(await sheet.textContent(),/はじめの部屋/);
  for(const control of await sheet.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.height>=44,'44px choice')}
  await sheet.getByRole('button',{name:'同じ部屋から歩き直す'}).click();await still(1);await sheet.waitFor({state:'hidden'});
  assert.equal(await rooms.count(),1);assert.equal(await rooms.first().textContent(),begun);
  let held=await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:maze-walk')));
  assert.equal(held.walks[0].acts.length,0);assert.equal(held.walks.length,2);assert.ok(held.walks[1].acts.length>0);
  // Another first room, as often as wanted.
  for(let i=0;i<2;i++){
   const before=await rooms.first().textContent();
   await ui.locator('[data-again]').click();await sheet.getByRole('button',{name:'別の部屋から'}).click();
   await page.waitForFunction(before=>{const r=document.querySelector('#maze > div').shadowRoot.querySelectorAll('.maze-room');return r.length===1&&r[0].textContent!==before},before,{timeout:10000});await still(1);
  }
  // A walked room can become the first room, and the maze left can be gone back to.
  await doors.first().click();await still(2);
  const second=await rooms.nth(1).textContent();
  await rooms.nth(1).click();await sheet.getByRole('button',{name:'この部屋からはじめる'}).click();
  await page.waitForFunction(second=>{const r=document.querySelector('#maze > div').shadowRoot.querySelectorAll('.maze-room');return r.length===1&&r[0].textContent===second},second,{timeout:10000});await still(1);
  await ui.locator('[data-again]').click();await sheet.getByRole('button',{name:new RegExp('から '+n+' 部屋$')}).first().click();await still(n);
  held=await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:maze-walk')));
  assert.ok(held.walks.length<=6&&held.walks.length>=2);
  // With no walk kept, the first room is the page last opened in 試読 in this tab.
  const read=held.walks.at(-1).start;
  await page.evaluate(id=>{localStorage.removeItem('vivia-reader:maze-walk');sessionStorage.setItem('vivia-reader:last-article',JSON.stringify({id}))},read);
  await page.reload();await still(1);
  await ui.locator('[data-again]').click();await sheet.getByRole('button',{name:'別の部屋から'}).waitFor();await page.keyboard.press('Escape');
  await doors.first().click();await still(2);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:maze-walk')).walks[0].start),read);
  assert.deepEqual(errors,[],'no errors at '+width);
  console.log('maze',width,'ok',JSON.stringify({rooms:n,firstDoors:first}));
  await page.close();
 }
}finally{await browser?.close();server.close()}
