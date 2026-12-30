// The front page (the address with no #) in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.FRONT_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const catalog=JSON.parse(readFileSync(resolve(root,'data/catalog.json'),'utf8'));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  for(const reducedMotion of ['no-preference','reduce']){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   const front=page.locator('#front'),first=front.locator('.front-passage.front-day'),second=front.locator('.front-passage.front-night');
   const still=reducedMotion==='reduce';
   const to=part=>page.evaluate(p=>{scrollTo(0,p*(document.documentElement.scrollHeight-innerHeight))},part);
   const at=async name=>{await page.waitForFunction(n=>document.querySelector('#front').dataset.frontAt===n,name,{timeout:5000})};
   await page.goto(base+'/');
   await page.waitForFunction(()=>document.querySelectorAll('#front .front-passage').length===2,null,{timeout:30000});
   // In place of the header and every screen; no tab, no pack, no list of screens, no explanation.
   assert.equal(await page.title(),'vivia.');
   assert.equal(await page.locator('.masthead').isVisible(),false);assert.equal(await page.locator('main').isVisible(),false);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.equal(await front.locator('a').count(),2);assert.equal(await front.locator('button,nav,input').count(),0);
   const said=await front.evaluate(el=>el.innerText.replace(/\s+/g,' ').trim());
   const texts=[await first.locator('.front-words').innerText(),await second.locator('.front-words').innerText()].map(t=>t.replace(/\s+/g,''));
   const titles=[await first.locator('cite').innerText(),await second.locator('cite').innerText()];
   assert.notEqual(texts[0],texts[1]);
   for(const text of texts)assert.ok([...text].length>=12&&[...text].length<=64,text);
   // Nothing is written there but the name, two passages and the titles of their pages.
   let rest=said.replace(/\s+/g,'');for(const part of [...texts,...titles,'vivia.','vivia.','vivia.'])rest=rest.replace(part.replace(/\s+/g,''),'');
   assert.equal(rest,'','only the passages, their titles and the name: '+said);
   const ids=[await first.getAttribute('href'),await second.getAttribute('href')].map(href=>/^#shidoku\/([a-f0-9]{24})$/.exec(href)?.[1]);
   for(const id of ids)assert.ok(catalog.some(entry=>entry.id===id),'a page that opens in 試読');
   if(still){
    assert.equal(await front.locator('canvas').count(),0);
    assert.equal(await first.isVisible(),true);assert.equal(await second.isVisible(),true);
   }else{
    await page.waitForSelector('#front[data-front-ready]');
    // The scroll alone moves it: paper and letters, then lights in the night, then letters again.
    const paper=()=>page.evaluate(()=>getComputedStyle(document.body).backgroundColor);
    await at('first');assert.equal(await paper(),'rgb(233, 238, 227)');
    assert.equal(await first.evaluate(el=>getComputedStyle(el).opacity),'1');assert.equal(await second.evaluate(el=>getComputedStyle(el).opacity),'0');
    const lit=()=>front.locator('canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>120)n++;return n});
    await to(.5);await at('lights');assert.equal(await paper(),'rgb(16, 28, 22)');
    const lights=await lit();assert.ok(lights>200,'lights are drawn in the night: '+lights);
    await page.waitForTimeout(400);assert.equal(await lit(),lights,'nothing moves while the reader does not scroll');
    if(screenshots)await page.screenshot({path:screenshots+'/front-lights-'+width+'.png'});
    await to(1);await at('second');
    assert.equal(await second.evaluate(el=>getComputedStyle(el).opacity),'1');assert.equal(await first.evaluate(el=>getComputedStyle(el).opacity),'0');
    const box=await second.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width&&box.height>=44,'the passage is on the screen and large enough to press');
    await to(0);await at('first');
    // By the keyboard: the passage that takes focus is brought into view.
    await second.focus();await at('second');
   }
   if(screenshots)await page.screenshot({path:screenshots+'/front-'+width+(still?'-still':'')+'.png',fullPage:still});
   // Pressing the second passage opens that sentence in 試読, by night.
   await second.click();
   await page.waitForFunction(()=>!('front' in document.documentElement.dataset));
   await page.locator('#shidoku .sheet:not([inert]) .quote').waitFor({timeout:30000});
   assert.equal(await page.evaluate(()=>location.hash),'#shidoku/'+ids[1]);
   assert.equal(await page.title(),'試読 | vivia.');
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.environment),'night');
   assert.equal(await front.isVisible(),false);assert.equal(await page.locator('.masthead').isVisible(),true);
   assert.equal((await page.locator('#shidoku .sheet:not([inert]) .quote').innerText()).replace(/\s+/g,''),texts[1],'試読 opens on the sentence that was pressed');
   assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(16, 28, 22)');
   // The mark in the header leads back; the same two passages are there.
   await page.locator('.masthead .wordmark').click();
   await page.waitForFunction(()=>'front' in document.documentElement.dataset&&!document.querySelector('#front').hidden);
   assert.equal(await page.title(),'vivia.');
   assert.equal((await first.locator('.front-words').innerText()).replace(/\s+/g,''),texts[0]);
   // A tab address still opens its screen directly, and back from it returns here.
   await page.goto(base+'/#shidoku');
   await page.locator('#shidoku .sheet:not([inert]) .quote').waitFor({timeout:30000});
   assert.equal(await front.isVisible(),false);
   assert.deepEqual(errors,[],'front '+width+' '+reducedMotion);
   await page.close();
  }
 }
 console.log('front page smoke passed');
}finally{await browser?.close();server.close()}
