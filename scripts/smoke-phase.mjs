// 相転 in a browser, on the same staged public artifact as Pages.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {phaseIndex,phaseDays,phaseDay,dayLabel} from '../apps/reader/src/experiences/phase/model.js';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2]??'_site'),screenshots=process.env.PHASE_SCREENSHOTS;
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));if(!path.startsWith(root+sep))throw Error();res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(readFileSync(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
// What the record says, worked out here from the same data the page reads.
const json=name=>JSON.parse(readFileSync(resolve(root,'data',name+'.json'),'utf8'));
const index=phaseIndex(json('railway'),json('shelf')),found=phaseDays(index),last=found.days.length-1;
assert.ok(found.crossing>0&&found.circling>=found.crossing,'the record has a day of crossing and a day of circling');
const today=phaseDay(index,found.days[last].day),island=today.land.list[0];
// A page that cuts others off when held, and a page of a ring that cuts nothing off.
let bridge=-1,cut=0;for(const i of island){const n=phaseDay(index,today.day,i).lost.length;if(n>cut){cut=n;bridge=i}}
const ringed=today.ring.list[0].find(i=>phaseDay(index,today.day,i).lost.length===0);
assert.ok(cut>0&&ringed!==undefined);
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  for(const reducedMotion of ['no-preference','reduce']){
   const page=await browser.newPage({viewport:{width,height:900},reducedMotion});
   const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   page.on('request',r=>requests.push(new URL(r.url()).pathname));
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   const ui=page.locator('#phase'),stage=ui.locator('.phase-stage'),head=ui.locator('.phase-head p'),says=ui.locator('.phase-says'),sheet=ui.locator('.phase-card'),range=ui.locator('.phase-days input');
   const shown=()=>stage.evaluate(s=>({...s.dataset}));
   const advance=seconds=>page.evaluate(s=>document.querySelector('#vivia-phase').advance(s),seconds);
   const day=i=>range.evaluate((el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}))},String(i));
   const mark=i=>ui.locator('.phase-marks button[data-id="'+index.pages[i].id+'"]');
   const centre=async i=>{const box=await mark(i).boundingBox();return [box.x+box.width/2,box.y+box.height/2]};
   await page.goto(base+'/#phase');
   // Until the places are found there is only the ground; then the picture, once.
   await page.waitForFunction(()=>document.querySelector('#vivia-phase')?.shadowRoot?.querySelector('.phase-stage')?.dataset.phaseReady==='true',null,{timeout:30000});
   assert.equal(await page.title(),'相転 | vivia.');
   assert.equal(await page.locator('#pack-visit').isVisible(),true,'a pack that is not added is shown as a visit');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.deepEqual(requests.filter(p=>p.startsWith('/data/')&&!/catalog|railway|shelf/.test(p)),[],'no other data');
   // It opens on the last day, with that day's numbers.
   const numbers=found.days[last];
   assert.equal(await head.innerText(),dayLabel(numbers.day)+' · いちばん大きい島 '+numbers.largest+' ページ · いちばん大きい輪 '+numbers.ring+' ページ');
   assert.equal(Number(await range.inputValue()),last);assert.equal(await range.getAttribute('aria-valuetext'),dayLabel(numbers.day));
   if(reducedMotion==='reduce'){
    // Nothing moves: the picture shows where light stays, and the clock stands.
    const before=await shown();await page.waitForTimeout(400);const after=await shown();
    assert.equal(after.phaseClock,before.phaseClock);assert.equal(Number(after.phaseKept),today.ring.list.flat().filter((v,i,a)=>a.indexOf(v)===i&&today.size[v]>=5).length);
   }else{
    // Light leaves the islands by itself and the ring keeps it.
    await advance(12);const lit=await shown();
    assert.ok(Number(lit.phaseKept)>=numbers.ring*.8,'the largest ring keeps its light: '+lit.phaseKept);
    const inked=await stage.locator('canvas').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let lo=255,hi=0;for(let i=0;i<d.length;i+=52){lo=Math.min(lo,d[i]);hi=Math.max(hi,d[i])}return hi-lo});
    assert.ok(inked>60,'light on dark ground');
   }
   // The days: before the crossing, the day of it, the day of circling.
   await day(found.crossing-1);assert.match(await head.innerText(),new RegExp('^'+dayLabel(found.days[found.crossing-1].day)+' · いちばん大きい島 '+found.days[found.crossing-1].largest+' '));
   assert.equal(await says.innerText(),'光は、島の岸で止まる。');
   await day(found.crossing);assert.equal(await says.innerText(),'一枚が書かれて、光が向こう岸へ渡る。');
   await day(found.circling);assert.equal(await says.innerText(),'輪ができて、光が消えずにめぐる。');
   await day(last);
   // Pressing a page puts light in there and says how far it reaches.
   await page.mouse.click(...await centre(ringed));
   await sheet.waitFor({state:'visible'});
   assert.match(await sheet.innerText(),/ここから \d+ ページに通じる · いちばん遠くて \d+ 歩/);
   assert.match(await sheet.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   for(const control of await ui.locator('button:visible').all()){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px control: '+box.width+'x'+box.height)}
   if(screenshots)await page.screenshot({path:screenshots+'/phase-'+width+'-'+reducedMotion+'.png'});
   await sheet.locator('button').click();assert.equal(await sheet.count(),0);
   // Holding a page: no light passes it. One page cuts pages off; a page of a ring cuts none.
   const [bx,by]=await centre(bridge);
   await page.mouse.move(bx,by);await page.mouse.down();
   await page.waitForFunction(id=>document.querySelector('#vivia-phase').shadowRoot.querySelector('.phase-stage').dataset.phaseHeld===id,index.pages[bridge].id);
   assert.equal(Number((await shown()).phaseLost),cut);assert.match(await says.innerText(),new RegExp('この一枚を押さえると、'+cut+' ページに光が届かない。'));
   await page.mouse.up();assert.equal((await shown()).phaseHeld,'');
   // The same by keyboard: the space bar holds, and letting go lets the light through again.
   await mark(ringed).focus();await page.keyboard.down(' ');
   assert.equal((await shown()).phaseHeld,index.pages[ringed].id);assert.match(await says.innerText(),/この一枚を押さえても、光はまわり道をして届く。/);
   await page.keyboard.up(' ');assert.equal((await shown()).phaseHeld,'');
   await page.keyboard.press('Enter');await sheet.waitFor({state:'visible'});await page.keyboard.press('Escape');assert.equal(await sheet.count(),0);
   // The legend, and only one of the legend and the sheet.
   await ui.locator('.phase-info').click();assert.equal(await ui.locator('.phase-legend').isVisible(),true);
   await page.keyboard.press('Escape');assert.equal(await ui.locator('.phase-legend').isVisible(),false);
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }
 console.log('SMOKE_PHASE ok',JSON.stringify({pages:index.pages.length,links:index.links.length,crossing:dayLabel(found.days[found.crossing].day),circling:dayLabel(found.days[found.circling].day),bridge:cut}));
}finally{await browser?.close();server.close()}
