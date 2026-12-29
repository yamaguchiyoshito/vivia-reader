// 覆字 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.TRACES_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
// 覆字 reads the record book alone: the count is the book's own.
const data=JSON.parse(readFileSync(resolve(root,'data/record-book.json'),'utf8'));
const expected=data.pages.reduce((n,p)=>n+p.words.length,0);
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#traces'),canvas=ui.locator('.traces-stage canvas'),sum=ui.locator('[data-sum]');
  const ready=n=>page.waitForFunction(n=>{const c=document.querySelector('#traces > div')?.shadowRoot?.querySelector('.traces-stage canvas');return c?.dataset.ready==='true'&&(n===undefined||c.dataset.writes===String(n))},n,{timeout:60000});
  const started=Date.now();await page.goto(base+'/#traces');await ready(expected);const initial=Date.now()-started;
  assert.equal(await page.title(),'覆字 | vivia.');
  // A direct link to a pack that is not added shows the screen as a visit.
  assert.equal(await page.locator('#pack-visit').isVisible(),true);
  assert.match(await sum.textContent(),new RegExp('^'+(width<560?'':data.words.length+'の言葉を ')+expected.toLocaleString('ja-JP')+'回 · 面を \\d+\\.\\d回'+(width<560?' · ':' 覆いました')));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  assert.equal(await ui.getByRole('button').count()>=2,true);
  for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control')}
  // The surface is inked: not one flat colour.
  const inked=await canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lo=255,hi=0;for(let i=0;i<d.length;i+=40){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i])}return hi-lo});
  assert.ok(inked>60,'surface has writing');
  if(screenshots){mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,'traces-'+width+'.png'),fullPage:true})}
  // An earlier day writes less and covers the surface fewer times; coming back restores it.
  const time=ui.locator('.traces-band input'),last=Number(await time.getAttribute('max')),sub=last/Number(await time.getAttribute('data-days'));assert.ok(last>=1);assert.equal(sub,200);assert.equal(Number(await time.inputValue()),last);
  await time.focus();await page.keyboard.press('Home');await page.waitForFunction(n=>document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes!==String(n),expected);
  const early=Number(await canvas.getAttribute('data-writes'));assert.ok(early>0&&early<expected);
  assert.equal(Number(await time.inputValue()),sub,'Home is the end of the first day');
  await page.keyboard.press('ArrowRight');await page.waitForFunction(n=>Number(document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes)>n,early);
  assert.equal(Number(await time.inputValue()),sub*2,'a key goes by a whole day');
  // Between two days the writing stands part of the way through the later one: laid while it moves, drawn sharp at rest.
  // With reduced motion a drag goes by whole days.
  await page.evaluate(sub=>{const t=document.querySelector('#traces > div').shadowRoot.querySelector('.traces-band input');t.value=String(Math.round(sub*2.3));t.dispatchEvent(new Event('input',{bubbles:true}))},sub);
  assert.equal(Number(await time.inputValue()),sub*2);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const between=await page.evaluate(async sub=>{
    const root=document.querySelector('#traces > div').shadowRoot,c=root.querySelector('.traces-stage canvas'),t=root.querySelector('.traces-band input');
    const whole=Number(c.dataset.writes);t.value=String(Math.round(sub*2.5));t.dispatchEvent(new Event('input',{bubbles:true}));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const moving={writes:Number(c.dataset.writes),laid:c.dataset.laid};
    t.value=String(sub*3);t.dispatchEvent(new Event('input',{bubbles:true}));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    return {whole,moving,next:Number(c.dataset.writes)};
  },sub);
  assert.ok(between.moving.writes>between.whole&&between.moving.writes<between.next,'half a day is between the two days: '+JSON.stringify(between));
  assert.equal(between.moving.laid,'true');
  await page.waitForFunction(()=>document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.laid==='false');
  await page.emulateMedia({reducedMotion:'reduce'});
  await time.focus();await page.keyboard.press('End');await ready(expected);
  // The colour family is changed by one icon and comes round again; 重ね is where it starts.
  const tone=()=>canvas.getAttribute('data-tone'),toneButton=ui.locator('button[data-tone]');
  assert.equal(await tone(),'layers');
  const seen=[];for(let k=0;k<5;k++){await toneButton.click();await page.waitForFunction(was=>document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.tone!==was,seen.at(-1)??'layers');seen.push(await tone())}
  assert.deepEqual(seen,['green','water','teal','mono','layers']);
  assert.match(await toneButton.getAttribute('aria-label'),/^色味: 重ね/);
  // Playing starts again from the first write and can be halted; the band then takes over.
  await ui.getByRole('button',{name:'再生',exact:true}).click();
  await page.waitForFunction(n=>{const w=Number(document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes);return w>0&&w<n},expected);
  await ui.getByRole('button',{name:'止める'}).click();
  assert.equal(await ui.locator('[data-play]').getAttribute('aria-pressed'),'false');
  const halted=Number(await canvas.getAttribute('data-writes'));assert.ok(halted>0&&halted<expected);
  await time.focus();await page.keyboard.press('End');await ready(expected);
  // Repeat: an icon beside playing; on, the writing starts again from the first write after the end.
  const repeat=ui.getByRole('button',{name:'くり返し再生'});assert.equal(await repeat.getAttribute('aria-pressed'),'false');
  {const box=await repeat.boundingBox();assert.ok(box.width>=44&&box.height>=44)}
  await repeat.click();assert.equal(await repeat.getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>localStorage.getItem('vivia-reader:traces-repeat')),'1');
  assert.equal(await ui.locator('[data-play]').getAttribute('aria-pressed'),'false','repeat does not start playing');
  await page.evaluate(()=>{const t=document.querySelector('#traces > div').shadowRoot.querySelector('.traces-band input');t.value=String(Number(t.max)-200);t.dispatchEvent(new Event('input',{bubbles:true}))});
  await ui.getByRole('button',{name:'再生',exact:true}).click();
  await page.waitForFunction(n=>Number(document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes)===n,expected,{timeout:20000});
  await page.waitForFunction(n=>{const w=Number(document.querySelector('#traces > div').shadowRoot.querySelector('.traces-stage canvas').dataset.writes);return w<n},expected,{timeout:20000});
  assert.equal(await ui.locator('[data-play]').getAttribute('aria-pressed'),'true','it goes round');
  await ui.getByRole('button',{name:'止める'}).click();await repeat.click();assert.equal(await repeat.getAttribute('aria-pressed'),'false');
  await time.focus();await page.keyboard.press('End');await ready(expected);
  // Settings, as in 雨景: the size of the writing and the speed of playing, each one of three.
  const gear=ui.getByRole('button',{name:'覆字の設定'});await gear.click();
  const sizes=ui.locator('.traces-picker[aria-label="文字"] button'),speeds=ui.locator('.traces-picker[aria-label="速さ"] button');
  assert.equal(await sizes.count(),3);assert.equal(await speeds.count(),3);
  assert.equal(await sizes.nth(1).getAttribute('aria-pressed'),'true');
  for(const b of [...await sizes.all(),...await speeds.all()]){const box=await b.boundingBox();assert.ok(box.height>=44,'setting is 44px high')}
  const passes=async()=>Number((await ui.locator('[data-sum]').textContent()).match(/面を ([\d.]+)回/)[1]);
  const normal=await passes();
  await sizes.nth(2).click();await page.waitForFunction(was=>{const m=document.querySelector('#traces > div').shadowRoot.querySelector('[data-sum]').textContent.match(/面を ([\d.]+)回/);return m&&Number(m[1])>was},normal);
  assert.equal(await ui.locator('.traces-picker[aria-label="文字"] button').nth(2).getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>localStorage.getItem('vivia-reader:traces-size')),'2');
  await ui.locator('.traces-picker[aria-label="文字"] button').nth(0).click();await page.waitForFunction(was=>{const m=document.querySelector('#traces > div').shadowRoot.querySelector('[data-sum]').textContent.match(/面を ([\d.]+)回/);return m&&Number(m[1])<was},normal);
  await ui.locator('.traces-picker[aria-label="文字"] button').nth(1).click();await page.waitForFunction(was=>{const m=document.querySelector('#traces > div').shadowRoot.querySelector('[data-sum]').textContent.match(/面を ([\d.]+)回/);return m&&Number(m[1])===was},normal);
  await ui.locator('.traces-picker[aria-label="速さ"] button').nth(2).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('vivia-reader:traces-speed')),'2');
  await ui.locator('.traces-picker[aria-label="速さ"] button').nth(1).click();
  await page.keyboard.press('Escape');assert.equal(await gear.getAttribute('aria-expanded'),'false');assert.ok(await ui.locator('.traces-settings').isHidden());
  await ready(expected);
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
