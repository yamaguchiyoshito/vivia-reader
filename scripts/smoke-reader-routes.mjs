// Browser contract against the exact published layout, without external network.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {existsSync,readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {EXPERIENCES} from '../apps/reader/src/app/experiences.js';
import {partSelector,widths,QUICK} from './smoke-parts.mjs';

// Each part below is independent: it opens its own pages and closes them. See smoke-parts.mjs.
const only=partSelector();

const root=resolve(process.argv[2]??'_site');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer((req,res)=>{
  try{
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));
    if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return;}
    const bytes=readFileSync(path);res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
async function createPage(width=1440){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await page.addInitScript(()=>{let seed=246813579;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}});
  const requests=[];page.on('request',req=>{const u=new URL(req.url());if(u.origin===base)requests.push(u.pathname.replace(/^\/m\/[^/]+\//,'/'))});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  return {page,errors,requests};
}
async function ready(page,entry){
  await page.waitForFunction(id=>{
    const p=document.getElementById(id);
    if(!p||p.hidden||!p.firstElementChild||p.firstElementChild.classList.contains('status'))return false;
    if(id==='observe')return !!p.querySelector('select')||p.textContent.includes('初回の観測データを収集中');
    if(id==='wandering')return !!p.querySelector('[data-walk-frame]');
    if(id==='shoreline')return !!p.querySelector('[data-shore-frame]');
    return p.firstElementChild.getBoundingClientRect().height>0;
  },entry.id,{timeout:30000});
  await page.waitForFunction(id=>document.querySelector('nav.tabs a[aria-current="page"]')?.id==='link-'+id,entry.id);
  assert.equal(await page.title(),entry.title+' | vivia.');
  assert.deepEqual(await page.locator('main > section:not([hidden])').evaluateAll(xs=>xs.map(x=>x.id)),[entry.id]);
  assert.equal(await page.locator('nav.tabs a[aria-current="page"]').count(),1);
}
const entry=id=>EXPERIENCES.find(x=>x.id===id);
const publicEntry={shidoku:'reader.js',rail:'rail.js',map:'map.js',strata:'strata.js',traces:'traces.js',zenji:'zenji.js',kakkoku:'kakkoku.js',foam:'foam.js',maze:'maze.js',seatrain:'seatrain.js',phase:'phase.js',zukan:'zukan.js',wandering:'wandering.js',rain:'rain.js',ripple:'ripple.js',dive:'dive.js',shoreline:'shoreline.js',sky:'sky.js',galaxy:'galaxy.js',fog:'fog.js',town:'town.js',platform:'platform.js',corner:'corner.js',towers:'towers.js',sprawl:'sprawl.js',branches:'branches.js',cities:'cities.js',seams:'seams.js',airships:'airships.js',weight:'weight.js',section:'section.js',wall:'wall.js',garden:'garden.js',shoka:'shelf.js',offing:'offing.js',trail:'trail.js',islands:'islands.js',discovery:'discovery.js',observe:'observe.js'};
function assertSelectedOnly(requests,id){const paths=new Set(requests);assert.ok(paths.has('/'+publicEntry[id]),'Selected module missing: '+id);const unwanted=Object.entries(publicEntry).filter(([name,file])=>name!==id&&paths.has('/'+file)).map(([name])=>name);assert.deepEqual(unwanted,[],'Unrelated entrypoints: '+id);}
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  if(only('routes')){// part:routes
  for(const e of EXPERIENCES){
    const {page,errors,requests}=await createPage();
    try{await page.goto(base+'/#'+e.id,{waitUntil:'domcontentloaded'});await ready(page,e);assert.deepEqual(errors,[],e.id);assertSelectedOnly(requests,e.id);}
    finally{await page.close()}
  }
  console.log('READER_DIRECT_ROUTES '+JSON.stringify({passed:EXPERIENCES.length,unrelatedEntrypoints:0}));
  }// part:routes
  if(only('walk')){// part:walk
  for(const width of widths([390,1440])){
    const {page,errors,requests}=await createPage(width);
    try{
      await page.goto(base+'/#shidoku');await ready(page,entry('shidoku'));
      // Save the actual opening passage, not a guessed excerpt from metadata.
      const quote=page.locator('#shidoku .sheet:not([inert]) .quote');
      await quote.click();
      await page.waitForFunction(()=>{try{return !!JSON.parse(sessionStorage.getItem('vivia-reader:last-article'))?.id}catch{return false}});
      const article=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('vivia-reader:last-article')).id);
      assert.match(article,/^[a-f0-9]{24}$/);assert.ok(existsSync(resolve(root,'data',article+'.json')));
      const saved=await page.evaluate(id=>JSON.parse(localStorage.getItem('vivia-reader:passage:'+id)),article);
      assert.ok(saved?.text&&saved.seed);
      for(const e of EXPERIENCES.filter(e=>e.id!=='shidoku')){
        const link=page.locator('#link-'+e.id);
        if(await link.isVisible())await link.click();else await page.evaluate(id=>location.hash=id,e.id);
        await ready(page,e)
      }
      await page.evaluate(()=>location.hash='bottle');await ready(page,entry('shoreline'));await page.waitForURL(/#shoreline$/);
      await page.evaluate(()=>location.hash='shidoku');await ready(page,entry('shidoku'));
      const beforeCount=requests.filter(p=>p==='/data/'+article+'.json').length;
      assert.ok(beforeCount>=1);
      await page.evaluate(id=>location.hash='shidoku/'+id,article);
      await page.waitForFunction(id=>location.hash==='#shidoku/'+id&&document.getElementById('shidoku')?.firstElementChild?.shadowRoot?.querySelector('.sheet:not([inert]) .quote')?.getAttribute('aria-expanded')==='true',article,{timeout:30000});
      await ready(page,entry('shidoku'));
      const resumed=await page.evaluate(id=>JSON.parse(localStorage.getItem('vivia-reader:passage:'+id)),article);
      assert.deepEqual(resumed,saved);
      const afterCount=requests.filter(p=>p==='/data/'+article+'.json').length;
      assert.equal(afterCount,beforeCount,'Saved article must be reused from shared data cache');
      console.log('READER_ARTICLE_REUSE '+JSON.stringify({width,articleRequestsBefore:beforeCount,articleRequestsAfter:afterCount,additionalRequests:afterCount-beforeCount}));
      await page.evaluate(()=>location.hash='unknown');await ready(page,entry('shidoku'));
      assert.deepEqual(errors,[]);
      console.log('READER_NAVIGATION '+JSON.stringify({width,passed:EXPERIENCES.length,alias:true,resume:true,unknown:true}));
    }finally{await page.close()}
  }
  }// part:walk
  if(only('shell')){// part:shell
  // Diurnal switch contract, including retained Reader instance and history.
  for(const width of widths([390,1440])){
    const {page,errors}=await createPage(width);
    try{
      const env=()=>page.locator('html').getAttribute('data-environment');
      const appearance=()=>page.locator('html').getAttribute('data-appearance');
      const tabs=()=>page.locator('.tabs a:not([hidden])').evaluateAll(xs=>xs.map(x=>x.id.slice(5)));
      const choose=mode=>page.locator('[data-environment-choice='+mode+']').click();
      await page.goto(base+'/#shidoku');await ready(page,entry('shidoku'));
      assert.equal(await env(),'day');assert.equal(await appearance(),'light');
      // The tab row holds the pack the reader is in, and the tools at its end.
      assert.deepEqual(await tabs(),['shidoku','discovery','strata','rain','branches','observe']);
      const quote=page.locator('#shidoku .sheet:not([inert]) .quote');
      await quote.click();
      const text=await quote.innerText();
      await page.evaluate(()=>{window.__dayNightReader=document.querySelector('#shidoku').firstElementChild});
      mkdirSync('review-diurnal',{recursive:true});
      await page.screenshot({path:'review-diurnal/day-reading-'+width+'.png'});
      await choose('night');
      assert.equal(await env(),'night');assert.equal(await appearance(),'dark');
      assert.deepEqual(await tabs(),['shidoku','rain','ripple','dive','shoreline','sky','galaxy','fog']);
      assert.equal(await quote.innerText(),text);
      assert.ok(await page.evaluate(()=>window.__dayNightReader===document.querySelector('#shidoku').firstElementChild));
      assert.equal(await quote.getAttribute('aria-expanded'),'true');
      assert.ok(await page.locator('#shidoku .reader').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1),'Reader foot fits viewport');
      await page.screenshot({path:'review-diurnal/night-reading-'+width+'.png'});
      await page.goBack();await page.waitForFunction(()=>document.documentElement.dataset.environment==='day');
      // The other pack opens at its screen for this time of day, and night stays in that pack.
      await page.locator('[data-pack-choice=city]').click();await ready(page,entry('map'));
      await page.screenshot({path:'review-diurnal/day-map-'+width+'.png'});
      await choose('night');await ready(page,entry('town'));
      await page.locator('[data-pack-choice=nature]').click();await ready(page,entry('rain'));
      assert.equal(await page.locator('#rain header').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 40, 34)');
      await page.screenshot({path:'review-diurnal/night-rain-'+width+'.png'});
      // 雨景 is open by day too: the same mounted rain stays and only the light changes.
      await page.evaluate(()=>{window.__dayNightRain=document.querySelector('#rain').firstElementChild});
      await choose('day');await page.waitForFunction(()=>document.documentElement.dataset.environment==='day');
      assert.equal(await page.evaluate(()=>location.hash),'#rain');assert.equal(await appearance(),'light');
      assert.equal((await tabs()).length,6);assert.ok(await page.locator('#link-rain').isVisible());
      assert.equal(await page.locator('#link-rain').getAttribute('aria-current'),'page');
      assert.ok(await page.evaluate(()=>window.__dayNightRain===document.querySelector('#rain').firstElementChild));
      assert.notEqual(await page.locator('#rain header').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 40, 34)');
      await page.screenshot({path:'review-diurnal/day-rain-'+width+'.png'});
      await choose('night');await page.waitForFunction(()=>document.documentElement.dataset.environment==='night');
      // There is no appearance choice: appearance follows the environment, and a value
      // stored by an earlier version is ignored. The header has no settings menu on any tab.
      assert.equal(await page.locator('#appearance-choice').count(),0);
      assert.equal(await page.locator('#appearance-settings').count(),0);
      await page.evaluate(()=>localStorage.setItem('vivia-reader:environment',JSON.stringify({environment:'night',appearance:'light'})));
      await page.reload();await ready(page,entry('rain'));
      assert.equal(await env(),'night');assert.equal(await appearance(),'dark');assert.equal((await tabs()).length,8);
      assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:environment'))),{environment:'night'});
      await page.locator('#link-ripple').click();await ready(page,entry('ripple'));
      await page.screenshot({path:'review-diurnal/night-ripple-'+width+'.png'});
      await choose('day');await ready(page,entry('strata'));
      await choose('night');await ready(page,entry('ripple'));
      for(const id of ['wandering','shoreline']){
        // 散策 belongs to a pack that was not added: it is reached by its address.
        const link=page.locator('#link-'+id);
        if(await link.isVisible())await link.click();else await page.evaluate(name=>location.hash=name,id);
        await ready(page,entry(id));
        assert.ok(await page.locator('#'+id+' .world-stage').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1),'World controls fit viewport');
        await page.screenshot({path:'review-diurnal/night-'+id+'-'+width+'.png'});
      }
      await page.evaluate(()=>location.hash='rail');await ready(page,entry('rail'));assert.equal(await env(),'day');
      assert.deepEqual(errors,[]);
      console.log('READER_DIURNAL '+JSON.stringify({width,dayTabs:7,nightTabs:8,retained:true,appearanceFollowsEnvironment:true,history:true}));
    }finally{await page.close()}
  }
  // Packs: the switch, the shelf, adding a pack, and visiting one that was not added.
  for(const width of widths([390,1440])){
    const {page,errors}=await createPage(width);
    try{
      const tabs=()=>page.locator('.tabs a:not([hidden])').evaluateAll(xs=>xs.map(x=>x.id.slice(5)));
      const choice=id=>page.locator('[data-pack-choice='+id+']');
      const shelf=page.locator('#pack-shelf'),toggle=page.locator('.pack-switch .pack-add'),visit=page.locator('#pack-visit');
      const stored=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('vivia-reader:packs')));
      await page.goto(base+'/#shidoku');await ready(page,entry('shidoku'));
      assert.deepEqual(await page.locator('[data-pack-choice]:visible').evaluateAll(xs=>xs.map(x=>x.dataset.packChoice)),['nature','city']);
      assert.equal(await choice('nature').getAttribute('aria-pressed'),'true');assert.equal(await shelf.isVisible(),false);assert.equal(await visit.isVisible(),false);
      for(const control of [choice('nature'),choice('city'),toggle]){const box=await control.boundingBox();assert.ok(box.width>=44&&box.height>=44,'44px target')}
      await choice('city').click();await ready(page,entry('map'));
      assert.deepEqual(await tabs(),['shidoku','discovery','rail','map','zukan','shoka','trail','islands','seams','garden','observe']);
      assert.equal(await choice('city').getAttribute('aria-pressed'),'true');
      // A screen seen in a pack is where that pack opens next time.
      await page.locator('#link-zukan').click();await ready(page,entry('zukan'));
      await choice('nature').click();await ready(page,entry('strata'));
      await choice('city').click();await ready(page,entry('zukan'));
      // The shelf: every pack with its question; what is here is entered, what is not is added.
      await toggle.click();await shelf.waitFor({state:'visible'});
      assert.equal(await toggle.getAttribute('aria-expanded'),'true');
      assert.deepEqual(await shelf.locator('.pack-name').evaluateAll(xs=>xs.map(x=>x.firstChild.textContent)),['自然','都市','異界','痕跡','物質']);
      assert.deepEqual(await shelf.locator('.pack-question').allTextContents(),['何が育ったか','どこへ行けるか','見えていないものは何か','何をくり返し書いてきたか','この記録は、どんな物質としてふるまうか']);
      assert.doesNotMatch(await shelf.innerText(),/入っています/);
      assert.equal(await shelf.locator('button.pack-row').count(),2);assert.equal(await shelf.locator('[data-pack-add]').count(),3);
      assert.equal(await shelf.locator('button.pack-row[aria-current=true]').getAttribute('data-pack-open'),'city');
      await page.waitForFunction(()=>[...document.querySelectorAll('#pack-shelf img')].every(i=>i.complete&&i.naturalWidth>0));
      assert.equal(await shelf.locator('img').count(),4+4+10+1+2);
      assert.ok(await shelf.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1}),'Shelf fits the viewport');
      mkdirSync('review-diurnal',{recursive:true});
      await page.screenshot({path:'review-diurnal/pack-shelf-'+width+'.png'});
      await page.keyboard.press('Escape');await shelf.waitFor({state:'hidden'});
      assert.ok(await toggle.evaluate(el=>el===document.activeElement),'Escape returns to the button');
      await toggle.click();await shelf.locator('[data-pack-open=nature]').click();await ready(page,entry('strata'));assert.equal(await shelf.isVisible(),false);
      // The pack the reader is in is kept; nothing was added yet.
      assert.deepEqual(await stored(),{added:[],pack:'nature'});
      // Adding enters the pack and keeps it on this device.
      await toggle.click();await shelf.locator('[data-pack-add=otherworld]').click();await ready(page,entry('section'));
      assert.equal(await shelf.isVisible(),false);assert.equal(await choice('otherworld').isVisible(),true);
      assert.equal(await choice('otherworld').getAttribute('aria-pressed'),'true');
      assert.deepEqual(await tabs(),['shidoku','discovery','section','cities','airships','weight','wall','sprawl','offing','maze','seatrain','observe']);
      assert.deepEqual(await stored(),{added:['otherworld'],pack:'otherworld'});
      await page.screenshot({path:'review-diurnal/pack-added-'+width+'.png'});
      await page.reload();await ready(page,entry('section'));
      assert.equal(await choice('otherworld').getAttribute('aria-pressed'),'true');assert.equal(await visit.isVisible(),false);
      await toggle.click();assert.equal(await shelf.locator('[data-pack-add]').count(),2);assert.equal(await shelf.locator('button.pack-row').count(),3);
      await page.keyboard.press('Escape');
      assert.deepEqual(errors,[]);
    }finally{await page.close()}
    const visitor=await createPage(width);
    try{
      const page=visitor.page;
      const tabs=()=>page.locator('.tabs a:not([hidden])').evaluateAll(xs=>xs.map(x=>x.id.slice(5)));
      const visit=page.locator('#pack-visit'),other=page.locator('[data-pack-choice=otherworld]');
      // A link to a screen of a pack that was not added opens it, and says where the reader is.
      await page.goto(base+'/#wall');await ready(page,entry('wall'));
      await visit.waitFor({state:'visible'});assert.match(await visit.innerText(),/異界のパックの画面です/);
      assert.equal(await other.isVisible(),false);assert.equal(await page.locator('[data-pack-choice][aria-pressed=true]').count(),0);
      assert.deepEqual(await tabs(),['shidoku','discovery','section','cities','airships','weight','wall','sprawl','offing','maze','seatrain','observe']);
      await page.screenshot({path:'review-diurnal/pack-visit-'+width+'.png'});
      // A tool leads back to the pack the reader has.
      await page.locator('#link-shidoku').click();await ready(page,entry('shidoku'));
      assert.equal(await visit.isVisible(),false);assert.deepEqual(await tabs(),['shidoku','discovery','strata','rain','branches','observe']);
      assert.equal(await page.evaluate(()=>localStorage.getItem('vivia-reader:packs')),null);
      await page.goBack();await ready(page,entry('wall'));await visit.waitFor({state:'visible'});
      await visit.locator('button').click();await visit.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>location.hash),'#wall');assert.equal(await other.getAttribute('aria-pressed'),'true');
      assert.deepEqual(visitor.errors,[]);
      console.log('READER_PACKS '+JSON.stringify({width,switch:true,remembered:true,shelf:true,pictures:18,added:true,kept:true,visit:true}));
    }finally{await visitor.page.close()}
  }
  // Rail opens on the overview of every network; each network can be entered and left again.
  {
    const {page,errors}=await createPage(1440);
    try{
      const failed=[];page.on('response',r=>{if(r.status()>=400)failed.push(r.url())});
      await page.goto(base+'/#rail');await ready(page,entry('rail'));
      const rail=page.locator('#vivia-project-rail'),total=rail.locator('.total'),back=rail.locator('.back'),networks=rail.locator('.hits > button[aria-label$="を拡大"]');
      await networks.first().waitFor();
      const overview=await total.textContent(),count=await networks.count();
      assert.ok(count>2,'Overview lists the largest network and the others');
      assert.equal(await back.getAttribute('aria-pressed'),'true');
      // The overview carries the recorded history of the rail; inside a network it is hidden.
      const past=rail.locator('section[aria-label="路線の変遷"]');
      await past.locator('h3').waitFor();assert.equal(await past.locator('h3').textContent(),'路線の変遷');
      const records=await past.locator('li').count();assert.ok(records>=1,'Rail history lists its records');
      // With two or more records the growth of stations and sections is drawn as two lines on one axis.
      if(records>1){
        await past.locator('.growth svg').waitFor();
        assert.equal(await past.locator('.growth path.line').count(),2);
        await past.locator('.growth .plot').focus();
        assert.match(await past.locator('.growth .tip').innerText(),/駅 .+\n区間 /);
      }
      await networks.nth(1).click();
      await page.waitForFunction(text=>document.querySelector('#vivia-project-rail').shadowRoot.querySelector('.total').textContent!==text,overview);
      assert.equal(await back.textContent(),'← 全景へ');assert.equal(await past.isVisible(),false);
      // A station outside the trial-reading set shows its shelf excerpt without requesting a body file.
      await page.waitForTimeout(600);assert.deepEqual(failed,[]);
      await back.click();
      await page.waitForFunction(text=>document.querySelector('#vivia-project-rail').shadowRoot.querySelector('.total').textContent===text,overview);
      assert.equal(await past.isVisible(),true);
      assert.deepEqual(errors,[]);
      console.log('READER_RAIL '+JSON.stringify({networks:count,overview:true,entered:true,returned:true,missingRequests:0,historyRecords:records}));
    }finally{await page.close()}
  }
  // 図鑑 shows every shelf page as a card; the grid and the order are adjustable and kept in this browser.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      const failed=[];page.on('response',r=>{if(r.status()>=400)failed.push(r.url())});
      await page.goto(base+'/#zukan');await ready(page,entry('zukan'));
      const zukan=page.locator('#vivia-zukan'),cards=zukan.locator('.zukan-card'),order=zukan.locator('.zukan-controls button').first();
      await cards.first().waitFor();
      const pages=Number(/(\d+)ページ/.exec(await zukan.locator('.zukan-head p').textContent())[1]);
      // Cards arrive 120 at a time; the first batch is the newest pages.
      assert.ok(pages>120);assert.equal(await cards.count(),120);
      assert.match(await order.textContent(),/^降順（新しい順）$/);
      const first=await cards.first().locator('.title').textContent();
      await zukan.locator('.zukan-more').scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>document.querySelector('#vivia-zukan').shadowRoot.querySelectorAll('.zukan-card').length>120);
      // The order button reverses the list and names the result.
      await order.click();assert.match(await order.textContent(),/^昇順（古い順）$/);
      assert.equal(await cards.count(),120);assert.notEqual(await cards.first().locator('.title').textContent(),first);
      // Sorting by title starts ascending; columns fix the grid and disable the size.
      await zukan.locator('select[data-key="sort"]').selectOption('title');
      assert.match(await order.textContent(),/^昇順（A→Z）$/);
      const titles=await cards.locator('.title').evaluateAll(list=>list.slice(0,20).map(n=>n.textContent.replace(/ ↗$/,'')));
      assert.deepEqual(titles,[...titles].sort((a,b)=>a.localeCompare(b,'ja')));
      await zukan.locator('select[data-key="columns"]').selectOption('3');
      assert.equal(await zukan.locator('input[data-key="size"]').isDisabled(),true);
      const tops=await cards.evaluateAll(list=>list.slice(0,4).map(n=>Math.round(n.getBoundingClientRect().top)));
      assert.ok(tops[0]===tops[2]&&tops[3]>tops[0],'Three cards per row');
      // The settings survive a reload; 初期化 restores the defaults.
      await page.reload();await ready(page,entry('zukan'));await cards.first().waitFor();
      assert.equal(await zukan.locator('select[data-key="columns"]').inputValue(),'3');
      assert.equal(await zukan.locator('select[data-key="sort"]').inputValue(),'title');
      await zukan.locator('.zukan-controls button').last().click();
      assert.equal(await zukan.locator('select[data-key="columns"]').inputValue(),'auto');
      assert.match(await order.textContent(),/^降順（新しい順）$/);
      assert.equal(await cards.first().locator('.title').textContent(),first);
      // A card links to 試読 for a reviewed article and to the public source otherwise.
      const hrefs=await cards.locator('a').evaluateAll(list=>list.map(a=>a.getAttribute('href')));
      assert.ok(hrefs.every(href=>/^#shidoku\/[a-f0-9]{24}$/.test(href)||href.startsWith('https://scrapbox.io/vivia/')));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(failed,[]);assert.deepEqual(errors,[]);
      console.log('READER_ZUKAN '+JSON.stringify({width,pages,batch:120,order:true,sort:true,columns:true,persisted:true,reset:true}));
    }finally{await page.close()}
  }
  // 庭 sets one stone for each map topic; it is the same view by day and by night.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#garden');await ready(page,entry('garden'));
      const garden=page.locator('#vivia-garden'),stones=garden.locator('.garden-stones button'),note=garden.locator('.garden-note');
      await stones.first().waitFor({state:'attached'});
      const count=await stones.count(),total=await garden.locator('.garden-head p').textContent();
      assert.ok(count>0);assert.match(total,new RegExp('^'+count+'の石 · \\d+ページに、書いたあとで手が戻っています$'));
      // The tab names the view: the heading is kept for assistive technology and not shown.
      assert.ok(await garden.locator('.garden-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      // The scene is painted: the canvas holds more than one colour.
      const paint=()=>page.evaluate(()=>{const c=document.querySelector('#vivia-garden').shadowRoot.querySelector('canvas'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height).data;
        const seen=new Set();for(let i=0;i<d.length;i+=4*997)seen.add(d[i]<<16|d[i+1]<<8|d[i+2]);return {colours:seen.size,middle:[...g.getImageData(c.width>>1,c.height>>1,1,1).data].join(',')}});
      // The picture is shown only when it is whole (GDN-018): until then the canvas is not on show.
      await garden.locator('.garden-stage.laid').waitFor();
      const day=await paint();assert.ok(day.colours>20,'Garden canvas is painted');
      // A stone names itself only when chosen, in figures; choosing it again withdraws the name.
      assert.match(await note.textContent(),/^石を選ぶと/);
      const first=stones.first(),name=await first.getAttribute('data-topic');
      await first.click({force:true});
      assert.ok((await note.textContent()).startsWith(name));
      assert.match(await note.textContent(),/\d+ページ(のうち \d+ページに手が戻っています|。書いたあとで手が戻ったページは、まだありません)/);
      // The way out is the page itself: each returned page links to its source, with the days in figures.
      const links=note.locator('.garden-returned a'),shown=await links.count();
      assert.ok(shown<=3);
      if(shown){assert.match(await links.first().getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);assert.match(await note.locator('.garden-returned span').first().textContent(),/^書いて\d+日後$/)}
      // The sand is an image, not strokes: nothing in the view speaks of lines or of neglect.
      assert.doesNotMatch(await garden.evaluate(node=>node.shadowRoot.querySelector('.garden').textContent),/線|放置|手入れを/);
      assert.equal(await first.getAttribute('aria-pressed'),'true');assert.equal(await garden.locator('button[aria-pressed=true]').count(),1);
      // Night is the same garden, darker: the tab, the view and the choice are kept.
      await page.evaluate(()=>{window.__garden=document.querySelector('#vivia-garden')});
      await page.locator('[data-environment-choice=night]').click();
      await page.waitForFunction(()=>document.documentElement.dataset.appearance==='dark');
      assert.equal(await page.evaluate(()=>location.hash),'#garden');
      assert.ok(await page.evaluate(()=>window.__garden===document.querySelector('#vivia-garden')));
      assert.equal(await first.getAttribute('aria-pressed'),'true');
      await garden.locator('.garden-stage.laid[data-light=night]').waitFor();
      assert.notEqual((await paint()).middle,day.middle);
      await page.locator('[data-environment-choice=day]').click();
      await page.waitForFunction(()=>document.documentElement.dataset.appearance==='light');
      await first.click({force:true});assert.match(await note.textContent(),/^石を選ぶと/);
      // Full screen keeps the same scene.
      const full=garden.locator('.garden-full');
      await full.click();await page.waitForFunction(()=>!!document.fullscreenElement||!!document.querySelector('#vivia-garden').shadowRoot.querySelector('dialog[open]'));
      assert.equal(await page.evaluate(()=>window.__garden.shadowRoot.querySelectorAll('.garden-stones button').length),count);
      await page.evaluate(()=>window.__garden.shadowRoot.querySelector('.garden-full').click());
      await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#vivia-garden').shadowRoot.querySelector('dialog[open]'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_GARDEN '+JSON.stringify({width,stones:count,chosen:true,night:true,fullscreen:true}));
    }finally{await page.close()}
  }
  // 町 lights the pages opened in the last three days; a light names its page and leads to the source.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#town');await ready(page,entry('town'));
      const town=page.locator('#vivia-town'),lamps=town.locator('.town-lamps button'),card=town.locator('.town-card');
      await town.locator('.town-head p').waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.environment),'night');
      assert.match(await town.locator('.town-head p').textContent(),/^(\d+の部屋に灯り · この3日に、だれかが開いたページ|閲覧の記録を読めないため、灯りは描いていません)$/);
      assert.ok(await town.locator('.town-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      const colours=await page.evaluate(()=>{const c=document.querySelector('#vivia-town').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();
        for(let i=0;i<d.length;i+=4*997)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size});
      assert.ok(colours>20,'Town canvas is painted');
      const count=await lamps.count();
      if(count){
        await lamps.first().click({force:true});await card.waitFor();
        assert.match(await card.locator('span').textContent(),/開かれました · この3日で\d+回$/);
        assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
        assert.equal(await town.locator('button[aria-pressed=true]').count(),1);
        await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});
      }
      // The legend is behind the icon, and only the lights on the water move.
      const info=town.locator('.town-info'),legend=town.locator('.town-legend');
      assert.equal(await legend.isVisible(),false);
      await info.click();await legend.waitFor();assert.equal(await info.getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      assert.equal(await town.locator('.town-key').count(),0);
      const clock=async()=>Number(await town.locator('.town-water').getAttribute('data-clock'));
      const scene=()=>page.evaluate(()=>document.querySelector('#vivia-town').shadowRoot.querySelector('canvas').toDataURL().length);
      let moved=false,still=true;
      if(count){
        // The page starts with reduced motion: the water rests, moves when motion is allowed, and rests again.
        assert.equal(await clock(),0,'Reduced motion keeps the clouds still');
        await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(200);
        const before=await clock(),fixed=await scene();await page.waitForTimeout(700);
        const after=await clock();moved=after>before&&after-before<1.2;still=fixed===await scene();
        assert.ok(moved,'Water lights sway on the view clock');assert.ok(still,'Windows do not change');
        await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(200);
        assert.equal(await clock(),0,'Reduced motion puts the clouds back at rest');
      }
      const scrolls=await town.locator('.town-scroll').evaluate(node=>node.scrollWidth>node.clientWidth+1);
      assert.equal(scrolls,width<620,'Narrow view moves along the shore');
      // The water reports what a frame cost and how large it is drawn.
      const stageData=await town.locator('.town-stage').evaluate(node=>({cost:node.dataset.townCost,water:Number(node.dataset.townWater)}));
      assert.ok(stageData.water>0&&stageData.water<=1);if(count)assert.ok(Number(stageData.cost)>=0,'Water frame cost is measured');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_TOWN '+JSON.stringify({width,lamps:count,chosen:count>0,moved,still,scrolls,waterCost:stageData.cost,waterScale:stageData.water}));
    }finally{await page.close()}
  }
  // ホーム: a train is one sitting. Without motion it stands with its doors open; boarding lists its pages in the order written.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.addInitScript(()=>localStorage.setItem('vivia-reader:environment',JSON.stringify({environment:'night'})));
      await page.goto(base+'/#platform');await ready(page,entry('platform'));
      const view=page.locator('#vivia-platform'),stage=view.locator('#stage'),slip=view.locator('#slip'),ride=view.locator('#ride'),line=view.locator('#line');
      const data=name=>stage.getAttribute('data-platform-'+name);
      await slip.waitFor({state:'visible'});
      assert.equal(await data('picture'),'webgl','SwiftShader should draw the platform: '+await data('reason'));
      assert.equal(await data('state'),'standing');assert.equal(await data('scale'),'1');
      assert.ok(await view.locator('h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      assert.match(await line.innerText(),/^\d\d:\d\d　\d+月\d+日、/);
      for(const id of ['#pass','#info','#slip'])for(const side of await view.locator(id).evaluate(x=>{const r=x.getBoundingClientRect();return [r.width,r.height]}))assert.ok(side>=44,id);
      // the picture is not one flat colour
      const tones=await page.evaluate(async()=>{const c=document.querySelector('#vivia-platform').shadowRoot.querySelector('canvas');document.querySelector('#vivia-platform').advance(0);
        const o=document.createElement('canvas');o.width=64;o.height=32;const g=o.getContext('2d');g.drawImage(c,0,0,64,32);const d=g.getImageData(0,0,64,32).data,seen=new Set();
        for(let i=0;i<d.length;i+=4)seen.add((d[i]>>3)+','+(d[i+1]>>3)+','+(d[i+2]>>3));return seen.size});
      assert.ok(tones>12,'The platform is drawn: '+tones);
      // boarding: as many pages as the sitting, each a way back to the original
      const pages=Number(await data('pages'));assert.ok(pages>=1);
      await slip.click();assert.equal(await data('boarded'),'true');assert.equal(await slip.getAttribute('aria-expanded'),'true');
      assert.equal(await slip.isVisible(),false,'The slip does not show through the list');
      assert.equal(await ride.locator('li').count(),pages);
      assert.ok((await ride.locator('a').first().getAttribute('href')).startsWith('https://scrapbox.io/vivia/'));
      await page.screenshot({path:'review-diurnal/platform-ride-'+width+'.png'});
      await page.keyboard.press('Escape');assert.equal(await data('boarded'),'false');assert.equal(await ride.isVisible(),false);
      // つぎの電車へ: without motion the next train is simply there
      const train=await data('train');await view.locator('#pass').click();assert.notEqual(await data('train'),train);assert.equal(await data('state'),'standing');
      await view.locator('#info').click();assert.ok(await view.locator('#legend').isVisible());await page.keyboard.press('Escape');assert.equal(await view.locator('#legend').isVisible(),false);
      // with motion: the clock is stepped by hand, so that slow machines see the same train
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.waitForFunction(()=>document.querySelector('#vivia-platform').shadowRoot.querySelector('#stage').dataset.platformState!=='standing');
      // the longest train is the heaviest picture: the check does not depend on the hour it runs at
      const longest=await page.evaluate(()=>{const host=document.querySelector('#vivia-platform'),n=host.trains(),i=n.indexOf(Math.max(...n));host.arrive(i);return n[i]});
      assert.equal(Number(await data('pages')),longest);
      assert.equal(await slip.isVisible(),false);assert.match(await line.innerText(),/^つぎは \d\d:\d\d/);
      const step=async seconds=>page.evaluate(s=>document.querySelector('#vivia-platform').advance(s),seconds);
      for(let i=0;i<30&&await data('state')!=='standing';i++)await step(1);
      assert.equal(await data('state'),'standing');await step(3);await slip.waitFor({state:'visible'});
      // every moving frame was waited for, so its cost is known and no frame is left queued behind the screenshot
      const cost=Number(await data('cost')),scale=Number(await data('scale'));assert.ok(Number.isFinite(cost)&&cost>=0);assert.ok(scale>0&&scale<=1);
      await page.screenshot({path:'review-diurnal/platform-standing-'+width+'.png'});
      // a boarded train waits; getting off lets it leave and the next one is announced
      await slip.click();await step(60);assert.equal(await data('state'),'standing');
      await view.locator('#off').click();const before=await data('train');
      for(let i=0;i<60&&await data('train')===before;i++)await step(1);
      assert.notEqual(await data('train'),before);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_PLATFORM '+JSON.stringify({width,picture:'webgl',movingFrameMs:cost,stillScale:scale,pages,longest,boarded:true,waits:true,next:true}));
    }finally{await page.close()}
  }
  {
    const {page,errors}=await createPage(390);
    try{
      await page.addInitScript(()=>{
        localStorage.setItem('vivia-reader:environment',JSON.stringify({environment:'night'}));
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'?null:original.call(this,type,...args)};
      });
      await page.goto(base+'/#platform');await ready(page,entry('platform'));
      const view=page.locator('#vivia-platform'),stage=view.locator('#stage');
      await view.locator('#slip').waitFor({state:'visible'});
      assert.equal(await stage.getAttribute('data-platform-picture'),'none');
      await view.locator('#slip').click();assert.ok(await view.locator('#ride li').count()>=1);
      assert.deepEqual(errors,[]);
      console.log('READER_PLATFORM_FALLBACK '+JSON.stringify({picture:'none',readable:true}));
    }finally{await page.close()}
  }
  }// part:shell
  if(only('otherworld')){// part:otherworld
  // 沖合: the islands of the map lie off at the distance the time since each one's last page gives.
  // The reader comes to an island, chooses a room and goes out to its page, and looks back to an earlier day.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#offing');await ready(page,entry('offing'));
      const offing=page.locator('#vivia-offing'),stage=offing.locator('.offing-stage'),line=offing.locator('.offing-head p');
      await line.waitFor();
      const since='最後に書いてから \\d+(分|時間(\\d+分)?|日)。';
      assert.match(await line.textContent(),new RegExp('^(いちばん近いのは「[^」]+」。'+since+'|'+since+'|書いた記録がありません。)$'));
      assert.ok(await offing.locator('.offing-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      const settled=()=>page.waitForFunction(()=>document.querySelector('#vivia-offing').shadowRoot.querySelector('.offing-stage').dataset.settled==='true',null,{timeout:30000});
      await settled();
      const read=name=>stage.evaluate((node,key)=>Number(node.dataset[key]),name),text=name=>stage.evaluate((node,key)=>node.dataset[key]??'',name);
      const far=await read('far'),islands=await read('islands');
      assert.ok(far>=0&&far<=1);assert.equal(await read('shown'),far,'Reduced motion puts the islands where they stop');
      assert.ok(islands>=2,'There is more than one island');
      assert.equal(await read('clock'),0,'Reduced motion keeps the clouds still');
      // The towns are painted: some pixels are darker than any sky or cloud.
      const dark=await page.evaluate(()=>{const c=document.querySelector('#vivia-offing').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<105&&d[i+1]<125)n++;return n});
      assert.ok(dark>200,'The towns are drawn in the air');
      // By keyboard: to the next island, into a room, and the way out to the page.
      await stage.focus();await page.keyboard.press('ArrowRight');
      const to=await text('to');assert.ok(to,'An island is come to');
      assert.match(await line.textContent(),new RegExp('^「[^」]+」。'+since+'\\d+ページ。$'));
      const card=offing.locator('.offing-card');assert.equal(await card.isVisible(),false);
      await page.keyboard.press('Enter');
      assert.equal(await card.isVisible(),true);assert.ok(await text('room'));
      assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
      assert.equal(await card.locator('a').getAttribute('target'),'_blank');
      assert.ok(await card.locator('a').evaluate(node=>node.getBoundingClientRect().height>=44));
      assert.ok(await card.evaluate(node=>{const a=node.getBoundingClientRect(),b=node.parentNode.getBoundingClientRect();return a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom}),'The card stays inside the stage');
      await page.keyboard.press('Escape');assert.equal(await card.isVisible(),false);assert.equal(await text('to'),to);
      await page.keyboard.press('Escape');assert.equal(await text('to'),'');
      // The band of time: an earlier day has fewer islands or the same, and says which day it is.
      const slider=offing.locator('.offing-time input');
      assert.ok(await slider.evaluate(node=>node.getBoundingClientRect().height>=44));
      await slider.focus();await page.keyboard.press('Home');
      assert.ok(await text('day'));assert.ok(await read('islands')<=islands);
      assert.match(await line.textContent(),/^\d+月\d+日の終わり。/);
      await page.keyboard.press('End');assert.equal(await text('day'),'');assert.equal(await read('islands'),islands);
      // Played through: the reader starts it and stops it, and it never starts of itself.
      const player=offing.locator('.offing-play');
      assert.ok(await player.evaluate(node=>node.getBoundingClientRect().width>=44&&node.getBoundingClientRect().height>=44));
      assert.equal(await player.getAttribute('aria-pressed'),'false');assert.notEqual(await text('playing'),'true');
      await player.click();assert.equal(await player.getAttribute('aria-pressed'),'true');assert.ok(await text('day'),'playing from now begins at the first day');
      const first=await text('day');
      await page.waitForFunction(from=>document.querySelector('#vivia-offing').shadowRoot.querySelector('.offing-stage').dataset.day!==from,first,{timeout:30000});
      await player.click();assert.equal(await player.getAttribute('aria-pressed'),'false');
      const stopped=await text('day');await page.waitForTimeout(2200);assert.equal(await text('day'),stopped,'it stays where it was stopped');
      await slider.focus();await page.keyboard.press('End');assert.equal(await text('day'),'');
      await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(200);
      // The clock is read together with the page's own time, so that a slow machine is not
      // mistaken for a fast clock: the water moves, and never faster than time does.
      const tick=()=>page.evaluate(()=>[Number(document.querySelector('#vivia-offing').shadowRoot.querySelector('.offing-stage').dataset.clock),performance.now()/1000]);
      const [before,beforeAt]=await tick();
      await page.waitForFunction(from=>Number(document.querySelector('#vivia-offing').shadowRoot.querySelector('.offing-stage').dataset.clock)>from+.2,before,{timeout:20000});
      const [after,afterAt]=await tick(),moved=after>before&&after-before<=afterAt-beforeAt+.11;
      assert.ok(moved,'The clouds move on the view clock');// A page written minutes ago is still going off: each minute the view reads the time again and the nearest island is a little farther. So the island is held to where it is now, within what a minute or two can move it.
      assert.ok(Math.abs(await read('shown')-await read('far'))<=.012&&Math.abs(await read('far')-far)<=.03,'The islands stay where they stopped');
      // By hand: a drag looks round and comes to no island.
      const box=await stage.boundingBox();
      await page.mouse.move(box.x+box.width*.5,box.y+box.height*.2);await page.mouse.down();await page.mouse.move(box.x+box.width*.3,box.y+box.height*.2,{steps:4});await page.mouse.up();
      assert.equal(await text('to'),'','A drag does not choose an island');
      await page.emulateMedia({reducedMotion:'reduce'});await page.waitForTimeout(200);
      assert.equal(await read('clock'),0,'Reduced motion puts the clouds back at rest');
      const info=offing.locator('.offing-info'),legend=offing.locator('.offing-legend');
      assert.equal(await legend.isVisible(),false);await info.click();assert.equal(await legend.isVisible(),true);
      await page.keyboard.press('Escape');assert.equal(await legend.isVisible(),false);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_OFFING '+JSON.stringify({width,far,islands,to,dark:dark>200,moved}));
    }finally{await page.close()}
  }
  // 角: the reader walks a tangled alley by hand; at the lit wall a sentence said to someone may wait, and it is the way to its page.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#corner');await ready(page,entry('corner'));
      const view=page.locator('#vivia-corner'),stage=view.locator('#stage'),voice=view.locator('#voice'),next=view.locator('#next');
      const data=name=>stage.getAttribute('data-corner-'+name);
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.environment),'night');
      // Without motion the reader begins at the wall, and somebody is there.
      await page.waitForFunction(()=>document.querySelector('#vivia-corner').shadowRoot.querySelector('#stage').dataset.cornerMet==='voice');
      assert.ok(Number(await data('voices'))>=5);
      assert.ok(await view.locator('h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      const said=await view.locator('#said').textContent();
      assert.ok(said.length>=6&&said.length<=33,said);
      assert.match(await voice.getAttribute('href'),/^https:\/\/scrapbox\.io\//);
      assert.ok((await voice.textContent()).startsWith(said));
      const box=await voice.evaluate(x=>{const r=x.getBoundingClientRect(),s=x.getRootNode().querySelector('#stage').getBoundingClientRect();return {w:r.width,h:r.height,inside:r.left>=s.left&&r.right<=s.right&&r.top>=s.top&&r.bottom<=s.bottom}});
      assert.ok(box.w>=44&&box.h>=44&&box.inside,JSON.stringify(box));
      for(const id of ['#skip','#next','#info'])for(const side of await view.locator(id).evaluate(x=>{const r=x.getBoundingClientRect();return [r.width,r.height]}))assert.ok(side>=44,id);
      const tones=await page.evaluate(()=>{const c=document.querySelector('#vivia-corner').shadowRoot.querySelector('canvas'),o=document.createElement('canvas');o.width=64;o.height=40;
        const g=o.getContext('2d');g.drawImage(c,0,0,64,40);const d=g.getImageData(0,0,64,40).data,seen=new Set();for(let i=0;i<d.length;i+=4)seen.add((d[i]>>3)+','+(d[i+1]>>3)+','+(d[i+2]>>3));return seen.size});
      assert.ok(tones>24,'The alley is drawn: '+tones);
      // Another alley: a different sentence, still without motion.
      await next.click();
      await page.waitForFunction(before=>{const r=document.querySelector('#vivia-corner').shadowRoot;return r.querySelector('#stage').dataset.cornerMet==='voice'&&r.querySelector('#said').textContent!==before},said);
      // With motion the walk begins in the dark alley, moves only by the reader's hand, and ends at the wall.
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.reload();await ready(page,entry('corner'));
      await page.waitForFunction(()=>{const s=document.querySelector('#vivia-corner').shadowRoot.querySelector('#stage');return Number(s.dataset.cornerReady)>=Number(s.dataset.cornerCount)&&s.dataset.cornerFrame==='0'});
      assert.equal(await data('met'),'');assert.ok(await voice.isHidden());
      await page.waitForTimeout(400);assert.equal(await data('frame'),'0','Nothing moves while the reader stands');
      await stage.focus();await page.keyboard.press('ArrowUp');
      await page.waitForFunction(()=>Number(document.querySelector('#vivia-corner').shadowRoot.querySelector('#stage').dataset.cornerFrame)>3);
      const stepped=Number(await data('frame'));
      await page.keyboard.press('End');
      await page.waitForFunction(()=>['voice','nobody'].includes(document.querySelector('#vivia-corner').shadowRoot.querySelector('#stage').dataset.cornerMet),null,{timeout:20000});
      const met=await data('met');
      assert.equal(await voice.isVisible(),met==='voice');
      if(met==='nobody')assert.equal(await view.locator('#said').textContent(),'この路地では、だれにも会いませんでした。');
      await page.keyboard.press('Home');
      await page.waitForFunction(()=>document.querySelector('#vivia-corner').shadowRoot.querySelector('#stage').dataset.cornerFrame==='0');
      assert.ok(await voice.isHidden());
      assert.deepEqual(errors,[]);
      console.log('READER_CORNER '+JSON.stringify({width,set:await data('set'),voices:Number(await data('voices')),stepped,met,stillWithoutHand:true}));
    }finally{await page.close()}
  }
  // 塔 stands one tower for each word the library named; a room is lit for each later page that used the word.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#towers');await ready(page,entry('towers'));
      const view=page.locator('#vivia-towers'),say=view.locator('.towers-head p'),words=view.locator('.towers-words button'),card=view.locator('.towers-card');
      await say.waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.environment),'night');
      assert.match(await say.textContent(),/^(名づけた言葉は \d+。そのあと使われたのは \d+。|名づけた言葉は、まだ見つかっていません。)$/);
      assert.ok(await view.locator('.towers-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      const colours=await page.evaluate(()=>{const c=document.querySelector('#vivia-towers').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();
        for(let i=0;i<d.length;i+=4*997)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size});
      assert.ok(colours>20,'Tower canvas is painted');
      const count=await words.count(),cam=()=>view.locator('canvas').getAttribute('data-cam');
      let near=false;
      if(count){
        // Choosing a word shows its name and count only; choosing it again goes near and gives the sentence and the source.
        const rest=await cam(),first=words.first();
        await first.focus();await page.keyboard.press('Enter');await card.waitFor();
        assert.match(await card.locator('time').textContent(),/^\d+月\d+日に名づけた$/);
        assert.match(await card.locator('small').textContent(),/^そのあと(、この言葉を使ったページはない| \d+ ページがこの言葉を使った)。$/);
        // The pages can be opened from the first sheet, each in a new tab.
        assert.equal(await card.locator('p').count(),0);assert.ok(await card.locator('a').count()>=1);
        for(const target of await card.locator('a').evaluateAll(nodes=>nodes.map(node=>node.target+' '+node.rel)))assert.equal(target,'_blank noopener');
        assert.equal(await view.locator('.towers-words button[aria-pressed=true]').count(),1);
        assert.equal(await cam(),rest,'Choosing does not move the viewer');
        await page.keyboard.press('Enter');await card.locator('p').waitFor();
        near=await cam()!==rest;assert.ok(near,'Choosing again stands in front of the tower');
        for(const href of await card.locator('a').evaluateAll(nodes=>nodes.map(node=>node.href)))assert.match(href,/^https:\/\/scrapbox\.io\/vivia\//);
        // Esc steps back once, then lets the word go.
        await page.keyboard.press('Escape');await page.waitForFunction(rest=>document.querySelector('#vivia-towers').shadowRoot.querySelector('canvas').dataset.cam===rest,rest);
        assert.equal(await card.locator('p').count(),0);
        await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});
        assert.equal(await view.locator('.towers-words button[aria-pressed=true]').count(),0);
      }
      const info=view.locator('.towers-info'),legend=view.locator('.towers-legend');
      assert.equal(await legend.isVisible(),false);
      await info.click();await legend.waitFor();assert.equal(await info.getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_TOWERS '+JSON.stringify({width,words:count,chosen:count>0,near,legend:true}));
    }finally{await page.close()}
  }
  // 重 is a town where weight comes from being pointed at: a pointed-at page stands, a page that only points floats on a rope, the rest leave downwind.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#weight');await ready(page,entry('weight'));
      const view=page.locator('#vivia-weight'),say=view.locator('.weight-head p'),canvas=view.locator('canvas'),card=view.locator('.weight-card'),pages=view.locator('.weight-pages button');
      await say.waitFor();
      assert.match(await say.textContent(),/^(地に着いた \d+。繋がれている \d+。離れていく \d+。|まだ、家がありません。)$/);
      assert.ok(await view.locator('.weight-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      // The smoke page asks for reduced motion: the view opens on the standing place with nothing moving.
      const place=()=>canvas.getAttribute('data-place');
      await page.waitForFunction(()=>document.querySelector('#vivia-weight').shadowRoot.querySelector('canvas').dataset.place==='rest');
      const painted=()=>page.evaluate(()=>{const c=document.querySelector('#vivia-weight').shadowRoot.querySelector('canvas'),copy=document.createElement('canvas');copy.width=c.width;copy.height=c.height;
        const g=copy.getContext('2d');g.drawImage(c,0,0);const d=g.getImageData(0,0,copy.width,copy.height).data,seen=new Set();
        for(let i=0;i<d.length;i+=4*997)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size});
      const colours=await painted();
      assert.ok(colours>20,'Weight canvas is painted');
      assert.ok(Number(await canvas.getAttribute('data-triangles'))>1000);
      const count=await pages.count();
      if(count){
        // Choosing a page names it, says what the records hold and links to the source; Esc lets it go.
        await pages.first().focus();await page.keyboard.press('Enter');await card.waitFor();
        assert.match(await card.locator('p').textContent(),/^\d+ のページから指されています。/);
        assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
        assert.equal(await view.locator('.weight-pages button[aria-pressed=true]').count(),1);
        await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});
        assert.equal(await view.locator('.weight-pages button[aria-pressed=true]').count(),0);
      }
      // Where to stand is three small pictures of the view, at the lower left of the stage.
      const stands=view.locator('.weight-places button'),pressed=()=>view.locator('.weight-places button[aria-pressed=true]').getAttribute('data-place');
      assert.equal(await stands.count(),3);assert.equal(await view.locator('.weight-down').count(),0);
      for(const b of await stands.all()){const box=await b.boundingBox();assert.ok(box.width>=44&&box.height>=44);assert.match(await b.evaluate(n=>n.style.backgroundImage),/^url\("data:image\/jpeg/)}
      const stageBox=await view.locator('.weight-stage').boundingBox(),placesBox=await view.locator('.weight-places').boundingBox();
      assert.ok(placesBox.y+placesBox.height>stageBox.y+stageBox.height-40&&placesBox.x<stageBox.x+40,'The standing places are at the lower left');
      await stands.nth(1).click();assert.equal(await place(),'street');assert.equal(await pressed(),'street');
      assert.ok(await painted()>20,'The street view is painted');
      await stands.nth(2).click();assert.equal(await place(),'lee');assert.ok(await painted()>20,'The view from downwind is painted');
      await stands.nth(0).click();assert.equal(await place(),'rest');
      const eye=()=>canvas.getAttribute('data-eye');
      const whole=await eye();
      if(count){
        // Pressing a page goes to it; its rope is a way up; the air pressed twice is the whole view again.
        await pages.first().focus();await page.keyboard.press('Enter');await card.waitFor();
        assert.equal(await place(),'free');assert.notEqual(await eye(),whole);assert.equal(await view.locator('.weight-places button[aria-pressed=true]').count(),0);
        const beside=await eye(),way=card.locator('.weight-along');
        if(await way.count()){
          const title=await card.locator('b').textContent();
          await way.click();await page.waitForFunction(t=>document.querySelector('#vivia-weight').shadowRoot.querySelector('.weight-card b')?.textContent!==t,title);
          assert.match(await card.locator('p').textContent(),/繋がれています/);assert.notEqual(await eye(),beside);
          await card.locator('.weight-along').click();await page.waitForFunction(t=>document.querySelector('#vivia-weight').shadowRoot.querySelector('.weight-card b')?.textContent===t,title);
        }
        // The keys look round and come nearer.
        await page.keyboard.press('Escape');await view.locator('.weight-stage').focus();
        const before=await eye();await page.keyboard.press('ArrowLeft');const turned=await eye();assert.notEqual(turned,before);
        await page.keyboard.press('+');await page.waitForFunction(e=>document.querySelector('#vivia-weight').shadowRoot.querySelector('canvas').dataset.eye!==e,turned);
        await page.keyboard.press('Home');assert.equal(await place(),'rest');assert.equal(await eye(),whole);
      }
      // Dragging looks round; the wheel comes nearer; neither leaves a house chosen.
      if(width>=620){
        await page.mouse.move(stageBox.x+stageBox.width*.5,stageBox.y+stageBox.height*.3);await page.mouse.down();
        await page.mouse.move(stageBox.x+stageBox.width*.5+90,stageBox.y+stageBox.height*.3+10,{steps:4});await page.mouse.up();
        await page.waitForFunction(e=>document.querySelector('#vivia-weight').shadowRoot.querySelector('canvas').dataset.eye!==e,whole);
        assert.equal(await place(),'free');const round=await eye();
        await page.mouse.wheel(0,-240);await page.waitForFunction(e=>document.querySelector('#vivia-weight').shadowRoot.querySelector('canvas').dataset.eye!==e,round);
        assert.equal(await card.isVisible(),false);
        await stands.nth(0).click();assert.equal(await place(),'rest');
      }
      const info=view.locator('.weight-info'),legend=view.locator('.weight-legend');
      assert.equal(await legend.isVisible(),false);
      await info.click();await legend.waitFor();assert.equal(await info.getAttribute('aria-expanded'),'true');
      assert.match(await legend.textContent(),/残り \d+ 本/);
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_WEIGHT '+JSON.stringify({width,colours,listed:count,chosen:count>0,places:3,went:count>0,round:width>=620,legend:true}));
    }finally{await page.close()}
  }
  // 増 stands one tower for each word the library keeps using without naming it. A floor is a page; a window leads to another word of that page.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#sprawl');await ready(page,entry('sprawl'));
      const view=page.locator('#vivia-sprawl'),say=view.locator('.sprawl-head p'),words=view.locator('.sprawl-words button'),card=view.locator('.sprawl-card'),through=view.locator('.sprawl-window');
      await say.waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.environment),'day');
      assert.match(await say.textContent(),/^(名づけないまま増えた言葉 \d+。|名づけないまま増えた言葉は、まだありません。)$/);
      assert.ok(await view.locator('.sprawl-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      const colours=await page.evaluate(()=>{const c=document.querySelector('#vivia-sprawl').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();
        for(let i=0;i<d.length;i+=4*997)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size});
      assert.ok(colours>20,'Sprawl canvas is painted');
      const count=await words.count(),canvas=view.locator('canvas'),cam=()=>canvas.getAttribute('data-cam');
      const ms=Number(await canvas.getAttribute('data-ms'));
      let near=false,entered=false;
      if(count){
        // Choosing a word goes above its tower and says how many pages have it; choosing it again stands before a floor.
        const rest=await cam(),first=words.first();
        await first.focus();await page.keyboard.press('Enter');await card.waitFor();
        assert.match(await card.locator('small').textContent(),/^\d+ ページに出てきます。この題のページはありません。$/);
        assert.equal(await card.locator('a').count(),0);assert.equal(await view.locator('.sprawl-words button[aria-pressed=true]').count(),1);
        const above=await cam();assert.notEqual(above,rest,'Choosing goes to the tower');
        // The copy icon hands the word and its pages to the reader's clipboard; the Reader sends nothing. A refused clipboard shows the same words.
        const copy=card.locator('.sprawl-copy'),term=(await card.locator('b').textContent()).slice(1,-1);
        assert.equal(await copy.evaluate(node=>{const b=node.getBoundingClientRect();return b.width>=44&&b.height>=44}),true);
        await page.evaluate(()=>{window.__copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text}}})});
        await copy.click();await card.locator('.sprawl-copied').waitFor();
        assert.equal(await card.locator('.sprawl-copied').textContent(),'コピーしました。ChatGPT に貼ってください。');
        const prompt=await page.evaluate(()=>window.__copied);
        assert.ok(prompt.startsWith('次の '+(await card.locator('small').textContent()).match(/^\d+/)[0]+' ページは、')&&prompt.includes('「'+term+'」という語そのままは名前にしないでください。')&&prompt.includes('https://scrapbox.io/vivia/'));
        await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})});
        await copy.click();await card.locator('textarea').waitFor();
        assert.equal(await card.locator('textarea').inputValue(),prompt,'A refused clipboard still gives the same words');
        assert.equal(await cam(),above,'Copying moves nothing');
        await first.focus();
        await page.keyboard.press('Enter');
        near=await card.locator('a').count()===1;
        if(near){
          assert.notEqual(await cam(),above);
          assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
          // Through the window: another valley, one step deeper, and the head says so. Esc comes back out.
          assert.match(await through.textContent(),/^窓へ。「.+」の塔が見えます。$/);
          await through.evaluate(node=>node.click());
          await page.waitForFunction(()=>document.querySelector('#vivia-sprawl').shadowRoot.querySelector('canvas').dataset.depth==='1');
          assert.match(await say.textContent(),/ 窓を 1 回くぐりました。$/);assert.equal(await card.isVisible(),false);
          entered=true;
          await view.locator('.sprawl-stage').focus();await page.keyboard.press('Escape');
          await page.waitForFunction(()=>document.querySelector('#vivia-sprawl').shadowRoot.querySelector('canvas').dataset.depth==='0');
          assert.equal(await cam(),rest);
        }else{
          await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});assert.equal(await cam(),rest);
        }
        assert.equal(await view.locator('.sprawl-words button[aria-pressed=true]').count(),0);
      }
      const info=view.locator('.sprawl-info'),legend=view.locator('.sprawl-legend');
      assert.equal(await legend.isVisible(),false);
      await info.click();await legend.waitFor();assert.equal(await info.getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_SPRAWL '+JSON.stringify({width,words:count,near,entered,legend:true,paintMs:ms}));
    }finally{await page.close()}
  }
  }// part:otherworld
  if(only('depths')){// part:depths
  // 断面 cuts the ground open: a shaft is a word, a box is a page. Far, a shaft leads near; near, a box names its page.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#section');await ready(page,entry('section'));
      const view=page.locator('#vivia-section'),say=view.locator('.section-head p'),stage=view.locator('.section-stage'),card=view.locator('.section-card'),back=view.locator('.section-back');
      await say.waitFor();await view.locator('.section-marks button[data-word]').first().waitFor({state:'attached'});
      assert.match(await say.textContent(),/^いまも使っている言葉 \d+ · 書くものは替わっても、替わらずに使っている言葉$/);
      assert.ok(await view.locator('.section-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      // Reduced motion: the view opens on the whole section, with the newest box already in its place.
      assert.equal(await stage.getAttribute('data-view'),'far');assert.equal(await back.isVisible(),false);
      const colours=await page.evaluate(()=>{const c=document.querySelector('#vivia-section').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,seen=new Set();
        for(let i=0;i<d.length;i+=4*97)seen.add(d[i]>>3<<10|d[i+1]>>3<<5|d[i+2]>>3);return seen.size});
      assert.ok(colours>20,'Section canvas is painted');
      const shafts=await view.locator('.section-marks button[data-word]').count();assert.ok(shafts>0);
      await view.locator('.section-marks button[data-word]').first().evaluate(node=>node.click());
      await view.locator('.section-marks button[data-page]').first().waitFor({state:'attached'});
      assert.equal(await stage.getAttribute('data-view'),'near');assert.equal(await back.isVisible(),true);
      assert.match(await say.textContent(),/^.+ · \d+日使った言葉 · \d+ページ$/);
      const boxes=await view.locator('.section-marks button[data-page]').count();assert.ok(boxes>0);
      await view.locator('.section-marks button[data-page]').first().evaluate(node=>node.click());
      await card.waitFor({state:'visible'});
      assert.equal(await view.locator('button[aria-pressed=true]').count(),1);
      assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
      const fits=await card.evaluate(node=>{const a=node.getBoundingClientRect(),b=node.parentElement.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1});
      assert.ok(fits,'Section card stays inside the stage');
      await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});
      const info=view.locator('.section-info'),legend=view.locator('.section-legend');
      await info.click();await legend.waitFor({state:'visible'});assert.equal(await legend.locator('dt').count(),7);
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      await back.click();await view.locator('.section-marks button[data-word]').first().waitFor({state:'attached'});
      assert.equal(await stage.getAttribute('data-view'),'far');
      // With motion allowed the view moves between far and near, and comes to rest.
      await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForTimeout(100);
      await view.locator('.section-marks button[data-word]').first().evaluate(node=>node.click());
      await page.waitForTimeout(300);const moving=await stage.getAttribute('data-view');
      await view.locator('.section-marks button[data-page]').first().waitFor({state:'attached',timeout:8000});
      const rested=await stage.getAttribute('data-view');assert.equal(rested,'near');
      await page.emulateMedia({reducedMotion:'reduce'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_SECTION '+JSON.stringify({width,shafts,boxes,moving,rested}));
    }finally{await page.close()}
  }
  // 壁 is every page as a slab; the lamp's circle is one minute of reading and moves to the slab that is chosen.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#wall');await ready(page,entry('wall'));
      const view=page.locator('#vivia-wall'),say=view.locator('.wall-head p'),stage=view.locator('.wall-stage'),card=view.locator('.wall-card'),step=view.locator('.wall-step'),info=view.locator('.wall-info'),legend=view.locator('.wall-legend');
      await say.waitFor();await card.waitFor();
      assert.match(await say.textContent(),/^灯りの輪は、一分で読めるぶん。壁は、その [\d,]+ 倍。$/);
      assert.ok(await view.locator('.wall-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      assert.equal(await stage.getAttribute('data-mode'),'webgl2');
      assert.ok((await stage.screenshot()).length>20000,'Wall is painted');
      const pages=await view.locator('.wall-list button').count();assert.ok(pages>100);
      // The page starts with reduced motion: the view rests far from the wall.
      const t=async()=>Number(await stage.getAttribute('data-t'));
      assert.equal(await t(),1);assert.equal(await step.getAttribute('aria-label'),'灯りへ近づく');
      const first=await stage.getAttribute('data-lamp');
      assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
      // Choosing a page moves the lamp there; the card names it and says how long it reads.
      await view.locator('.wall-list button[aria-pressed=false]').first().evaluate(node=>node.click());
      const second=await stage.getAttribute('data-lamp');assert.notEqual(second,first);
      assert.equal(await view.locator('.wall-list button[aria-pressed=true]').count(),1);
      assert.match(await card.locator('span').first().textContent(),/^(読み通すのに (\d+時間)?(\d+分)?|一分かからずに読めます)$/);
      // The stage is the control: a press on the wall chooses the slab under it.
      const box=await stage.boundingBox();await page.mouse.click(box.x+box.width*.3,box.y+box.height*.3);
      assert.match(await stage.getAttribute('data-lamp'),/^[a-f0-9]{24}$/);
      // With motion allowed, the step control walks toward the lamp and back.
      await page.emulateMedia({reducedMotion:'no-preference'});
      await step.click();await page.waitForFunction(()=>document.querySelector('#vivia-wall').shadowRoot.querySelector('.wall-stage').dataset.t==='0.000',null,{timeout:20000});
      assert.equal(await step.getAttribute('aria-label'),'壁から離れる');
      await page.emulateMedia({reducedMotion:'reduce'});await step.click();assert.equal(await t(),1);
      assert.equal(await legend.isVisible(),false);
      await info.click();await legend.waitFor();assert.equal(await info.getAttribute('aria-expanded'),'true');assert.equal(await card.isVisible(),false);
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_WALL '+JSON.stringify({width,pages,moved:second!==first,stepped:true,legend:true}));
    }finally{await page.close()}
  }
  // 船 flies one ship for each page mended on a later day; a plank is a line and a pale plank is a later line.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#airships');await ready(page,entry('airships'));
      const view=page.locator('#vivia-ships'),say=view.locator('.ships-head p'),ships=view.locator('.ships-list button'),card=view.locator('.ships-card'),canvas=view.locator('canvas');
      await say.waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.environment),'day');
      assert.match(await say.textContent(),/^(\d+隻の船。あとの日に張り替えた板は \d+枚。|あとの日に直したページは、まだありません。)/);
      assert.ok(await view.locator('.ships-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      await page.waitForFunction(()=>Number(document.querySelector('#vivia-ships').shadowRoot.querySelector('canvas').dataset.frame)>0);
      const colours=()=>page.evaluate(()=>{const c=document.querySelector('#vivia-ships').shadowRoot.querySelector('canvas'),gl=c.getContext('webgl2'),d=new Uint8Array(c.width*c.height*4),seen=new Set();
        gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,d);for(let i=0;i<d.length;i+=4*997)seen.add(d[i]+','+d[i+1]+','+d[i+2]);return seen.size});
      assert.ok(await colours()>40,'Ship canvas is painted');
      const count=await ships.count(),cam=()=>canvas.getAttribute('data-cam');
      let beside=false;
      if(count){
        // Choosing a ship stands the viewer beside it and gives its day, its planks and the source.
        const rest=await cam(),first=ships.first();
        await first.focus();await page.keyboard.press('Enter');await card.waitFor();
        assert.match(await card.locator('time').textContent(),/^\d+月\d+日に組んだ船$/);
        assert.match(await card.locator('p').textContent(),/^板 \d+枚のうち \d+枚を、あとの日に張り替えた。/);
        assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
        assert.equal(await view.locator('.ships-list button[aria-pressed=true]').count(),1);
        beside=await cam()!==rest;assert.ok(beside,'Choosing stands beside the ship');
        assert.ok(await colours()>40,'The chosen ship is painted');
        // The copy icon hands the whole page, its later lines marked, to the reader's clipboard; the Reader sends nothing. A refused clipboard shows the same text.
        const copy=card.locator('.ships-copy'),title=await card.locator('b').textContent(),beside0=await cam();
        assert.equal(await copy.evaluate(node=>{const b=node.getBoundingClientRect();return b.width>=44&&b.height>=44}),true);
        await page.evaluate(()=>{window.__copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text}}})});
        await copy.click();await card.locator('.ships-copied').waitFor();
        assert.equal(await card.locator('.ships-copied').textContent(),'コピーしました。ChatGPT に貼ってください。');
        const prompt=await page.evaluate(()=>window.__copied),planks=(await card.locator('p').first().textContent()).match(/のうち (\d+)枚/)[1];
        assert.ok(prompt.startsWith('次は、一人の書き手が書いた一ページです。題は「'+title+'」。')&&prompt.includes(' 行のうち '+planks+' 行に、あとの日の手が入っています')&&prompt.includes('https://scrapbox.io/vivia/')&&/\n(直|足)[^\n]*｜/.test(prompt));
        await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})});
        await copy.click();await card.locator('textarea').waitFor();
        assert.equal(await card.locator('textarea').inputValue(),prompt,'A refused clipboard still gives the same text');
        assert.equal(await cam(),beside0,'Copying moves nothing');
        assert.equal(await card.evaluate(node=>{const s=node.closest('.ships-stage').getBoundingClientRect(),c=node.getBoundingClientRect();return c.top>=s.top-1&&c.bottom<=s.bottom+1}),true,'The sheet stays on the stage');
        await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});
        assert.equal(await cam(),rest);assert.equal(await view.locator('.ships-list button[aria-pressed=true]').count(),0);
      }
      const info=view.locator('.ships-info'),legend=view.locator('.ships-legend');
      assert.equal(await legend.isVisible(),false);
      await info.click();await legend.waitFor();assert.equal(await info.getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');await legend.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_AIRSHIPS '+JSON.stringify({width,ships:count,chosen:count>0,beside,legend:true}));
    }finally{await page.close()}
  }
  // 梢 puts the words nobody has written yet at the tips of bare branches; looking up, a word's sky is as crowded as the pages that point at it.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#branches');await ready(page,entry('branches'));
      const view=page.locator('#vivia-branches'),say=view.locator('.branches-head p'),tag=view.locator('.branches-tag').first(),stage=view.locator('.branches-stage');
      await say.waitFor();
      const total=await view.locator('.branches-list button[data-word]').count();assert.ok(total>0);
      assert.match(await say.textContent(),width<620?new RegExp('^まだ書かれていない言葉 '+total+'$'):new RegExp('^'+total+'の言葉が、枝先でまだ書かれていません$'));
      assert.ok(await view.locator('.branches-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      assert.equal(await tag.isVisible(),false,'Nothing is chosen on arrival');
      const ink=()=>page.evaluate(()=>{const c=document.querySelector('#vivia-branches').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=16)if(d[i]+d[i+1]+d[i+2]<420)n++;return n});
      const groveInk=await ink();assert.ok(groveInk>200,'The grove is drawn');
      // the word most pages point at, then the sky it would fill
      await view.locator('.branches-list button[data-word="0"]').evaluate(node=>node.click());
      await tag.waitFor({state:'visible'});
      const pages=Number((await tag.textContent()).match(/(\d+)ページが指しています/)[1]);assert.ok(pages>=1);
      await tag.click();
      await view.locator('.branches-word').waitFor({state:'visible'});
      assert.match(await say.textContent(),pages>1?new RegExp('^'+pages+'ページの枝先が、この空を囲んでいます$'):/^1ページの枝先が、この空に届いています$/);
      assert.equal(await view.locator('.branches-list button[data-limb]').count(),pages);
      await page.waitForTimeout(1500);const crowded=await ink();
      await view.locator('.branches-list button[data-limb="0"]').evaluate(node=>node.click());
      const leaf=view.locator('a.branches-tag');await leaf.waitFor({state:'visible'});
      assert.match(await leaf.getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
      await page.keyboard.press('Escape');await page.keyboard.press('Escape');
      await view.locator('.branches-word').waitFor({state:'hidden'});
      // a word one page points at has a wide sky
      await page.waitForTimeout(1500);
      await view.locator('.branches-list button[data-word="'+(total-1)+'"]').evaluate(node=>node.click());
      await tag.waitFor({state:'visible'});
      const few=Number((await tag.textContent()).match(/(\d+)ページが指しています/)[1]);
      await tag.click();await view.locator('.branches-word').waitFor({state:'visible'});await page.waitForTimeout(1500);
      const open=await ink();
      if(few<pages)assert.ok(open<crowded*.7,'Fewer pages leave a wider sky: '+open+' against '+crowded);
      await page.keyboard.press('Escape');await view.locator('.branches-word').waitFor({state:'hidden'});await page.waitForTimeout(1500);
      // a press that moves across the tips chooses as it goes and does not look up on release
      await page.keyboard.press('Escape');
      const box=await stage.boundingBox();
      await page.mouse.move(box.x+box.width*.3,box.y+box.height*.25);await page.mouse.down();
      for(let i=1;i<=12;i++)await page.mouse.move(box.x+box.width*(.3+.03*i),box.y+box.height*.25);
      await page.mouse.up();
      await tag.waitFor({state:'visible'});assert.equal(await view.locator('.branches-word').isVisible(),false);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_BRANCHES '+JSON.stringify({width,words:total,pages,few,ink:{grove:groveInk,crowded,open}}));
    }finally{await page.close()}
  }
  }// part:depths
  if(only('cities')){// part:cities
  // 街 shows one cluster of linked pages at a time as a city of cut paper; the shape of the links is the shape of the city.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#cities');await ready(page,entry('cities'));
      const view=page.locator('#vivia-cities'),say=view.locator('.cities-head p'),stage=view.locator('.cities-stage');
      await stage.locator('canvas[data-painted]').waitFor({state:'attached'});
      assert.ok(await view.locator('.cities-head h2').evaluate(node=>node.getBoundingClientRect().width<=1));
      const ink=()=>page.evaluate(()=>{const c=document.querySelector('#vivia-cities').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=16)if(d[i]+d[i+1]+d[i+2]<560)n++;return n});
      const kinds=new Set(),said=new Set();let paper=0,pressed=0,folded=false,opened=false,carried=0;
      for(let i=0;i<70&&kinds.size<7;i++){
        const kind=await stage.getAttribute('data-kind');
        if(!kinds.has(kind)){
          kinds.add(kind);said.add(await say.textContent());
          if(kind==='plain')pressed=await view.locator('.cities-pages button').count();else paper=Math.max(paper,await ink());
          if(kind==='vast'){
            const before=await stage.getAttribute('data-stop');
            await view.locator('.cities-turn').click();await page.waitForTimeout(150);
            folded=await stage.locator('canvas').evaluate(node=>!!node.dataset.painted)&&before===await stage.getAttribute('data-stop');
          }
          if(!opened&&kind!=='plain'&&await view.locator('.cities-pages button').count()){
            await view.locator('.cities-pages button').first().evaluate(node=>{node.focus();node.click()});
            await view.locator('.cities-card').waitFor({state:'visible'});
            await page.keyboard.press('Escape');await view.locator('.cities-card').waitFor({state:'hidden'});opened=true;
          }
          // The copy icon in the head hands the city to the reader's clipboard; the Reader sends nothing. On the plain there is none.
          // A refused clipboard shows the same text. Copying moves nothing.
          const copy=view.locator('.cities-copy');
          if(kind==='plain')assert.equal(await copy.isVisible(),false);
          else if(!carried){
            assert.equal(await copy.evaluate(node=>{const b=node.getBoundingClientRect();return b.width>=44&&b.height>=44}),true);
            const line=await say.textContent(),stop=await stage.getAttribute('data-stop'),inked=await ink();
            await page.evaluate(()=>{window.__copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text}}})});
            await copy.click();await page.waitForFunction(()=>window.__copied);
            await view.locator('.cities-head p',{hasText:'コピーしました。ChatGPT に貼ってください。'}).waitFor();
            const prompt=await page.evaluate(()=>window.__copied);
            assert.ok(/^次の \d+ ページは、一人の書き手が別々の日に書いたものです。/.test(prompt)&&prompt.includes('ここではこのまとまりを「街」と呼びます。')&&prompt.includes('https://scrapbox.io/vivia/')&&prompt.includes('に欠けている一ページを、一つだけ選んでください。'));
            await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})});
            await copy.click();await view.locator('.cities-hand textarea').waitFor();
            assert.equal(await view.locator('.cities-hand textarea').inputValue(),prompt,'A refused clipboard still gives the same text');
            await page.keyboard.press('Escape');await view.locator('.cities-hand').waitFor({state:'hidden'});
            assert.equal(await say.textContent(),line);assert.equal(await stage.getAttribute('data-stop'),stop);assert.equal(await ink(),inked,'Copying moves nothing');
            carried=prompt.length;
          }
        }
        // This click has timed out on the checking machine now and then, never here. Before failing, record
        // whether the page still answers and what stands under the button, so the next one can be explained.
        await view.locator('.cities-next').click().catch(async error=>{
          const state=await Promise.race([
            page.evaluate(()=>{const root=document.querySelector('#vivia-cities').shadowRoot,stage=root.querySelector('.cities-stage'),b=root.querySelector('.cities-next').getBoundingClientRect(),
              under=root.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2);
              return {kind:stage.dataset.kind,stop:stage.dataset.stop,under:under?.className??null,visible:document.visibilityState,focus:document.hasFocus(),fullscreen:!!document.fullscreenElement}}),
            new Promise(resolve=>setTimeout(()=>resolve('the page did not answer within 5 seconds'),5000))]).catch(reason=>'the page could not be asked: '+reason.message);
          console.log('CITIES_NEXT_STUCK '+JSON.stringify({step:i,kinds:[...kinds],state}));
          throw error;
        });
        await page.waitForTimeout(40);
      }
      // leaving is at the two edges of the stage, at mid height; the way back is there once a place is behind
      const edge=async name=>view.locator('.cities-'+name).evaluate((node,left)=>{const b=node.getBoundingClientRect(),s=node.closest('.cities-stage').getBoundingClientRect();return {side:left?b.left-s.left:s.right-b.right,mid:Math.abs((b.top+b.bottom)/2-(s.top+s.bottom)/2),size:Math.min(b.width,b.height)}},name==='prev');
      for(const name of ['prev','next']){const e=await edge(name);assert.ok(e.side>=0&&e.side<=16&&e.mid<=2&&e.size>=44,name+' '+JSON.stringify(e))}
      const here=await stage.getAttribute('data-stop');
      await view.locator('.cities-prev').click();await page.waitForTimeout(40);
      const behind=await stage.getAttribute('data-stop');assert.notEqual(behind,here);
      await page.keyboard.press('ArrowRight');await page.waitForTimeout(40);
      assert.equal(await stage.getAttribute('data-stop'),here);
      assert.equal(await view.locator('.cities-go').count(),0);
      assert.ok(kinds.has('plain')&&kinds.size>=3,'cities and the plain between them are reached');
      assert.equal(said.size,kinds.size);assert.ok(paper>0&&pressed>0&&opened&&carried>1000);
      if(kinds.has('vast'))assert.ok(folded);
      await view.locator('.cities-info').click();await view.locator('.cities-legend').waitFor({state:'visible'});
      await page.keyboard.press('Escape');await view.locator('.cities-legend').waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_CITIES '+JSON.stringify({width,kinds:[...kinds],paper,pressed,folded,carried}));
    }finally{await page.close()}
  }
  }// part:cities
  if(only('maps')){// part:maps
  // 継目 receives passages opened both before its first mount and while it is suspended.
  for(const width of widths([390,1440])){
    const {page,errors,requests}=await createPage(width);
    try{
      await page.goto(base+'/#shidoku');await ready(page,entry('shidoku'));
      const quote=page.locator('#shidoku .sheet:not([inert]) .quote');
      const passages=[];
      const openPassage=async()=>{
        await quote.click();
        assert.equal(await quote.getAttribute('aria-expanded'),'true');
        passages.push((await quote.locator('.quote-line').allTextContents()).join('\n'));
      };
      const view=page.locator('#seams'),own=view.locator('[data-mode="self"]');
      const readSeams=async()=>{
        // 継目 is a screen of 都市 by day; 試読 may stand in another pack, so the address is used.
        await page.evaluate(()=>{location.hash='seams'});await ready(page,entry('seams'));
        assert.equal(await own.getAttribute('aria-pressed'),'true');
        assert.equal(await view.locator('.seam-piece').count(),passages.length);
        assert.equal(await view.locator('.seam-joint').count(),passages.length-1);
        assert.deepEqual(await view.locator('.seam-text').allTextContents(),passages);
      };
      await openPassage();
      assert.ok(!requests.includes('/seams.js'),'Recording an open passage must not load the scene');
      await readSeams();
      await page.locator('#link-shidoku').click();await ready(page,entry('shidoku'));
      await page.locator('#shidoku #next').click();
      await page.locator('#shidoku .sheet:not([inert]) .quote[aria-expanded=false]').waitFor();
      await openPassage();
      await readSeams();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.reload();await ready(page,entry('seams'));
      assert.equal(await own.getAttribute('aria-pressed'),'true','A reload keeps the personal order on this device');
      assert.equal(await view.locator('.seam-piece').count(),passages.length);
      assert.deepEqual(await view.locator('.seam-text').allTextContents(),passages);
      assert.equal(await view.locator('.carry').count(),1);
      await view.locator('#erase').click();await view.locator('dialog .cta').click();
      assert.equal(await view.locator('.seam-piece').count(),0);
      await page.reload();await ready(page,entry('seams'));
      assert.equal(await own.getAttribute('aria-pressed'),'false','An erased order stays erased');
      assert.deepEqual(errors,[]);
      console.log('READER_SEAMS '+JSON.stringify({width,passages:passages.length,orderRetained:true,keptOnReload:true,erasedStaysErased:true}));
    }finally{await page.close()}
  }
  // 銀河 shows every page and link on the day chosen; a star is reached by search, the past by the slider.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#galaxy');await ready(page,entry('galaxy'));
      const galaxy=page.locator('#vivia-galaxy'),total=galaxy.locator('.galaxy-head p'),detail=galaxy.locator('.galaxy-detail'),slider=galaxy.locator('input[type=range]');
      await galaxy.locator('canvas').waitFor();
      const count=async()=>Number((await total.textContent()).match(/星 (\d+)/)[1]);
      // The search opens from its icon; every control on the field is an icon with an accessible name.
      const input=galaxy.locator('input[type=search]'),seek=galaxy.locator('.galaxy-find button');
      const find=async text=>{if(!(await input.isVisible()))await seek.click();await input.fill(text)};
      assert.equal(await seek.getAttribute('aria-label'),'ページ名で検索');assert.equal(await input.isVisible(),false);
      for(const control of await galaxy.locator('.galaxy-stage .galaxy-icon').all())assert.ok(await control.getAttribute('aria-label'),'An icon has a name');
      const latest=await count(),days=Number(await slider.getAttribute('max'))+1;
      assert.ok(latest>0&&days>1);
      // The field is painted: it holds more than its ground colour.
      await page.waitForFunction(()=>{const c=document.querySelector('#vivia-galaxy').shadowRoot.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        for(let i=0;i<d.length;i+=4)if(d[i]>200)return true;return false});
      await slider.fill('0');
      const first=await count();assert.ok(first>0&&first<latest,'The first day holds fewer stars');
      // A star is found by its title on the day shown, and its links are offered as buttons.
      const centre=(await galaxy.locator('.galaxy-chronicle ol > li').count())>0;assert.ok(centre,'The chronicle lists days');
      await slider.fill(String(days-1));
      await find('a');assert.equal(await seek.getAttribute('aria-expanded'),'true');await galaxy.locator('.galaxy-results button').first().click();
      assert.ok((await detail.locator('h3 a').getAttribute('href')));assert.match(await detail.locator('small').textContent(),/現れた日/);
      // 星座: standing on the chosen star sets the same stars by links from it; 銀河に戻る leaves it.
      const bar=galaxy.locator('.galaxy-view');assert.equal(await bar.isVisible(),false);
      await detail.locator('button',{hasText:'この星から見る'}).click();
      assert.match(await bar.locator('p').textContent(),/から見た星座　届く星 \d+/);
      assert.equal(await detail.locator('button',{hasText:'この星から見る'}).count(),0,'The observer is not offered itself');
      // 星座 leans too, and the angle is carried back to the galaxy.
      const dial=galaxy.locator('.galaxy-dial'),angle=async()=>Number(await dial.getAttribute('aria-valuenow'));
      assert.equal(await dial.isVisible(),true,'The dial stays in 星座');await dial.focus();await page.keyboard.press('ArrowUp');assert.equal(await angle(),70);
      await bar.locator('button').click();assert.equal(await bar.isVisible(),false);assert.equal(await angle(),70,'The tilt is kept between 星座 and the galaxy');
      await dial.focus();await page.keyboard.press('ArrowDown');
      // The chosen star's words lie on the field as a sheet on a wide page, so the field keeps the whole width.
      if((await page.viewportSize()).width>700){
        const [sheet,field]=await Promise.all([detail.boundingBox(),galaxy.locator('canvas').boundingBox()]);
        assert.ok(sheet.x>=field.x&&sheet.x+sheet.width<=field.x+field.width&&sheet.y>=field.y,'The sheet lies on the field');
      }
      // 奥行き: the field can be tilted further and set upright; upright, it cannot be raised more.
      assert.equal(await dial.getAttribute('role'),'slider');assert.equal(await angle(),55);
      await dial.focus();for(let i=0;i<6;i++)await page.keyboard.press('ArrowUp');
      assert.equal(await angle(),85,'The tilt stops at its limit, nearly edge-on');assert.equal(await dial.getAttribute('aria-valuetext'),'傾き85度');
      await page.keyboard.press('Home');assert.equal(await angle(),0);
      await dial.click();assert.equal(await angle(),15,'A press leans the field one step');
      // The fit button shows only away from the whole view, and brings it back.
      const fit=galaxy.locator('.galaxy-fit');assert.equal(await fit.isVisible(),false);
      await galaxy.locator('.galaxy-zoom button[aria-label=拡大]').click();await fit.waitFor();await fit.click();
      await page.waitForFunction(()=>document.querySelector('#vivia-galaxy').shadowRoot.querySelector('.galaxy-fit').hidden);
      // Full screen keeps the field, the search and time, and leaves the chronicle outside.
      const full=galaxy.locator('.galaxy-full'),big=()=>page.evaluate(()=>!!document.fullscreenElement||!!document.querySelector('#vivia-galaxy').shadowRoot.querySelector('dialog[open]'));
      assert.equal(await full.getAttribute('aria-label'),'全画面表示');await full.click();await page.waitForFunction(()=>!!document.fullscreenElement||!!document.querySelector('#vivia-galaxy').shadowRoot.querySelector('dialog[open]'));
      assert.equal(await galaxy.locator('.galaxy-chronicle').isVisible(),false);assert.equal(await slider.isVisible(),true);assert.equal(await seek.isVisible(),true);
      // In full screen the caption is outside, so a legend opens from its icon; Escape closes it and keeps the full screen.
      const info=galaxy.locator('.galaxy-info'),legend=galaxy.locator('.galaxy-legend');
      assert.equal(await info.getAttribute('aria-label'),'この画面の読み方');assert.equal(await legend.isVisible(),false);
      await info.click();assert.match(await legend.textContent(),/闇まだ結ばれていないページ/);assert.equal(await info.getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Escape');assert.equal(await legend.isVisible(),false);assert.equal(await big(),true);
      // On a narrow screen the chosen star's sheet opens small in full screen, and its button opens the rest.
      const more=detail.locator('.galaxy-more'),rest=detail.locator('button',{hasText:'この星から見る'});
      if(width<=700){
        assert.equal(await more.getAttribute('aria-expanded'),'false');assert.equal(await rest.isVisible(),false);assert.equal(await detail.locator('h3').isVisible(),true);
        await more.click();assert.equal(await detail.locator('.galaxy-more').getAttribute('aria-expanded'),'true');assert.equal(await rest.isVisible(),true);
        // Only one of the legend and the opened sheet is shown.
        await info.click();assert.equal(await legend.isVisible(),true);assert.equal(await rest.isVisible(),false);
        await detail.locator('.galaxy-more').click();assert.equal(await legend.isVisible(),false);assert.equal(await rest.isVisible(),true);
      }else{
        // On a wide screen the sheet opens small too, with `この星から見る` kept in reach; its button opens the rest and the cross closes it.
        assert.equal(await more.getAttribute('aria-expanded'),'false');assert.equal(await rest.isVisible(),true);
        await more.click();assert.equal(await detail.locator('.galaxy-more').getAttribute('aria-expanded'),'true');
        assert.equal(await detail.locator('.galaxy-close').getAttribute('aria-label'),'選んだ星を閉じる');
      }
      await page.evaluate(()=>document.querySelector('#vivia-galaxy').shadowRoot.querySelector('.galaxy-full').click());
      await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#vivia-galaxy').shadowRoot.querySelector('dialog[open]'));
      assert.equal(await big(),false);assert.equal(await galaxy.locator('.galaxy-chronicle').isVisible(),true);assert.equal(await info.isVisible(),true,'The legend is in reach on the page too');assert.equal(await legend.isVisible(),false);
      // 吸収の痕跡: a star of a galaxy that took others in names where it came from, and a stream can be marked.
      let streams=0;
      for(const query of ['の','a','e']){
        await find(query);
        const found=await galaxy.locator('.galaxy-results button').count();
        for(let i=0;i<found&&!streams;i++){
          await find(query);await galaxy.locator('.galaxy-results button').nth(i).click();
          streams=await detail.locator('.galaxy-streams button').count();
        }
        if(streams)break;
      }
      assert.ok(streams>1,'A galaxy made of several is found');
      assert.match(await detail.textContent(),/この銀河の本体に加わった星|に合流した銀河「.+」から来た星/);
      if(await detail.locator('.galaxy-more').isVisible()&&await detail.locator('.galaxy-more').getAttribute('aria-expanded')==='false')await detail.locator('.galaxy-more').click();
      const stream=detail.locator('.galaxy-streams button').nth(1);
      assert.match(await stream.textContent(),/個の星.*に合流/);
      await stream.click();assert.equal(await detail.locator('.galaxy-streams button').nth(1).getAttribute('aria-pressed'),'true');
      assert.equal(await detail.locator('.galaxy-streams button[aria-pressed=true]').count(),1);
      await detail.locator('.galaxy-streams button').nth(1).click();assert.equal(await detail.locator('.galaxy-streams button[aria-pressed=true]').count(),0);
      // A day of the chronicle moves the field to that day.
      const day=galaxy.locator('.galaxy-chronicle ol > li > button').last();await day.click();
      assert.equal(await galaxy.locator('output').textContent(),await day.textContent());
      // Playing advances the day and can be stopped.
      const play=galaxy.locator('.galaxy-time button'),before=await slider.inputValue();
      assert.equal(await play.getAttribute('aria-label'),'再生');await play.click();assert.equal(await play.getAttribute('aria-pressed'),'true');assert.equal(await play.getAttribute('aria-label'),'停止');
      await page.waitForFunction(value=>document.querySelector('#vivia-galaxy').shadowRoot.querySelector('input[type=range]').value!==value,before);
      await play.click();assert.equal(await play.getAttribute('aria-pressed'),'false');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(errors,[]);
      console.log('READER_GALAXY '+JSON.stringify({width,stars:latest,days,searched:true,constellation:true,tilted:true,fullscreen:true,streams,chronicle:true,played:true}));
    }finally{await page.close()}
  }
  // Without the update times the stones are still set, and the view says the state is not drawn.
  {
    const {page,errors}=await createPage(1440);
    try{
      await page.route('**/data/strata.json*',route=>route.fulfill({status:404,body:''}));
      await page.goto(base+'/#garden');await ready(page,entry('garden'));
      const garden=page.locator('#vivia-garden');await garden.locator('.garden-stones button').first().waitFor({state:'attached'});
      assert.match(await garden.locator('.garden-head p').textContent(),/更新日時を読めないため、戻った手は描いていません$/);
      assert.ok(await garden.locator('.garden-stones button').count()>0);assert.deepEqual(errors,[]);
      console.log('READER_GARDEN_NO_TIMES '+JSON.stringify({stones:true,stated:true}));
    }finally{await page.close()}
  }
  // Without the facts index 堆層 still draws its layers and what they stand on, which needs only links.
  {
    const {page,errors}=await createPage(1440);
    try{
      await page.route('**/data/strata.json*',route=>route.fulfill({status:404,body:''}));
      await page.goto(base+'/#strata');await ready(page,entry('strata'));
      const strata=page.locator('#vivia-strata');await strata.locator('.strata-bed').first().waitFor();
      assert.ok(await strata.locator('.strata-bed').count()>1);
      assert.ok(await strata.locator('.strata-thought.origin').count()>0);
      console.log('READER_STRATA_FACTS_MISSING '+JSON.stringify({layers:true,standing:'links-only',errors:errors.length}));
    }finally{await page.close()}
  }
  // 堆層 lays every shelf page down by creation time at three display scales.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      const failed=[];page.on('response',r=>{if(r.status()>=400)failed.push(r.url())});
      await page.goto(base+'/#strata');await ready(page,entry('strata'));
      const strata=page.locator('#vivia-strata'),beds=strata.locator('.strata-bed'),rows=strata.locator('.strata-row'),scale=strata.locator('.strata-zoom button'),at=()=>strata.locator('.strata').getAttribute('data-scale');
      await beds.first().waitFor();
      const count=async()=>({beds:await beds.count(),rows:await rows.count()});
      const section=await count(),pages=Number(/(\d+)ページ/.exec(await strata.locator('.strata-head p').textContent())[1]);
      // The section shows the 90-minute layers as one face and lists every page beside it.
      assert.ok(section.beds>1&&pages>section.beds);assert.equal(section.rows,pages);
      // The distance is one core in three parts and no text buttons; the part the view stands at is the pressed one.
      const stands=()=>scale.evaluateAll(list=>list.map(b=>b.getAttribute('aria-pressed')).join());
      assert.equal(await scale.count(),3);assert.equal(await at(),'section');assert.equal(await stands(),'true,false,false');
      assert.equal(await strata.locator('.strata-zoom').textContent(),'');assert.match(await scale.nth(1).getAttribute('aria-label'),/回ごと.*90分/);
      // The parts touch, so the three read as one core; the place stood at carries a mark besides its tone.
      assert.equal(await scale.evaluateAll(list=>list.every((b,i)=>!i||Math.abs(b.getBoundingClientRect().left-list[i-1].getBoundingClientRect().right)<1)),true);
      assert.equal(await scale.first().evaluate(b=>parseFloat(getComputedStyle(b,'::after').borderTopWidth)),2);
      // On a phone the reading note is closed; ⓘ opens it right under itself, over the section, and a press outside closes it.
      if(width<700){
        const info=strata.locator('.strata-info'),note=strata.locator('.strata-note');
        assert.equal(await note.isVisible(),false);await info.click();assert.equal(await info.getAttribute('aria-expanded'),'true');
        const [i,n]=[await info.boundingBox(),await note.boundingBox()];
        assert.ok(n.y>=i.y+i.height-1&&n.y-(i.y+i.height)<12&&n.x+n.width<=width&&n.x>=0,JSON.stringify([i,n]));
        await page.mouse.click(20,n.y+n.height+60);assert.equal(await note.isVisible(),false);assert.equal(await info.getAttribute('aria-expanded'),'false');
      }
      // On a phone the sentence beside the core stays within two lines.
      if(width<700)assert.ok(await strata.locator('.strata-head p').evaluate(n=>n.getBoundingClientRect().height)<=37);
      assert.equal(await scale.evaluateAll(list=>list.every(b=>{const r=b.getBoundingClientRect();return r.width>=44&&r.height>=44})),true);
      assert.equal(await strata.locator('.strata-seam').count(),section.beds-1);
      // No drawn texture, no gold and no drifting titles: the section is tone and titles only.
      assert.equal(await strata.locator('svg.strata-fabric,.strata-float,.strata-drift').count(),0);
      // The layers are one hue; the darkest and the palest differ.
      const tones=await beds.evaluateAll(list=>list.map(n=>parseFloat(n.style.getPropertyValue('--tone'))));
      assert.ok(tones.every(t=>t>=4&&t<=58)&&Math.max(...tones)===58&&Math.min(...tones)===4);
      // いま and はじまり are seen together: the section does not scroll, and the oldest layer is inside the frame.
      assert.equal(await strata.locator('.strata-port').first().evaluate(n=>n.scrollHeight<=n.clientHeight+1),true);
      const frame=await strata.locator('.strata-port').first().boundingBox(),oldest=await beds.last().boundingBox();
      assert.ok(oldest.y+oldest.height<=frame.y+frame.height+1&&frame.y+frame.height<=(await page.evaluate(()=>innerHeight))+1);
      // A thought later sittings came back to: one heavy title where it was written, lighter ones above it, in one lane.
      const thoughts=await strata.locator('.strata-thought').evaluateAll(list=>list.filter(a=>a.getClientRects().length).map(a=>({lane:a.dataset.lane,origin:a.classList.contains('origin'),
        top:a.getBoundingClientRect().top,title:a.textContent,href:a.href})));
      // A narrow screen shows three lanes.
      const lanes=new Set(thoughts.map(t=>t.lane));assert.ok(lanes.size>=1&&lanes.size<=(width<700?3:4));
      for(const lane of lanes){
        const own=thoughts.filter(t=>t.lane===lane),origin=own.filter(t=>t.origin);
        assert.equal(origin.length,1);assert.ok(own.length>1);
        assert.ok(own.every(t=>t.origin||t.top<origin[0].top&&t.title===origin[0].title&&t.href===origin[0].href));
      }
      assert.match(await strata.locator('.strata-note').textContent(),/主題の断定ではありません/);
      // Choosing a time in the list moves the selection without changing the scale.
      const pin=rows.nth(3).locator('.strata-pin');await pin.click();
      assert.equal(await pin.getAttribute('aria-pressed'),'true');
      assert.equal(await strata.locator('.strata-row .strata-pin[aria-pressed="true"]').count(),1);
      const chosen=await rows.nth(3).locator('a').textContent();
      assert.equal(await strata.locator('.strata-name a').textContent(),chosen);
      // 標準: the same layers apart, with the selected layer's pages listed.
      // Pressing a layer chooses it; pressing the chosen layer again comes nearer.
      const held=strata.locator('.strata-select[aria-pressed="true"]');
      await held.evaluate(b=>b.click());assert.equal(await at(),'90');assert.equal(await stands(),'false,true,false');const standard=await count();
      assert.match(await strata.locator('.strata-head p').textContent(),/90分あくと次の層/);
      assert.equal(standard.beds,section.beds);assert.ok(standard.rows>=1&&standard.rows<pages);
      assert.equal(await strata.locator('.strata-gap').count(),section.beds-1);
      assert.equal(await strata.locator('.strata-thought').count(),0);
      assert.match(await strata.locator('.strata-note').textContent(),/点線は、書かなかった時間の長さ/);
      // Coming nearer keeps the chosen layer whole inside its frame and starts its list at the top.
      await page.waitForTimeout(500);
      const near=await strata.evaluate(host=>{
        const root=host.shadowRoot,ports=root.querySelectorAll('.strata-port'),box=n=>n.getBoundingClientRect();
        const bed=root.querySelector('.strata-select[aria-pressed="true"]').closest('.strata-bed'),row=root.querySelector('.strata-row');
        const gaps=[...root.querySelectorAll('.strata-gap')].map(n=>{const t=/作成間隔 (?:(\d+)日)?(?:(\d+)時間)?(?:(\d+)分)?/.exec(n.textContent);
          return {minutes:(+t[1]||0)*1440+(+t[2]||0)*60+(+t[3]||0),height:box(n).height}});
        return {bedTop:box(bed).top-box(ports[0]).top,bedBottom:box(ports[0]).bottom-box(bed).bottom,rowTop:box(row).top-box(ports[1]).top,chosen:(r=>r.top>=box(ports[1]).top-1&&r.bottom<=box(ports[1]).bottom+1)(box(root.querySelector('.strata-row .strata-pin[aria-pressed="true"]'))),gaps,
          times:[...root.querySelectorAll('.strata-bed .strata-meta span:first-child')].map(n=>n.textContent)};
      });
      assert.ok(near.bedTop>=-1&&near.bedBottom>=-1,JSON.stringify(near));// No blank space above the list, and the chosen page is in view.
      assert.ok(near.rowTop<70&&near.chosen,JSON.stringify(near));
      // The longest gap is at least twice as tall as the shortest, and no layer repeats one time as a range or carries the year.
      const byLength=near.gaps.slice().sort((a,b)=>a.minutes-b.minutes);
      assert.ok(byLength.at(-1).height>=2*byLength[0].height);
      assert.ok(byLength.every((g,i)=>!i||g.height>=byLength[i-1].height-1));
      assert.ok(near.times.every(t=>!/^\d{4}\//.test(t)&&!/(\d\d:\d\d) – \1$/.test(t)));
      assert.equal(await strata.locator('.strata-row .strata-pin[aria-pressed="true"] + a').textContent(),chosen);
      // 細部: a gap of fifteen minutes starts a new layer, so there are at least as many.
      await page.waitForTimeout(500);await held.evaluate(b=>b.click());const fine=await count();
      assert.ok(fine.beds>=standard.beds);assert.equal(await at(),'15');assert.equal(await stands(),'false,false,true');
      // At the nearest there is nothing nearer: pressing the chosen layer again stays, and the keys step the same way.
      await held.evaluate(b=>b.click());assert.equal(await at(),'15');
      await scale.nth(2).focus();await page.keyboard.press('-');assert.equal(await at(),'90');await page.keyboard.press('+');assert.equal(await at(),'15');
      // The scale and the selection are kept across a tab change.
      await page.evaluate(()=>location.hash='rail');await ready(page,entry('rail'));
      await page.evaluate(()=>location.hash='strata');await ready(page,entry('strata'));
      assert.equal(await at(),'15');assert.deepEqual(await count(),fine);
      // Any part of the core is one press away: the section again.
      await scale.first().click();assert.equal(await at(),'section');assert.equal((await count()).beds,section.beds);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.deepEqual(failed,[]);assert.deepEqual(errors,[]);
      console.log('READER_STRATA '+JSON.stringify({width,pages,layers:section.beds,fineLayers:fine.beds,scales:3,selectionKept:true,thoughts:thoughts.length,lanes:lanes.size}));
    }finally{await page.close()}
  }

  // Sky is a temporary recognition state, never a saved constellation.
  for(const width of widths([390,1440])){
    const {page,errors,requests}=await createPage(width);
    try{
      await page.goto(base+'/#sky');await ready(page,entry('sky'));
      assert.equal(await page.locator('html').getAttribute('data-environment'),'night');
      const field=page.locator('#sky .sky-field'),stars=field.locator('.sky-star');
      assert.ok(await stars.count()>=3);
      const storage=()=>page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}}));
      const before=await storage();
      await page.screenshot({path:'review-diurnal/sky-initial-'+width+'.png'});
      // A visit opens on a sky drawn by chance. Turning the head shows another; turning back finds the first again.
      const caption=page.locator('#sky .sky-caption'),titles=()=>stars.evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label')).join('|'));
      const look=name=>page.getByRole('button',{name,exact:true}).click();
      assert.match(await caption.textContent(),/^偶然に現れた空。/);
      assert.equal(await page.getByRole('button',{name:'別の空'}).count(),0);
      const opened=await titles();
      await look('右を見る');
      const right=await titles();
      assert.notEqual(right,opened);assert.match(await caption.textContent(),/^偶然に現れた空。/);
      await look('左を見る');
      assert.equal(await titles(),opened,'Looking back finds the same sky');
      await look('今夜の空');
      assert.match(await caption.textContent(),/^今夜の空（\d+月\d+日）。/);
      assert.equal(await page.getByRole('button',{name:'今夜の空',exact:true}).count(),0);
      const shared=await titles();
      await look('右を見る');
      assert.equal(await titles(),right);
      await look('今夜の空');
      assert.equal(await titles(),shared,'Tonight is the same sky whenever it is asked for');
      await look('左を見る');
      assert.equal(await titles(),opened);
      // No star's target lies under a turning control.
      assert.equal(await stars.evaluateAll(xs=>xs.every(x=>{const r=x.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.sky-star')===x})),true);
      // Keyboard and pointer share the same two acts: the first reveals a star, the second connects it.
      await stars.nth(0).focus();await page.keyboard.press('Enter');
      assert.equal(await field.locator('.sky-star[aria-pressed=true]').count(),0,'Looking at a star must not select it');
      assert.equal(await page.locator('#sky .sky-title').textContent(),await stars.nth(0).getAttribute('aria-label'));
      await page.keyboard.press('Enter');
      assert.equal(await field.locator('.sky-star[aria-pressed=true]').count(),1);
      await stars.nth(1).click();
      assert.equal(await field.locator('.sky-lines line').count(),0,'Looking at a second star must not draw a line');
      assert.ok(await stars.nth(1).locator('.sky-star-label').isVisible(),'A touched star shows its title without hover');
      await page.getByRole('button',{name:'この星へ線をつなぐ'}).click();
      assert.equal(await field.locator('.sky-lines line:not(.sky-fact)').count(),1);
      assert.equal(await stars.nth(1).evaluate(e=>e===document.activeElement),true);
      assert.equal(await field.locator('.sky-star[aria-pressed=true]').count(),2);
      assert.ok(await page.locator('#sky .sky-candidate-text').textContent());
      await page.getByRole('button',{name:'余白に星を置く'}).click();
      assert.equal(await field.locator('.sky-lines line:not(.sky-fact)').count(),3);
      assert.ok(await field.locator('.sky-hollow').isVisible());
      await page.getByRole('button',{name:/^第三の星を選ぶ/}).click();
      assert.equal(await field.locator('.sky-star[aria-pressed=true]').count(),3);
      await page.waitForFunction(()=>!document.querySelector('#sky .sky-excerpt').textContent.includes('読み込み中'));
      assert.equal(await storage(),before,'Sky must not persist its selection or lines');
      await page.screenshot({path:'review-diurnal/sky-connected-'+width+'.png'});
      assert.equal(await page.locator('#sky .sky-passages.sky-pair .sky-excerpt').count(),2,'A drawn line sets its two passages side by side');
      assert.ok((await page.locator('#sky .sky-described').textContent()).startsWith('結んだ線：'));
      assert.match(await page.locator('#sky .sky-caption').textContent(),/^偶然に現れた空。/);
      const drawnLines=await field.locator('.sky-lines line:not(.sky-fact)').count();
      // Lines stay with the sky they were drawn in while the page is open.
      await look('右を見る');
      assert.equal(await field.locator('.sky-lines line').count(),0);
      await look('左を見る');
      assert.equal(await field.locator('.sky-lines line:not(.sky-fact)').count(),drawnLines);
      assert.equal(await field.locator('.sky-star[aria-pressed=true]').count(),3);
      // The prompt is handed to the observer's clipboard on request; the Reader itself sends and stores nothing.
      const stubClipboard=fails=>page.evaluate(fails=>{window.__copied=null;
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(fails)throw Error('denied');window.__copied=text}}})},fails);
      const copy=page.getByRole('button',{name:'分析用プロンプトをコピー'});
      await stubClipboard(false);await copy.click();await page.waitForFunction(()=>window.__copied);
      const prompt=await page.evaluate(()=>window.__copied);
      assert.ok(prompt.includes('# 結んだ線')&&prompt.includes('https://scrapbox.io/vivia/')&&prompt.includes('<本文>'));
      assert.ok(prompt.includes('「'+await page.locator('#sky .sky-title').textContent()+'」'));
      assert.match(await page.locator('#sky .sky-copy-status').textContent(),/^コピーしました/);
      await stubClipboard(true);await copy.click();
      await page.locator('#sky .sky-prompt').waitFor({state:'visible'});
      assert.equal(await page.locator('#sky .sky-prompt').inputValue(),prompt,'A refused clipboard still gives the same words');
      assert.equal(await storage(),before,'Copying a prompt must not store anything');
      const read=page.locator('#sky .sky-read');
      const href=await read.getAttribute('href'),title=await page.locator('#sky .sky-title').textContent();
      assert.match(href,/^#shidoku\/[a-f0-9]{24}$/);
      await read.click();await ready(page,entry('shidoku'));
      assert.equal(await page.locator('.sheet:not([inert]) .paper-title a').textContent(),title);
      assert.equal(await page.locator('html').getAttribute('data-environment'),'night');
      // Leaving the tab keeps the constellation in this page's memory; only a reload erases it.
      await page.locator('#link-sky').click();await ready(page,entry('sky'));
      assert.equal(await page.locator('#sky .sky-lines line:not(.sky-fact)').count(),drawnLines);
      assert.equal(await page.locator('#sky .sky-star[aria-pressed=true]').count(),3);
      assert.equal(await page.locator('#sky .sky-title').textContent(),title);
      await page.reload();await ready(page,entry('sky'));
      assert.equal(await page.locator('#sky .sky-lines line').count(),0);
      assert.equal(await page.locator('#sky .sky-star[aria-pressed=true]').count(),0);
      await page.locator('#link-sky').click();
      await page.locator('[data-environment-choice=day]').click();await ready(page,entry('strata'));
      assert.equal(await page.locator('#link-sky').isVisible(),false);
      assert.deepEqual(errors,[]);
      console.log('READER_SKY '+JSON.stringify({width,keyboard:true,lookBeforeConnect:true,manualLines:true,pairedPassages:true,promptCopy:true,thirdStar:true,hollow:true,persistence:false,trialReading:true,keptInPage:true,erasedOnReload:true}));
    }finally{await page.close()}
  }
  // Situated Fog: a bounded drifting field; one semantic toggle, no geometry shift or saved state.
  for(const width of widths([320,390,768,1440])){
    const {page,errors}=await createPage(width);
    try{
      await page.goto(base+'/#fog');await ready(page,entry('fog'));
      const scene=page.locator('#fog .fog-scene'),fragment=scene.locator('.fog-fragment:visible').first(),title=scene.locator('.fog-title:visible').first();
      await fragment.waitFor({state:'visible'});
      // The i (data-info) is the screen's own control, not a word in the fog.
      const fogButtons='button:visible:not([data-info])';
      assert.ok(await scene.locator(fogButtons).count()>=1&&await scene.locator(fogButtons).count()<=3);
      assert.ok(Number(await scene.getAttribute('data-fog-pool'))<=6);
      assert.equal(await title.count(),0);assert.equal(await scene.locator('.fog-before,.fog-after').count(),0);
      const storage=()=>page.evaluate(()=>JSON.stringify({local:{...localStorage},session:{...sessionStorage}}));
      const before=await storage(),rect=await fragment.boundingBox(),stage=await scene.boundingBox();
      await page.screenshot({path:'review-diurnal/fog-fragment-'+width+'.png'});
      await fragment.focus();await page.keyboard.press('Enter');
      assert.equal(await fragment.getAttribute('aria-expanded'),'true');
      assert.equal(await scene.getAttribute('data-fog-phase'),'held');
      assert.equal(await scene.locator('.fog-before,.fog-after').count(),0);
      assert.equal(await fragment.evaluate(el=>document.activeElement===el),true);
      assert.deepEqual(await fragment.boundingBox(),rect);assert.deepEqual(await scene.boundingBox(),stage);
      assert.ok(await scene.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      const articleTitle=await title.textContent(),href=await title.getAttribute('href');
      assert.ok(articleTitle);assert.match(href,/^#shidoku\/[a-f0-9]{24}$/);
      assert.equal(await storage(),before,'Fog must not persist disclosure state');
      await page.screenshot({path:'review-diurnal/fog-context-'+width+'.png',fullPage:true});
      await page.keyboard.press('Space');assert.equal(await fragment.getAttribute('aria-expanded'),'false');
      assert.equal(await title.count(),0);assert.deepEqual(await fragment.boundingBox(),rect);
      await fragment.click();await title.click();await ready(page,entry('shidoku'));
      assert.equal(await page.locator('.sheet:not([inert]) .paper-title a').textContent(),articleTitle);
      await page.locator('#link-fog').click();await ready(page,entry('fog'));await fragment.waitFor({state:'visible'});
      assert.equal(await fragment.getAttribute('aria-expanded'),'false');
      assert.deepEqual(errors,[]);
      console.log('READER_FOG '+JSON.stringify({width,keyboard:true,boundedPool:true,titleOnly:true,geometryStable:true,trialReading:true,persistence:false,resetOnExit:true}));
    }finally{await page.close()}
  }
  {
    const {page,errors}=await createPage(1440);
    try{
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.goto(base+'/#fog');await ready(page,entry('fog'));
      const scene=page.locator('#fog .fog-scene'),canvas=scene.locator('canvas'),fragment=scene.locator('.fog-fragment:visible').first();
      await page.waitForFunction(()=>document.querySelector('#fog canvas')?.dataset.fogMode);
      const mode=await canvas.getAttribute('data-fog-mode');
      assert.equal(mode,'webgl2','SwiftShader should exercise the volume renderer: '+await canvas.getAttribute('data-fog-reason'));
      await page.waitForFunction(()=>Number(document.querySelector('#fog canvas').dataset.fogTime)>100);
      // The fog has no switch on the screen: it moves until the system asks for reduced motion.
      assert.equal(await page.locator('#appearance-settings, #fog-motion-choice').count(),0);
      assert.equal(await page.getByText(/霧の設定|霧の動き/).count(),0);
      await fragment.waitFor({state:'visible'});await fragment.click();assert.equal(await scene.getAttribute('data-fog-phase'),'held');
      const owner=()=>page.evaluate(async()=>{const {frameScheduler}=await import('./frame-scheduler.js?v=r04e2a');return frameScheduler.stats().owners.fog});
      // Opening the fragment keeps the page busy for a moment, so wait for the fog to stop rather than a fixed time.
      await page.emulateMedia({reducedMotion:'reduce'});
      for(let i=0;i<50&&(await owner()).pending!==0;i++)await page.waitForTimeout(100);
      assert.equal((await owner()).pending,0);
      const paused=await canvas.getAttribute('data-fog-time');
      await page.waitForTimeout(180);assert.equal(await canvas.getAttribute('data-fog-time'),paused);
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      const stopped=await owner();assert.equal(stopped.pending,0);await page.waitForTimeout(180);assert.deepEqual(await owner(),stopped);
      assert.deepEqual(errors,[]);
      console.log('READER_FOG_MOTION '+JSON.stringify({mode,pausedTimeFrozen:true,reducedMotion:true,hiddenFrames:0}));
    }finally{await page.close()}
  }
  // Explicitly exercise the non-WebGL branch, independently of CI GPU capabilities.
  {
    const {page,errors}=await createPage(390);
    try{
      await page.addInitScript(()=>{
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args)};
      });
      await page.goto(base+'/#fog');await ready(page,entry('fog'));
      const scene=page.locator('#fog .fog-scene'),fragment=scene.locator('.fog-fragment:visible').first(),canvas=scene.locator('canvas');
      await fragment.waitFor({state:'visible'});assert.equal(await canvas.getAttribute('data-fog-mode'),'static');
      await fragment.click();assert.equal(await scene.getAttribute('data-fog-phase'),'held');
      assert.equal(await canvas.getAttribute('data-fog-time'),'0');
      assert.deepEqual(errors,[]);
      console.log('READER_FOG_FALLBACK '+JSON.stringify({static:true,readable:true,continuousFrames:false}));
    }finally{await page.close()}
  }
  }// part:maps
  if(only('water')){// part:water
  // 水底: a title is a way in; the sentences can be read without motion, and the water answers a touch.
  for(const width of widths([1440,390])){
    const {page,errors}=await createPage(width);
    try{
      await page.addInitScript(()=>localStorage.setItem('vivia-reader:environment',JSON.stringify({environment:'night'})));
      await page.goto(base+'/#dive');await ready(page,entry('dive'));
      const lake=page.locator('#dive .lake'),titles=lake.locator('.title'),state=()=>lake.getAttribute('data-dive-state');
      await titles.first().waitFor({state:'visible'});assert.equal(await titles.count(),5);assert.equal(await state(),'surface');
      assert.equal(await lake.getAttribute('data-dive-water'),'webgl2','SwiftShader should exercise the water: '+await lake.getAttribute('data-dive-reason'));
      for(const box of await titles.evaluateAll(xs=>xs.map(x=>{const r=x.getBoundingClientRect();return [r.width,r.height]})))assert.ok(box[0]>=44&&box[1]>=44);
      // reduced motion: no plunge; the sentences stand still and can be turned
      await titles.nth(2).click();assert.equal(await state(),'still');
      const still=lake.locator('.still li');assert.ok(await still.count()>0);assert.ok(await still.first().isVisible());
      assert.ok((await lake.locator('#source').getAttribute('href')).startsWith('https://scrapbox.io/vivia/'));
      assert.equal(await lake.locator('#lines li').count(),await still.count());
      await page.screenshot({path:'review-diurnal/dive-still-'+width+'.png'});
      await page.keyboard.press('Escape');assert.equal(await state(),'surface');assert.equal(await titles.count(),5);
      // with motion: the clock is stepped by hand so that slow machines see the same dive
      await page.emulateMedia({reducedMotion:'no-preference'});await titles.first().waitFor({state:'visible'});
      await titles.nth(1).click();
      await page.evaluate(()=>document.querySelector('#dive').firstElementChild.advance(1));assert.equal(await state(),'under');
      await page.evaluate(()=>document.querySelector('#dive').firstElementChild.advance(9));
      const read=await lake.locator('#lines li').count();assert.ok(read>0&&read<=9);
      const box=await lake.boundingBox();
      await page.mouse.move(box.x+box.width*.4,box.y+box.height*.6);await page.mouse.down();await page.mouse.move(box.x+box.width*.6,box.y+box.height*.55,{steps:6});await page.mouse.up();
      assert.ok(Number(await lake.getAttribute('data-dive-bubbles'))>0,'touching the water raises bubbles');
      // the water keeps drawing while this is taken; a slow build machine needs longer than the default 30 seconds
      await page.screenshot({path:'review-diurnal/dive-under-'+width+'.png',timeout:120000});
      await lake.locator('#up').click();assert.equal(await state(),'surface');
      assert.deepEqual(errors,[]);
      console.log('READER_DIVE '+JSON.stringify({width,titles:5,still:true,under:true,sentences:read,bubbles:true,back:true}));
    }finally{await page.close()}
  }
  }// part:water
  if(only('lifecycle')){// part:lifecycle
  {
    const {page,errors}=await createPage(390);
    try{
      await page.addInitScript(()=>{
        localStorage.setItem('vivia-reader:environment',JSON.stringify({environment:'night'}));
        const original=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args)};
      });
      await page.goto(base+'/#dive');await ready(page,entry('dive'));
      const lake=page.locator('#dive .lake');await lake.locator('.title').first().waitFor({state:'visible'});
      assert.equal(await lake.getAttribute('data-dive-water'),'flat');
      await lake.locator('.title').first().click();assert.equal(await lake.getAttribute('data-dive-state'),'still');
      assert.ok(await lake.locator('.still li').first().isVisible());assert.deepEqual(errors,[]);
      console.log('READER_DIVE_FALLBACK '+JSON.stringify({flat:true,readable:true}));
    }finally{await page.close()}
  }
  // A pending route must not attach UI after the user leaves it.
  {
    const {page,errors}=await createPage();
    let release,requested;
    const gate=new Promise(r=>{release=r}),started=new Promise(r=>{requested=r});
    try{
      await page.route('**/map.js*',async route=>{
        requested();await gate;await route.continue().catch(()=>{});
      });
      await page.goto(base+'/#map',{waitUntil:'domcontentloaded'});
      await started;
      await page.evaluate(()=>location.hash='observe');
      await ready(page,entry('observe'));
      release();
      await page.evaluate(async()=>{await import('./map.js?v=vds020-r04e2a');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
      assert.equal(await page.locator('#map').evaluate(p=>p.childElementCount),0,'Canceled mount attached hidden UI');
      await page.evaluate(()=>location.hash='map');
      await ready(page,entry('map'));
      const host=await page.locator('#map').evaluate(p=>{p.firstElementChild.dataset.lifecycleProbe='retained';return p.firstElementChild.dataset.lifecycleProbe});
      await page.evaluate(()=>location.hash='observe');
      await ready(page,entry('observe'));
      await page.evaluate(()=>location.hash='map');
      await ready(page,entry('map'));
      assert.equal(await page.locator('#map').evaluate(p=>p.firstElementChild.dataset.lifecycleProbe),host);
      assert.deepEqual(errors,[]);
      console.log('READER_LIFECYCLE '+JSON.stringify({staleMount:false,retained:true,reopened:true}));
    }finally{release();await page.close()}
  }
  // Native observer instances must be disconnected while each ambient scene is suspended.
  {
    const {page,errors}=await createPage(390);
    try{
      await page.addInitScript(()=>{
        const tracked=[];
        for(const name of ['ResizeObserver','IntersectionObserver']){
          const Native=window[name];
          window[name]=class extends Native{
            constructor(cb){super(cb);this.targets=new Set();tracked.push(this)}
            observe(target,...args){this.targets.add(target);return super.observe(target,...args)}
            unobserve(target){this.targets.delete(target);return super.unobserve(target)}
            disconnect(){this.targets.clear();return super.disconnect()}
          };
        }
        window.__ambientObserverCount=id=>tracked.filter(o=>[...o.targets].some(target=>{
          for(let node=target;node;node=node.parentNode||node.host)if(node.id===id&&node.tagName==='SECTION')return true;
          return false;
        })).length;
      });
      await page.goto(base+'/#observe');await ready(page,entry('observe'));
      const ids=['rain','ripple','wandering','shoreline'];
      for(const id of ids){
        await page.evaluate(id=>location.hash=id,id);await ready(page,entry(id));
        assert.equal(await page.evaluate(id=>window.__ambientObserverCount(id),id),2,id+' observer activation');
        await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
        assert.equal(await page.evaluate(id=>window.__ambientObserverCount(id),id),0,id+' observer suspension');
        await page.evaluate(id=>location.hash=id,id);await ready(page,entry(id));
        assert.equal(await page.evaluate(id=>window.__ambientObserverCount(id),id),2,id+' observer reactivation');
        await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
        assert.equal(await page.evaluate(id=>window.__ambientObserverCount(id),id),0,id+' repeated suspension');
      }
      // Real animation (not reduced motion): frame and simulation time stop off-route.
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.evaluate(()=>location.hash='shoreline');await ready(page,entry('shoreline'));
      const stage=page.locator('#shoreline [data-shore-frame]');
      const sample=()=>stage.evaluate(e=>({frame:Number(e.dataset.shoreFrame),time:Number(e.dataset.shoreTime)}));
      const first=await sample();
      await page.waitForFunction(n=>Number(document.querySelector('#shoreline [data-shore-frame]').dataset.shoreFrame)>n,first.frame);
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      const before=await sample();await page.waitForTimeout(250);assert.deepEqual(await sample(),before);
      await page.evaluate(()=>location.hash='shoreline');await ready(page,entry('shoreline'));
      await page.waitForFunction(n=>Number(document.querySelector('#shoreline [data-shore-frame]').dataset.shoreFrame)>n,before.frame);
      const after=await sample();assert.ok(after.time>=before.time);
      assert.deepEqual(errors,[]);
      console.log('READER_AMBIENT_LIFECYCLE '+JSON.stringify({scenes:ids.length,activeObservers:2,suspendedObservers:0,hiddenFrames:0,hiddenTimeAdvance:0}));
    }finally{await page.close()}
  }
  // Navigation-heavy views release observers and retain the mounted host/reader sheet.
  {
    const {page,errors}=await createPage(390);
    try{
      await page.addInitScript(()=>{
        const tracked=[];
        const Native=window.ResizeObserver;
        window.ResizeObserver=class extends Native{
          constructor(cb){super(cb);this.targets=new Set();tracked.push(this)}
          observe(t,...args){this.targets.add(t);return super.observe(t,...args)}
          unobserve(t){this.targets.delete(t);return super.unobserve(t)}
          disconnect(){this.targets.clear();return super.disconnect()}
        };
        window.__navigationObservers=id=>tracked.filter(o=>[...o.targets].some(t=>{
          for(let node=t;node;node=node.parentNode||node.host)if(node.id===id&&node.tagName==='SECTION')return true;
          return false;
        })).length;
      });
      await page.goto(base+'/#shidoku');await ready(page,entry('shidoku'));
      await page.locator('#shidoku .sheet:not([inert]) .quote').click();
      const retained=await page.locator('#shidoku .sheet:not([inert])').evaluate(e=>{e.dataset.retainProbe='paper';return e.querySelector('.quote').textContent});
      for(const id of ['shidoku','rail','map']){
        await page.evaluate(id=>location.hash=id,id);await ready(page,entry(id));
        assert.equal(await page.evaluate(id=>window.__navigationObservers(id),id),1,id+' active observer');
        await page.locator('#'+id).evaluate(e=>e.firstElementChild.dataset.retainProbe='host');
        await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
        assert.equal(await page.evaluate(id=>window.__navigationObservers(id),id),0,id+' suspended observer');
        await page.evaluate(id=>location.hash=id,id);await ready(page,entry(id));
        assert.equal(await page.evaluate(id=>window.__navigationObservers(id),id),1,id+' reactivated observer');
        assert.equal(await page.locator('#'+id).evaluate(e=>e.firstElementChild.dataset.retainProbe),'host');
        if(id==='shidoku'){
          const sheet=page.locator('#shidoku .sheet:not([inert])');
          assert.equal(await sheet.evaluate(e=>e.dataset.retainProbe),'paper');
          assert.equal(await sheet.locator('.quote').getAttribute('aria-expanded'),'true');
          assert.equal(await sheet.locator('.quote').textContent(),retained);
        }
      }
      assert.deepEqual(errors,[]);
      console.log('READER_NAVIGATION_LIFECYCLE '+JSON.stringify({scenes:3,activeResizeObservers:1,suspendedResizeObservers:0,retained:true,readerPassage:true}));
    }finally{await page.close()}
  }
  // Shared previews, comparison state and fallback fullscreen survive route suspension safely.
  {
    const {page,errors}=await createPage(390);
    try{
      await page.addInitScript(()=>{
        Object.defineProperty(document,'fullscreenEnabled',{get:()=>false});
      });
      await page.goto(base+'/#trail');await ready(page,entry('trail'));
      const trigger=page.locator('#trail .route-title').first();
      await trigger.focus();
      await page.waitForFunction(()=>{const p=document.querySelector('#trail').firstElementChild.shadowRoot.querySelector('#trail-preview');return p&&!p.hidden});
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      assert.equal(await page.locator('#trail #trail-preview').evaluate(e=>e.hidden),true);
      await page.evaluate(()=>location.hash='trail');await ready(page,entry('trail'));
      await trigger.focus();
      await page.waitForFunction(()=>!document.querySelector('#trail').firstElementChild.shadowRoot.querySelector('#trail-preview').hidden);
      await page.evaluate(()=>location.hash='discovery');await ready(page,entry('discovery'));
      const names=await page.locator('#discovery .discovery-page h3').allTextContents();
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      await page.evaluate(()=>location.hash='discovery');await ready(page,entry('discovery'));
      assert.deepEqual(await page.locator('#discovery .discovery-page h3').allTextContents(),names);
      // 発見: the pair is not chosen, the space between the two is the one control, and going back never redraws.
      assert.equal(names.length,2);assert.notEqual(names[0],names[1]);
      assert.equal(await page.locator('#discovery .discovery-pick,#discovery .discovery-pivot,#discovery dialog:not(.vv-full-expanded)').count(),0);
      const gap=page.locator('#discovery .discovery-gap');
      await page.waitForFunction(()=>!document.querySelector('#discovery').firstElementChild.shadowRoot.querySelector('.discovery-gap').disabled);
      assert.match(await gap.getAttribute('aria-label'),/ぶつける/);assert.equal((await gap.textContent()).trim(),'ぶつける');
      const gapBox=await gap.boundingBox();assert.ok(gapBox.height>=44&&gapBox.width>=44);
      await page.evaluate(()=>{window.__copied='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copied=text}}})});
      await gap.click();
      await page.waitForFunction(()=>document.querySelector('#discovery').firstElementChild.shadowRoot.querySelector('.discovery-word').textContent.startsWith('コピーしました'));
      const copied=await page.evaluate(()=>window.__copied);
      assert.match(copied,/二つをぶつけてください/);assert.ok(copied.includes('記事A「'+names[0]+'」')&&copied.includes('記事B「'+names[1]+'」'));
      assert.deepEqual(await page.locator('#discovery .discovery-page h3').allTextContents(),names);
      const [previousPair,nextPair]=[page.locator('#discovery .discovery-nav button').nth(0),page.locator('#discovery .discovery-nav button').nth(1)];
      assert.equal(await previousPair.isDisabled(),true);
      // Every change of pair parts and approaches by the full distance, not only the first one of a visit.
      const watchPair=()=>page.evaluate(()=>{
        const root=document.querySelector('#discovery').firstElementChild.shadowRoot,seed=root.querySelector('.discovery-seed'),started=performance.now();
        const seen=window.__discoveryMotion={shift:0,faint:1,titles:new Set()};
        const tick=()=>{
          const style=getComputedStyle(seed),shift=style.transform==='none'?0:Math.abs(new DOMMatrixReadOnly(style.transform).m41);
          seen.shift=Math.max(seen.shift,shift);seen.faint=Math.min(seen.faint,Number(style.opacity));seen.titles.add(seed.querySelector('h3').textContent);
          if(performance.now()-started<2400)requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      const pairMotion=async()=>{
        await page.waitForFunction(()=>{const root=document.querySelector('#discovery').firstElementChild.shadowRoot,stage=root.querySelector('.discovery-stage'),seed=root.querySelector('.discovery-seed');return !stage.classList.contains('discovery-leaving')&&!stage.classList.contains('discovery-far')&&(getComputedStyle(seed).transform==='none'||new DOMMatrixReadOnly(getComputedStyle(seed).transform).m41===0)&&getComputedStyle(seed).opacity==='1'&&window.__discoveryMotion.titles.size>1;});
        return page.evaluate(()=>{const root=document.querySelector('#discovery').firstElementChild.shadowRoot,top=name=>Math.round(root.querySelector(name).getBoundingClientRect().top);return {shift:window.__discoveryMotion.shift,faint:window.__discoveryMotion.faint,met:window.__discoveryMotion.titles.size,gap:top('.discovery-gap')};});
      };
      const reach=await page.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#discovery').firstElementChild.shadowRoot.querySelector('.discovery-stage')).getPropertyValue('--reach')));
      assert.ok(reach>=16);
      await page.emulateMedia({reducedMotion:'no-preference'});
      const gapTop=await gap.evaluate(node=>Math.round(node.getBoundingClientRect().top));
      await watchPair();await nextPair.click();
      const forwardMotion=await pairMotion();
      const later=await page.locator('#discovery .discovery-page h3').allTextContents();
      assert.notDeepEqual(later,names);assert.equal((await gap.textContent()).trim(),'ぶつける');
      assert.ok(forwardMotion.shift>=reach-.5,'the next pair approaches by the full distance');assert.ok(forwardMotion.faint<.05);
      await watchPair();await previousPair.click();
      const backMotion=await pairMotion();
      assert.deepEqual(await page.locator('#discovery .discovery-page h3').allTextContents(),names);
      assert.ok(backMotion.shift>=reach/2-.5&&backMotion.shift<=reach/2+.5,'a pair met before returns from half the distance');assert.ok(backMotion.faint<.05);
      await watchPair();await nextPair.click();
      const againMotion=await pairMotion();
      assert.deepEqual(await page.locator('#discovery .discovery-page h3').allTextContents(),later);
      assert.ok(againMotion.shift>=reach-.5,'the third change approaches like the second');
      // Pressing on while a pair parts does not queue partings: only the last pair arrives.
      await watchPair();for(let press=0;press<4;press++)await nextPair.click();
      const hurried=await pairMotion();
      assert.equal(hurried.met,2,'pairs passed over are not shown');assert.ok(hurried.shift>=reach-.5);
      // Reduced motion keeps the places: the pair changes with a fade only.
      await page.emulateMedia({reducedMotion:'reduce'});
      await watchPair();await nextPair.click();
      const reducedMotion=await pairMotion();
      assert.equal(reducedMotion.shift,0,'reduced motion does not move the titles');assert.ok(reducedMotion.faint<.5);
      console.log('READER_DISCOVERY_PAIR_MOTION',JSON.stringify({reach,forward:forwardMotion,back:backMotion,again:againMotion,hurried,reduced:reducedMotion,gapTop}));
      for(let press=0;press<5;press++){await watchPair();await previousPair.click();await pairMotion();}
      assert.deepEqual(await page.locator('#discovery .discovery-page h3').allTextContents(),later);
      await page.evaluate(()=>location.hash='shoreline');await ready(page,entry('shoreline'));
      const button=page.locator('#shoreline .world-fullscreen');
      await button.click();
      await page.waitForFunction(()=>document.querySelector('#shoreline .world-expanded').open);
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      assert.equal(await page.locator('#shoreline .world-expanded').evaluate(e=>e.open),false);
      await page.evaluate(()=>location.hash='shoreline');await ready(page,entry('shoreline'));
      assert.equal(await button.getAttribute('aria-pressed'),'false');
      // 星空, 試読 and 堆層 expand through the same helper: the mounted scene moves, and leaving the tab closes it.
      for(const [id,full,expanded,scene] of [['sky','.sky-fullscreen','.sky-expanded','.sky-scene'],['shidoku','#full','#expanded','.reader'],['strata','.strata-full','.strata-expanded','.strata']]){
        await page.evaluate(id=>location.hash=id,id);await ready(page,entry(id));
        const toggle=page.locator(`#${id} ${full}`),dialog=page.locator(`#${id} ${expanded}`),moved=page.locator(`#${id} ${expanded} ${scene}.big`);
        assert.equal(await toggle.getAttribute('aria-label'),'全画面表示');
        await toggle.click();await moved.waitFor();
        assert.equal(await dialog.evaluate(e=>e.open),true);
        assert.equal(await toggle.getAttribute('aria-label'),'全画面を解除');
        const box=await moved.boundingBox();
        assert.deepEqual([Math.round(box.width),Math.round(box.height)],await page.evaluate(()=>[innerWidth,innerHeight]));
        await page.keyboard.press('Escape');await moved.waitFor({state:'detached'});
        assert.equal(await toggle.getAttribute('aria-pressed'),'false');
        await toggle.click();await moved.waitFor();
        await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
        assert.equal(await dialog.count()?await dialog.evaluate(e=>e.open):false,false);
        await page.evaluate(id=>location.hash=id,id);await ready(page,entry(id));
        assert.equal(await page.locator(`#${id} ${full}`).getAttribute('aria-pressed'),'false');
      }
      assert.deepEqual(errors,[]);
      console.log('READER_RELATION_LIFECYCLE '+JSON.stringify({previewClosed:true,previewReopened:true,comparisonRetained:true,fullscreenClosed:true,skyFullscreen:true,readingFullscreen:true,strataFullscreen:true}));
    }finally{await page.close()}
  }
  }// part:lifecycle
  if(only('runtime')){// part:runtime
  // 星空 motion: the environment's time is visible, active time only, and stopping it loses nothing.
  {
    const {page,errors}=await createPage(1440);
    try{
      // Smoke pages ask for reduced motion; this block starts with motion allowed.
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.clock.install({time:new Date('2026-12-20T13:00:00Z')});
      await page.goto(base+'/#sky');await ready(page,entry('sky'));
      const read=()=>page.locator('#sky .sky-field').evaluate(f=>({reach:+f.style.getPropertyValue('--reach'),breath:f.style.getPropertyValue('--tw0'),
        seen:Number(f.dataset.seen),sky:Number(f.dataset.sky),stars:f.querySelectorAll('.sky-star').length}));
      const first=await read();
      assert.ok(first.reach<.4&&first.sky>300&&first.seen<first.sky*.6,'The background stars are not all visible at first');
      await page.clock.runFor(5000);
      // From the first moment five seconds move the reach by 0.0089. The page's clock also runs while the
      // checks wait, and from half a second in the same five seconds move it by 0.0107, so a slow machine
      // failed a limit of 0.01. 0.02 holds up to three seconds in and is still 3% of the whole range.
      assert.ok(Math.abs((await read()).reach-first.reach)<.02,'Five seconds change little');
      const meteors=()=>page.locator('#sky .sky-field').evaluate(f=>Number(f.dataset.meteors??0));
      await page.clock.runFor(50000);
      assert.equal(await meteors(),0,'The first minute is quiet');
      // The quick run stops at the quiet first minute: the three minutes of adaptation and the meteor
      // are four more minutes of frames, and are left to the full run.
      if(!QUICK){
      await page.clock.runFor(125000);
      const adapted=await read();
      assert.equal(adapted.seen,adapted.sky);assert.equal(adapted.stars,first.stars);
      // A meteor crosses within the first five minutes of visible time, below lines and stars, and is gone again.
      await page.clock.runFor(125000);
      const crossed=await meteors();
      assert.ok(crossed>=1,'A meteor crossed');
      await page.clock.runFor(5000);
      assert.equal(await page.locator('#sky .sky-meteor line').evaluate(e=>e.style.visibility),'hidden');
      assert.equal(await page.locator('#sky .sky-meteor').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
      }
      // A line grows from the earlier star; the catalog state and its text are complete at once.
      const stars=page.locator('#sky .sky-star');
      await stars.nth(2).click();await stars.nth(2).click();await stars.nth(9).click();await stars.nth(9).click();
      const drawn=page.locator('#sky .sky-lines line:not(.sky-fact)').last();
      const ends=()=>drawn.evaluate(e=>['x1','x2'].map(k=>+e.getAttribute(k)));
      const target=await stars.nth(9).evaluate(e=>parseFloat(e.style.left));
      assert.notEqual(await page.locator('#sky .sky-described').textContent(),'');
      await page.clock.runFor(100);
      const [from,mid]=await ends();
      assert.ok(Math.abs(mid-from)>0&&Math.abs(mid-target)>.01,'The line is on its way');
      await page.clock.runFor(2500);
      assert.ok(Math.abs((await ends())[1]-target)<.01);
      // There is no switch for the sky's motion on the screen; leaving the tab stops it where it is.
      assert.equal(await page.locator('#appearance-settings, #sky-motion-choice').count(),0);
      assert.equal(await page.getByText(/星空の設定|星空の動き/).count(),0);
      const moving=await read();await page.clock.runFor(2000);
      assert.notEqual((await read()).breath,moving.breath);
      const left=await read();
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      await page.clock.runFor(120000);
      await page.evaluate(()=>location.hash='sky');await ready(page,entry('sky'));
      assert.ok(Math.abs((await read()).breath-left.breath)<.004,'Time away is not added');
      // Reduced motion shows the settled sky and no growth.
      await page.emulateMedia({reducedMotion:'reduce'});await page.clock.runFor(500);
      const still=await read();
      assert.equal(still.breath,'1.0000');assert.equal(still.seen,still.sky);
      const before=await meteors();await page.clock.runFor(700000);
      assert.equal(await meteors(),before,'No meteor with reduced motion');
      assert.deepEqual(errors,[]);
      console.log('READER_SKY_MOTION '+JSON.stringify({adaptation:true,meteor:true,lineGrowth:true,noSwitch:true,tabPause:true,reducedStill:true}));
    }finally{await page.close()}
  }
  // The versioned runtime is one document singleton, not one RAF queue per scene.
  {
    const {page,errors}=await createPage(390);
    try{
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.goto(base+'/#shoreline');await ready(page,entry('shoreline'));
      // Import once, then poll a synchronous counter predicate. An async predicate
      // can be treated as truthy before the counter has reached the required value.
      await page.evaluate(async()=>{const {frameScheduler}=await import('./frame-scheduler.js?v=r04e2a');window.__readerFrameStats=()=>frameScheduler.stats()});
      const readStats=()=>page.evaluate(()=>window.__readerFrameStats());
      const waitForFrames=owner=>page.waitForFunction(id=>(window.__readerFrameStats().owners[id]?.executed??0)>2,owner,{timeout:30000});
      await waitForFrames('shoreline');
      const first=await readStats();assert.ok(first.nativeRequests>0);assert.ok(first.owners.shoreline.executed>2);
      await page.evaluate(async()=>{const {frameScheduler}=await import('./frame-scheduler.js?v=r04e2a');window.__frameProbe=frameScheduler.startMeasurement({owner:'shoreline',capacity:32})});
      await page.waitForFunction(n=>window.__readerFrameStats().owners.shoreline.executed>=n,first.owners.shoreline.executed+4);
      const measured=await page.evaluate(()=>window.__frameProbe.stop());
      assert.ok(measured.frameCount>0);assert.ok(measured.samples.every(s=>s.callbackMs>=0&&s.callbacks>=1));
      assert.ok(measured.samples.length<=32);
      console.log('READER_FRAME_PROFILE '+JSON.stringify({owner:measured.owner,frames:measured.frameCount,callbacks:measured.callbackCount,droppedSamples:measured.droppedSamples}));
      await page.evaluate(()=>location.hash='observe');await ready(page,entry('observe'));
      const stopped=await readStats();
      await page.waitForTimeout(200);
      const idle=await readStats();
      assert.equal(idle.pending,0);assert.equal(idle.nativePending,false);
      assert.equal(idle.nativeFrames,stopped.nativeFrames);
      assert.equal(idle.owners.shoreline.executed,stopped.owners.shoreline.executed);
      await page.evaluate(()=>location.hash='rain');await ready(page,entry('rain'));
      await waitForFrames('rain');
      const resumed=await readStats();
      assert.ok(resumed.owners.rain.executed>2);assert.equal(resumed.owners.shoreline.executed,idle.owners.shoreline.executed);
      assert.ok(resumed.pending<=1);assert.deepEqual(errors,[]);
      console.log('READER_FRAME_SCHEDULER '+JSON.stringify({sharedOwners:Object.keys(resumed.owners),idlePending:idle.pending,idleNativePending:idle.nativePending,hiddenOwnerAdvance:0}));
    }finally{await page.close()}
  }
  // Newly lazy entry modules must recover from an initial failed import.
  for(const id of ['shidoku','rail']){
    const {page}=await createPage();
    try{
      let blocked=true;
      await page.route('**/'+publicEntry[id]+'*',route=>blocked?route.fulfill({status:503,body:'temporary module failure'}):route.continue());
      await page.goto(base+'/#'+id);
      const retry=page.locator('#'+id+' .status').getByRole('button',{name:'再読み込み'});
      await retry.waitFor({state:'visible',timeout:30000});
      blocked=false;
      await retry.click();
      await page.waitForURL(url=>url.searchParams.has('retry')&&url.hash==='#'+id);
      await ready(page,entry(id));
      console.log('READER_MODULE_RECOVERY '+JSON.stringify({id,passed:true}));
    }finally{await page.close()}
  }
  // A failed data fetch must stay retryable without reloading the document.
  {
  const {page}=await createPage();
  try{
    let blocked=true;
    await page.route('**/data/landscape.json*',route=>blocked?route.fulfill({status:503,body:'temporary data failure'}):route.continue());
    await page.goto(base+'/#map');
    await page.evaluate(()=>window.__viviaRetryProbe=1);
    const retry=page.locator('#map .status').getByRole('button',{name:'再読み込み'});
    await retry.waitFor({state:'visible',timeout:30000});
    blocked=false;await retry.click();await ready(page,entry('map'));
    assert.equal(await page.evaluate(()=>window.__viviaRetryProbe),1);
    console.log('READER_DATA_RECOVERY '+JSON.stringify({id:'map',passed:true}));
  }finally{await page.close()}
  }
  // Compare actual repeated public body reads with the prior uncached contract.
  const fixture=JSON.parse(readFileSync(resolve(root,'data/catalog.json'),'utf8')).find(p=>/^[a-f0-9]{24}$/.test(p.id)&&existsSync(resolve(root,'data',p.id+'.json')));
  assert.ok(fixture);
  const {page,requests}=await createPage();
  try{
    await page.goto(base+'/#observe');await ready(page,entry('observe'));
    const id=fixture.id,path='/data/'+id+'.json',before=requests.filter(p=>p===path).length;
    const measured=await page.evaluate(async id=>{
      const {readPage}=await import('./articles.js?v=r04c1');
      const {readerData}=await import('./reader-resources.js?v=r04c3');
      const start=performance.now();
      const values=await Promise.all(Array.from({length:8},()=>readPage(id)));
      const sharedMs=performance.now()-start;
      values[0].lines[0].text='changed by one consumer';
      if(values[1].lines[0].text==='changed by one consumer')throw Error('Shared mutation');
      for(let i=0;i<8;i++)await readPage(id);
      return {sharedMs,stats:readerData.stats().articles};
    },id);
    const additional=requests.filter(p=>p===path).length-before;
    assert.equal(additional,1);assert.equal(measured.stats.started,1);assert.equal(measured.stats.joined,7);assert.equal(measured.stats.hits,8);
    console.log('READER_SHARED_REQUESTS '+JSON.stringify({calls:16,networkRequests:additional,joined:measured.stats.joined,hits:measured.stats.hits,sharedMs:measured.sharedMs}));
  }finally{await page.close()}
  }// part:runtime
}finally{await browser?.close();await new Promise(r=>server.close(r))}
