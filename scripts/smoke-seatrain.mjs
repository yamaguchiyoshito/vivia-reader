// 海線 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.SEATRAIN_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  const page=await browser.newPage({viewport:{width,height:900}});
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  const ui=page.locator('#vivia-seatrain'),stage=ui.locator('.sea-stage'),canvas=stage.locator('canvas'),acts=ui.locator('.sea-acts'),train=ui.locator('.sea-train'),sheet=ui.locator('.sea-sheet');
  const shown=()=>stage.evaluate(s=>({...s.dataset}));
  const ready=()=>page.waitForFunction(()=>document.querySelector('#vivia-seatrain')?.shadowRoot?.querySelector('canvas')?.dataset.ready==='true');
  const advance=seconds=>page.evaluate(s=>document.querySelector('#vivia-seatrain').advance(s),seconds);
  const ride=()=>page.evaluate(()=>document.querySelector('#vivia-seatrain').ride());
  const tones=()=>canvas.evaluate(c=>{const g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data,seen=new Set();for(let i=0;i<d.length;i+=4*997)seen.add((d[i]>>3)+','+(d[i+1]>>3)+','+(d[i+2]>>3));return seen.size});
  const shot=async name=>{if(!screenshots)return;mkdirSync(screenshots,{recursive:true});await page.screenshot({path:resolve(screenshots,name+'-'+width+'.png')})};
  // Motion reduced first: nothing runs by itself, and each press puts the train at the next station.
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(base+'/#seatrain');await ready();
  assert.equal(await page.title(),'海線 | vivia.');
  assert.equal(await page.locator('#pack-visit').isVisible(),true,'a pack that is not added is shown as a visit');
  assert.ok(requests.some(p=>p.endsWith('/data/railway.json'))&&requests.some(p=>p.endsWith('/data/shelf.json')),'the links and the shelf are read');
  assert.ok(!requests.some(p=>/record-book|landscape|galaxy/.test(p)),'no other library data is asked for');
  let now=await shown();assert.equal(now.seatrainPhase,'boarding');assert.equal(now.seatrainView,'outside');
  assert.ok(await tones()>12,'the sea is drawn');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'no sideways overflow');
  assert.match(await ui.locator('.sea-head p').textContent(),/戻りの電車はありません/);
  const first=await ride();assert.ok(first.last>=1&&first.last<=6);
  assert.equal(await ui.locator('.sea-card .t').textContent(),first.stations[0]);
  for(const control of await ui.locator('.sea-icon:visible, .sea-acts button, .sea-train').all()){const box=await control.boundingBox();assert.ok(box.width>=43.5&&box.height>=43.5,'a control is 44px: '+JSON.stringify(box))}
  await shot('seatrain-boarding');
  await acts.getByRole('button',{name:'乗る',exact:true}).click();
  now=await shown();assert.equal(now.seatrainAt,'1');assert.equal(now.seatrainPhase,first.last===1?'arrived':'running');
  // Another page to board at, until a ride of two stations or more is found.
  let found=first;
  for(let turn=0;turn<40&&found.last<2;turn++){
   if((await shown()).seatrainPhase==='running')await advance(10000);
   await acts.getByRole('button',{name:'ほかの駅から乗る'}).click();found=await ride();
  }
  assert.ok(found.last>=2,'the library has a ride of two stations or more');
  if((await shown()).seatrainPhase!=='boarding'){await advance(10000);await acts.getByRole('button',{name:'ほかの駅から乗る'}).click();found=await ride();
   for(let turn=0;turn<40&&found.last<2;turn++){await acts.getByRole('button',{name:'ほかの駅から乗る'}).click();found=await ride()}}
  // With motion: the train runs when one boards, and the hand on the clock takes it along.
  await page.emulateMedia({reducedMotion:'no-preference'});
  // Before boarding the train itself is a way in: a press on it sets off, and does not change the view.
  assert.equal(await train.getAttribute('aria-label'),'乗る');await train.click();
  now=await shown();assert.equal(now.seatrainPhase,'running');assert.equal(now.seatrainAt,'0');assert.equal(now.seatrainView,'outside');assert.equal(await train.getAttribute('aria-label'),'車内からの眺めに替える');
  await advance(12);assert.equal((await shown()).seatrainAt,'0');
  assert.equal(await ui.locator('.sea-card .t').textContent(),found.stations[0],'the station ahead is not named before it is reached');
  // Stopping is the reader's.
  const play=ui.locator('.sea-play');await play.click();assert.equal((await shown()).seatrainPaused,'true');assert.equal(await play.getAttribute('aria-pressed'),'false');
  await page.waitForTimeout(400);const held=await canvas.evaluate(c=>c.toDataURL().length);await page.waitForTimeout(400);
  assert.equal(await canvas.evaluate(c=>c.toDataURL().length),held,'a stopped picture does not move');
  // The train is the way into the car; Escape and the icon are the ways out.
  await train.click();await page.waitForFunction(()=>document.querySelector('#vivia-seatrain').shadowRoot.querySelector('.sea-stage').dataset.seatrainView==='window');
  await advance(3);assert.ok(await tones()>12,'the window is drawn');
  now=await shown();assert.ok(Number(now.seatrainRiders)<=3,'few riders');
  assert.equal(await train.isVisible(),false);await shot('seatrain-window');
  const houses=await page.evaluate(()=>document.querySelector('#vivia-seatrain').houses());
  if(houses.length){
   const box=await canvas.boundingBox(),h=houses.find(h=>(h.x+h.width/2)*h.scale>20&&(h.x+h.width/2)*h.scale<box.width-20);
   if(h){await canvas.click({position:{x:(h.x+h.width/2)*h.scale,y:(h.y+h.height*.4)*h.scale}});
    if(await ui.locator('.sea-tag').isVisible())assert.match(await ui.locator('.sea-tag a').getAttribute('href'),/^(#shidoku\/|https:\/\/scrapbox\.io\/vivia\/)/)}
  }
  await page.keyboard.press('Escape');if((await shown()).seatrainView==='window')await page.keyboard.press('Escape');
  assert.equal((await shown()).seatrainView,'outside');
  await train.click();await ui.locator('.sea-view').click();assert.equal((await shown()).seatrainView,'outside');
  // The copy icon sits in the head beside the legend's. Before the last station it copies nothing and says when it will.
  const copy=ui.locator('.sea-copy'),prompt=()=>page.evaluate(()=>document.querySelector('#vivia-seatrain').prompt());
  assert.equal(await copy.getAttribute('aria-disabled'),'true');assert.equal(await prompt(),'');
  {const a=await copy.boundingBox(),b=await ui.locator('.sea-info').boundingBox();assert.ok(a.width>=43.5&&a.height>=43.5&&a.x+a.width<=b.x+12&&Math.abs(a.y-b.y)<1,'the copy icon is left of the legend icon: '+JSON.stringify([a,b]))}
  await copy.click({force:true});assert.match(await ui.locator('.sea-head p').textContent(),/六つ目の駅に着くと/);
  // 次の駅へ, then the end of the ride.
  await ui.locator('.sea-next').click();assert.equal((await shown()).seatrainAt,'1');
  await advance(10000);now=await shown();assert.equal(now.seatrainPhase,'arrived');assert.equal(now.seatrainAt,String(found.last));
  assert.match(await ui.locator('.sea-head p').textContent(),found.last<6?/線路はここまでです/:/この先へ行く電車だけがあります/);
  assert.equal(await ui.locator('.sea-card .t').textContent(),found.stations[found.last]);
  assert.match(await acts.getByRole('link',{name:'原文を読む'}).getAttribute('href'),/^(#shidoku\/|https:\/\/scrapbox\.io\/vivia\/)/);
  assert.equal(await train.isVisible(),false,'there is no car to go into at the last station');
  await acts.getByRole('button',{name:'通ってきた駅'}).click();await sheet.waitFor();
  assert.equal(await sheet.locator('ol li').count(),found.last+1);
  await page.keyboard.press('Escape');assert.equal(await sheet.isVisible(),false);
  // At the last station the stations taken are one text for ChatGPT, in the order taken. Refused by the clipboard, it is shown to be copied by hand.
  assert.equal(await copy.getAttribute('aria-disabled'),'false');
  const text=await prompt();let from=-1;
  for(const title of found.stations){const at=text.indexOf('「'+title+'」',from+1);assert.ok(at>from,'the prompt names '+title+' in order');from=at}
  assert.match(text,/意味のある一つの流れとして読んでください/);assert.match(text,/https:\/\/scrapbox\.io\/vivia\//);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('refused'))}})});
  await copy.click();await sheet.locator('textarea').waitFor();assert.equal(await sheet.locator('textarea').inputValue(),text);
  assert.match(await ui.locator('.sea-head p').textContent(),/自動でコピーできませんでした/);
  await page.keyboard.press('Escape');assert.equal(await sheet.isVisible(),false);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:value=>{window.__copied=value;return Promise.resolve()}}})});
  await copy.click();await page.waitForFunction(()=>window.__copied);assert.equal(await page.evaluate(()=>window.__copied),text);
  assert.match(await ui.locator('.sea-head p').textContent(),/コピーしました/);assert.equal(await sheet.isVisible(),false);
  await shot('seatrain-arrived');
  // Full screen and back.
  await ui.getByRole('button',{name:/全画面/}).first().click();await page.waitForTimeout(300);await ready();
  await page.keyboard.press('Escape');await page.waitForTimeout(300);await ready();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('smoke-seatrain: ok');
}finally{await browser?.close();server.close()}
