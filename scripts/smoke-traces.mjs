// 覆字 in a browser, on the same staged public artifact as Pages.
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
const data=JSON.parse(readFileSync(resolve(root,'data/word-writes.json'),'utf8')),shelf=new Set(JSON.parse(readFileSync(resolve(root,'data/shelf.json'),'utf8')).map(b=>b.id));
const expected=data.pages.filter(p=>shelf.has(p[0])).reduce((n,p)=>n+p[1].length,0);
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#traces'),canvas=ui.locator('.traces-stage canvas'),sum=ui.locator('[data-sum]');
  const ready=n=>page.waitForFunction(n=>{const c=document.querySelector('#traces > div')?.shadowRoot?.querySelector('.traces-stage canvas');return c?.dataset.ready==='true'&&(n===undefined||c.dataset.writes===String(n))},n,{timeout:60000});
  const started=Date.now();await page.goto(base+'/#traces');await ready(expected);const initial=Date.now()-started;
  assert.equal(await page.title(),'覆字 | vivia.');
  // A direct link to a pack that is not added shows the screen as a visit.
  assert.equal(await page.locator('#pack-visit').isVisible(),true);
  assert.match(await sum.textContent(),new RegExp('^'+data.words.length+'の言葉を '+expected.toLocaleString('ja-JP')+'回 · 面を \\d+\\.\\d回 覆いました'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  assert.equal(await ui.getByRole('button').count()>=2,true);
  for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control')}
  // The surface is inked: not one flat colour.
  const inked=await canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lo=255,hi=0;for(let i=0;i<d.length;i+=40){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i])}return hi-lo});
  assert.ok(inked>60,'surface has writing');
  if(screenshots){mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,'traces-'+width+'.png'),fullPage:true})}
  // An earlier day writes less and covers the surface fewer times; coming back restores it.
  const time=ui.locator('.traces-band input'),last=Number(await time.getAttribute('max'));assert.ok(last>=1);
  await time.focus();await page.keyboard.press('Home');await page.waitForFunction(n=>document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes!==String(n),expected);
  const early=Number(await canvas.getAttribute('data-writes'));assert.ok(early>0&&early<expected);
  await page.keyboard.press('End');await ready(expected);
  // The colour family is changed by one icon and comes round again; 重ね is where it starts.
  const tone=()=>canvas.getAttribute('data-tone'),toneButton=ui.locator('button[data-tone]');
  assert.equal(await tone(),'layers');
  const seen=[];for(let k=0;k<5;k++){await toneButton.click();await page.waitForFunction(was=>document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.tone!==was,seen.at(-1)??'layers');seen.push(await tone())}
  assert.deepEqual(seen,['green','water','sand','red','layers']);
  assert.match(await toneButton.getAttribute('aria-label'),/^色味: 重ね/);
  // Playing starts again from the first write and can be halted; the band then takes over.
  await ui.getByRole('button',{name:'再生'}).click();
  await page.waitForFunction(n=>{const w=Number(document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes);return w>0&&w<n},expected);
  await ui.getByRole('button',{name:'止める'}).click();
  assert.equal(await ui.locator('[data-play]').getAttribute('aria-pressed'),'false');
  const halted=Number(await canvas.getAttribute('data-writes'));assert.ok(halted>0&&halted<expected);
  await time.focus();await page.keyboard.press('End');await ready(expected);
  // The same content as a list: words, then the pages of a chosen word, each a way out.
  await ui.getByRole('button',{name:'言葉の一覧'}).click();
  const words=ui.locator('.traces-list li button');assert.equal(await words.count(),data.words.length);
  await words.first().click();assert.equal(await words.first().getAttribute('aria-pressed'),'true');
  const links=ui.locator('.traces-pages a');assert.ok(await links.count()>0);
  assert.match(await links.first().getAttribute('href'),/^(#shidoku\/[a-f0-9]{24}|https:\/\/scrapbox\.io\/)/);
  await words.first().click();await ui.getByRole('button',{name:'言葉の一覧'}).click();assert.equal(await ui.locator('.traces-list').isVisible(),false);
  // Choosing a write on the surface names its word and its page.
  const box=await canvas.boundingBox();let chosen=false;
  for(let k=0;k<40&&!chosen;k++){await page.mouse.click(box.x+box.width*(.1+.02*k),box.y+box.height*.04);chosen=await ui.locator('.traces-sheet').isVisible()}
  assert.equal(chosen,true,'a write can be chosen');
  assert.ok(data.words.includes(await ui.locator('.traces-sheet h3').textContent()));
  assert.ok(await ui.locator('.traces-sheet a').count()===1);
  await ui.getByRole('button',{name:'閉じる'}).click();assert.equal(await ui.locator('.traces-sheet').isVisible(),false);
  // Night is the same writing on a dark ground.
  await page.evaluate(()=>{document.documentElement.dataset.appearance='dark'});
  await page.waitForFunction(()=>{const c=document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas'),d=c.getContext('2d').getImageData(2,2,1,1).data;return d[0]<60});
  if(screenshots)await page.screenshot({path:resolve(screenshots,'traces-'+width+'-night.png'),fullPage:true});
  // Leaving and returning keeps the screen.
  await page.goto(base+'/#rain');await page.waitForFunction(()=>!document.querySelector('#rain').hidden);
  await page.goto(base+'/#traces');await ready(expected);
  assert.deepEqual(errors,[]);
  const draw=Number(await canvas.getAttribute('data-draw-ms'));
  console.log('TRACES '+JSON.stringify({width,writes:expected,initialMs:initial,drawMs:draw}));
  assert.ok(initial<30000,'opens within the guard');
  await page.close();
 }
}finally{await browser?.close();server.close()}
