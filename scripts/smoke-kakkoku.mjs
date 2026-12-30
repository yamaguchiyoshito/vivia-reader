// 各刻 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {kakkokuModel,headline,sheetLine} from '../apps/reader/src/experiences/kakkoku/model.js';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.KAKKOKU_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
// What the record says, worked out here from the same data the page reads.
const json=path=>JSON.parse(readFileSync(resolve(root,path),'utf8'));
const model=kakkokuModel({book:json('data/record-book.json'),railway:json('data/railway.json'),history:json('analytics/history.json')});
assert.ok(model.lit.length>0&&model.lit.length<model.pages.length/2,'most of the record is dark');
// A page in the middle layer that is bright now, and a page written once that sleeps away from the lit ones.
const bright=model.lit.filter(page=>page.layer===1&&page.turn<.5)[0];
assert.ok(bright,'a page inside its interval');
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  for(const reducedMotion of ['no-preference','reduce']){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion});
   const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   page.on('request',r=>requests.push(new URL(r.url()).pathname));
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   const ui=page.locator('#kakkoku'),stage=ui.locator('.kakkoku-stage'),head=ui.locator('.kakkoku-head p'),sheet=ui.locator('.kakkoku-card'),run=ui.locator('.kakkoku-run');
   const shown=()=>stage.evaluate(s=>({...s.dataset}));
   const advance=seconds=>page.evaluate(s=>document.querySelector('#vivia-kakkoku').advance(s),seconds);
   const mark=i=>ui.locator('.kakkoku-marks button[data-i="'+i+'"]');
   const centre=async i=>{const box=await mark(i).boundingBox();return [box.x+box.width/2,box.y+box.height/2]};
   const ink=()=>stage.locator('canvas').evaluate(c=>{document.querySelector('#vivia-kakkoku').advance(0);const copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const g=copy.getContext('2d');g.drawImage(c,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let lo=255,hi=0,lit=0;for(let i=0;i<d.length;i+=52){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i]);if(d[i]>60)lit++}return {span:hi-lo,lit:lit/(d.length/52)}});
   await page.goto(base+'/#kakkoku');
   await page.waitForFunction(()=>document.querySelector('#vivia-kakkoku')?.shadowRoot?.querySelector('.kakkoku-stage')?.dataset.kakkokuReady==='true',null,{timeout:30000});
   assert.equal(await page.title(),'各刻 | vivia.');
   assert.equal(await page.locator('#pack-visit').isVisible(),true,'a pack that is not added is shown as a visit');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.deepEqual(requests.filter(p=>p.startsWith('/data/')&&!/catalog|railway|record-book/.test(p)),[],'no other data');
   // The head says how many pages are inside their own interval; one button for every lit page.
   assert.equal(await head.innerText(),headline(model));
   assert.equal(Number((await shown()).kakkokuLit),model.lit.length);assert.match((await shown()).kakkokuPicture,/^(webgl|2d)$/);assert.equal(await ui.locator('.kakkoku-marks button').count(),model.lit.length);
   if(reducedMotion==='reduce'){
    // Nothing moves, and there is nothing to stop.
    const before=await shown();await page.waitForTimeout(400);assert.equal((await shown()).kakkokuClock,before.kakkokuClock);
    assert.equal(await run.count(),0);
   }else{
    // The fragments move by themselves, and the reader can stop them and let them go again.
    const first=await centre(bright.i);await advance(3);const then=await centre(bright.i);
    assert.ok(Math.hypot(then[0]-first[0],then[1]-first[1])>1,'a fragment strays from where it was');
    await run.click();assert.equal(await run.getAttribute('aria-pressed'),'true');assert.equal(await run.getAttribute('aria-label'),'動かす');
    const stopped=await shown();await page.waitForTimeout(300);assert.equal((await shown()).kakkokuClock,stopped.kakkokuClock);
    await run.click();assert.equal(await run.getAttribute('aria-pressed'),'false');
    await page.waitForFunction(was=>document.querySelector('#vivia-kakkoku').shadowRoot.querySelector('.kakkoku-stage').dataset.kakkokuClock!==was,stopped.kakkokuClock);
    await run.click();
   }
   // Light on dark ground, and most of the ground stays dark.
   const drawn=await ink();assert.ok(drawn.span>60,'light on dark ground: '+drawn.span);assert.ok(drawn.lit<.5,'the dark is kept: '+drawn.lit);
   // Pressing a fragment says its interval, where it stands and what moved it last.
   await page.mouse.click(...await centre(bright.i));
   await sheet.waitFor({state:'visible'});
   const id=(await shown()).kakkokuChosen,got=model.pages.find(p=>p.id===id);
   assert.ok(got&&got.layer>=0,'a lit page is chosen');
   assert.equal(await sheet.locator('b').innerText(),got.title);assert.equal(await sheet.locator('span').innerText(),sheetLine(got));
   assert.match(await sheet.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control: '+box.width+'x'+box.height)}
   if(screenshots)await page.screenshot({path:screenshots+'/kakkoku-'+width+'-'+reducedMotion+'.png'});
   await sheet.locator('button').click();assert.equal(await sheet.count(),0);assert.equal((await shown()).kakkokuChosen,'');
   // The same by keyboard: Enter chooses, Escape lets go, the arrows go to the next page.
   await mark(bright.i).focus();await page.keyboard.press('Enter');await sheet.waitFor({state:'visible'});
   assert.equal((await shown()).kakkokuChosen,bright.id);assert.equal(await sheet.locator('span').innerText(),sheetLine(bright));
   await page.keyboard.press('Escape');assert.equal(await sheet.count(),0);
   await page.keyboard.press('ArrowRight');assert.notEqual(await page.evaluate(()=>document.querySelector('#vivia-kakkoku').shadowRoot.activeElement?.dataset.i),String(bright.i));
   // The legend, and only one of the legend and the sheet.
   await ui.locator('.kakkoku-info').click();assert.equal(await ui.locator('.kakkoku-legend').isVisible(),true);
   await page.keyboard.press('Escape');assert.equal(await ui.locator('.kakkoku-legend').isVisible(),false);
   // Enlarged, the picture is the whole screen and the head lies on it.
   const full=ui.locator('.vv-full-button');await full.click();
   await page.waitForFunction(()=>document.querySelector('#vivia-kakkoku').shadowRoot.querySelector('.kakkoku').classList.contains('big'));
   await page.waitForFunction(()=>{const b=document.querySelector('#vivia-kakkoku').shadowRoot.querySelector('.kakkoku-stage').getBoundingClientRect();return b.left===0&&b.top===0&&Math.round(b.width)===innerWidth&&Math.round(b.height)===innerHeight},null,{timeout:5000});
   const headBox=await ui.locator('.kakkoku-head').boundingBox();assert.ok(headBox.y===0&&headBox.height<=60,'the head lies on the picture');
   await full.click();await page.waitForFunction(()=>!document.querySelector('#vivia-kakkoku').shadowRoot.querySelector('.kakkoku').classList.contains('big'));
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }
 // Both painters, asked for by name: the GPU one (here WebGL2 may run without a GPU) and the 2D one.
 for(const [ask,want] of [['gl','webgl'],['2d','2d']]){
  const page=await browser.newPage({viewport:{width:390,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await page.goto(base+'/?kakkoku='+ask+'#kakkoku');
  await page.waitForFunction(()=>document.querySelector('#vivia-kakkoku')?.shadowRoot?.querySelector('.kakkoku-stage')?.dataset.kakkokuReady==='true',null,{timeout:30000});
  const got=await page.evaluate(()=>{const host=document.querySelector('#vivia-kakkoku');host.advance(1);const stage=host.shadowRoot.querySelector('.kakkoku-stage'),c=stage.querySelector('canvas'),copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;const g=copy.getContext('2d');g.drawImage(c,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let hi=0,lit=0;for(let i=0;i<d.length;i+=52){hi=Math.max(hi,d[i]);if(d[i]>60)lit++}return {picture:stage.dataset.kakkokuPicture,shown:Number(stage.dataset.kakkokuShown),hi,lit:lit/(d.length/52)}});
  assert.equal(got.picture,want);assert.ok(got.shown>0&&got.hi>80&&got.lit<.5,ask+' has light on dark ground: '+JSON.stringify(got));assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log('SMOKE_KAKKOKU ok',JSON.stringify({pages:model.pages.length,lit:model.lit.length,within:model.within,once:model.once,slept:model.slept}));
}finally{await browser?.close();server.close()}
