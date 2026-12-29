// Run against the exact staged static site before publishing. No external site needed.
import {chromium} from 'playwright';
import {widths} from './smoke-parts.mjs';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {EXPERIENCES} from '../apps/reader/src/app/experiences.js';
const root=resolve(process.argv[2]??'_site');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return}
  const content=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(content);
 }catch{res.writeHead(404);res.end('not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of widths([390,768,1440])){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  try{
   // Cover native and forced dialog fallback using the same live scene.
   if(width===390)await page.addInitScript(()=>{Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>false})});
   // Simulate a returning reader with the old, unversioned module URL cached.
   // A clean-browser smoke test alone cannot catch missing named exports from a stale module.
   await page.route('**/wandering-model.js*',route=>{
    const url=new URL(route.request().url());
    // A built module lives in a folder named after its content, so its address is already a version.
    if(!url.searchParams.has('v')&&!/\/m\/[^/]+\//.test(url.pathname))return route.fulfill({contentType:'text/javascript',body:'export function createWalk(){}; export function projectWalk(){};'});
    return route.continue();
   });
   await page.goto('http://127.0.0.1:'+server.address().port+'/#wandering');
   async function expand(mode){
    const stage=page.locator('#'+mode+' .world-stage');
    await stage.evaluate(el=>{el.dataset.fullscreenProbe='same'});
    await stage.getByRole('button',{name:'全画面表示',exact:true}).click();
    await page.locator('#'+mode+' .world-scene.big').waitFor({state:'visible'});
    assert.equal(await stage.getAttribute('data-fullscreen-probe'),'same');
    const box=await stage.boundingBox();
    assert.ok(box.width>=width-4&&box.height>=846,JSON.stringify(box));
    if(width===390)assert.equal(await page.locator('#'+mode+' .world-expanded[open]').count(),1);
    return stage;
   }
   async function collapse(mode,escape=false){
    const stage=page.locator('#'+mode+' .world-stage');
    if(escape)await page.keyboard.press('Escape');else await stage.getByRole('button',{name:'全画面を解除',exact:true}).click();
    await page.locator('#'+mode+' .world-scene.big').waitFor({state:'detached'});
    assert.equal(await stage.getAttribute('data-fullscreen-probe'),'same');
   }
   const walk=page.locator('#wandering .world-stage');
   await walk.waitFor({state:'visible',timeout:12000});
   const place=()=>walk.getAttribute('data-walk-place'),gaze=()=>walk.getAttribute('data-walk-gaze');
   await walk.getByRole('button',{name:'前進',exact:true}).waitFor({state:'visible'});
   const initial=await place();assert.ok(initial);
   const forward=walk.getByRole('button',{name:'前進',exact:true}),back=walk.getByRole('button',{name:'後退',exact:true}),options=walk.locator('.walk-options summary');
   assert.equal(await walk.getByRole('button',{name:'右を見る',exact:true}).count(),0);
   assert.equal(await walk.locator('.walk-branches').count(),0);
   await options.click();await walk.getByRole('button',{name:'右を見る',exact:true}).click();
   assert.equal(await place(),initial);assert.equal(await gaze(),'30');
   await walk.focus();await page.keyboard.press('ArrowLeft');assert.equal(await gaze(),'0');
   // No choice is required even when passing the first fork.
   let sawOffer=false;
   for(let i=0;i<40;i++){
    const prev=await place();await forward.click();assert.notEqual(await place(),prev);
    if(await walk.getAttribute('data-walk-offer')==='yes')sawOffer=true;
    assert.notEqual(await walk.getAttribute('data-walk-kind'),'detour');
    assert.ok(await walk.locator('.walk-detour:visible').count()<=1);
   }
   assert.ok(sawOffer);
   for(let i=0;i<40;i++)await back.click();assert.equal(await place(),initial);
   // Optional selection does not move; the same forward control enters and exits the small path.
   let steps=0;
   while(await walk.getAttribute('data-walk-offer')!=='yes'&&steps<45){await forward.click();steps++}
   assert.equal(await walk.getAttribute('data-walk-offer'),'yes');
   const entry=await place();await options.click();await walk.getByRole('button',{name:'小径へ',exact:true}).click();
   assert.equal(await place(),entry);assert.equal(await walk.getAttribute('data-walk-pending'),'yes');
   let entered=false,merged=false;
   for(let i=0;i<65;i++){await forward.click();steps++;const kind=await walk.getAttribute('data-walk-kind');if(kind==='detour')entered=true;if(entered&&kind==='main'){merged=true;break}}
   assert.ok(entered&&merged);
   for(let i=0;i<steps;i++)await back.click();assert.equal(await place(),initial);
   await expand('wandering');
   // Nearby list is the non-motion, accessible alternative even if no word is in the view.
   await walk.getByRole('button',{name:'近くの言葉',exact:true}).click();
   await page.locator('#wandering .world-dialog .world-list button').first().click();
   await page.locator('#wandering .world-dialog[open] a').waitFor({state:'visible'});
   assert.match(await page.locator('#wandering .world-dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('#wandering .world-dialog').getByRole('button',{name:'戻る',exact:true}).click();
   await collapse('wandering',width===390);assert.equal(await place(),initial);
   // 散策 and 波際 are in different packs now: each is reached by its address, as a link would.
   await page.evaluate(()=>{location.hash='shoreline'});
   const shore=page.locator('#shoreline .world-stage');
   await shore.waitFor({state:'visible',timeout:12000});
   await shore.getByRole('button',{name:'言葉を表示'}).click();
   const anchor=shore.locator('.shore-word').first();await anchor.waitFor({state:'visible'});
   const fixed=await anchor.getAttribute('data-shore-anchor'),grid=await shore.getAttribute('data-shore-grid');
   const frozen=await shore.getAttribute('data-shore-time');
   assert.ok(fixed&&grid);
   await expand('shoreline');
   assert.equal(await anchor.getAttribute('data-shore-anchor'),fixed);
   assert.equal(await shore.getAttribute('data-shore-grid'),grid);
   assert.equal(await shore.getAttribute('data-shore-time'),frozen);
   // Only a title that was picked up enters 余韻.
   await shore.getByRole('button',{name:'余韻'}).click();
   await page.locator('#shoreline .world-dialog[open]').waitFor({state:'visible'});
   assert.equal(await page.locator('#shoreline .world-dialog[open] .world-list button').count(),0);
   await page.locator('#shoreline .world-dialog').getByRole('button',{name:'閉じる',exact:true}).click();
   await anchor.click();await page.locator('#shoreline .world-dialog[open] h2').waitFor({state:'visible'});
   await page.locator('#shoreline .world-dialog').getByRole('button',{name:'戻る',exact:false}).click();
   await shore.getByRole('button',{name:'余韻'}).click();
   const history=page.locator('#shoreline .world-dialog[open] .world-list button').first();
   await history.waitFor({state:'visible'});await history.click();
   assert.match(await page.locator('#shoreline .world-dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('#shoreline .world-dialog').getByRole('button',{name:'戻る',exact:false}).click();
   await collapse('shoreline');
   await page.evaluate(()=>location.hash='bottle');
   await page.waitForURL('**/#shoreline');
   assert.equal(await shore.getAttribute('data-shore-time'),frozen);
   await shore.getByRole('button',{name:'瓶を受け取る',exact:true}).click();
   await page.locator('#shoreline .world-dialog[open] h2').waitFor({state:'visible'});
   assert.match(await page.locator('#shoreline .world-dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('#shoreline .world-dialog').getByRole('button',{name:'海へ戻す'}).click();
   await page.evaluate(()=>{location.hash='wandering'});
   assert.equal(await place(),initial);
   assert.equal(await page.locator('nav.tabs a').count(),EXPERIENCES.length);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   // 散策 belongs to night. Probe the light fallback on the same live button
   // without changing routes, preferences or the scene's lifecycle.
   await page.mouse.move(0,0);
   await options.focus();
   await page.keyboard.press('Shift+Tab');
   const nearby=walk.getByRole('button',{name:'近くの言葉',exact:true});
   const box=await nearby.boundingBox();
   assert.ok(box?.width>=44&&box.height>=44,JSON.stringify(box));
   const colors=await nearby.evaluate(button=>{
    const root=document.documentElement;
    const snapshot=()=>{
     const css=getComputedStyle(button);
     return [root.dataset.appearance,button.matches('.world-control:focus-visible'),
       css.outlineStyle,css.outlineWidth,css.outlineOffset,css.outlineColor,css.color,css.backgroundColor];
    };
    const night=snapshot();
    try{root.dataset.appearance='light';return [night,snapshot()]}
    finally{root.dataset.appearance=night[0]}
   });
   assert.deepEqual(colors,[
    ['dark',true,'solid','2px','2px','rgb(198, 172, 115)','rgb(241, 238, 229)','rgb(25, 40, 34)'],
    ['light',true,'solid','2px','2px','rgb(70, 97, 76)','rgb(38, 61, 48)','rgb(245, 245, 237)']
   ]);
   assert.deepEqual(errors,[]);
   console.log('World browser smoke PASS',width);
  }finally{await page.close()}
 }
 // A transient module failure must expose the cause and retry via a new document.
 const retryPage=await browser.newPage({viewport:{width:768,height:850},reducedMotion:'reduce'});
 try{
  let blocked=true;
  await retryPage.route('**/wandering-model.js*',route=>blocked?route.fulfill({status:503,body:'temporary failure'}):route.continue());
  await retryPage.goto('http://127.0.0.1:'+server.address().port+'/#wandering');
  const failed=retryPage.locator('#wandering .status');
  await failed.getByRole('button',{name:'再読み込み',exact:true}).waitFor({state:'visible'});
  await failed.locator('summary').click();
  assert.ok((await failed.locator('small').innerText()).length>0);
  blocked=false;
  await failed.getByRole('button',{name:'再読み込み',exact:true}).click();
  await retryPage.locator('#wandering .world-stage').waitFor({state:'visible',timeout:12000});
  assert.ok(new URL(retryPage.url()).searchParams.has('retry'));
  console.log('Wandering stale-module and retry recovery PASS');
 }finally{await retryPage.close()}
}finally{await browser?.close();await new Promise(r=>server.close(r))}
