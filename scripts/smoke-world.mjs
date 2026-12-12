// Run against the exact staged static site before publishing. No external site needed.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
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
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  try{
   await page.goto('http://127.0.0.1:'+server.address().port+'/#wandering');
   const walk=page.locator('#wandering .world-stage');
   await walk.waitFor({state:'visible',timeout:12000});
   const current=()=>page.locator('#wandering .world-word[aria-hidden="false"]').allTextContents();
   const initial=await current();assert.ok(initial.length>0);
   await walk.getByRole('button',{name:'前進',exact:true}).click();
   await walk.getByRole('button',{name:'後退',exact:true}).click();
   assert.deepEqual(await current(),initial);
   await page.locator('#wandering .world-word[aria-hidden="false"]').first().click();
   await page.locator('#wandering dialog[open]').waitFor({state:'visible'});
   assert.match(await page.locator('#wandering dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.keyboard.press('Escape');
   await page.locator('#link-shoreline').click();
   const shore=page.locator('#shoreline .world-stage');
   await shore.waitFor({state:'visible',timeout:12000});
   await shore.getByRole('button',{name:'言葉を表示'}).click();
   await shore.getByRole('button',{name:'余韻'}).click();
   const history=page.locator('#shoreline dialog[open] .world-list button').first();
   await history.waitFor({state:'visible'});await history.click();
   assert.match(await page.locator('#shoreline dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.keyboard.press('Escape');
   await page.locator('#link-bottle').click();
   const bottle=page.locator('#bottle .world-stage');
   await bottle.waitFor({state:'visible',timeout:12000});
   const unopened=bottle.getByRole('button',{name:'瓶を開封する'});await unopened.waitFor({state:'visible'});
   assert.equal(await unopened.innerText(),'');
   await bottle.getByRole('button',{name:'受け取る'}).click();
   await page.locator('#bottle dialog[open] h2').waitFor({state:'visible'});
   assert.match(await page.locator('#bottle dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('#bottle dialog').getByRole('button',{name:'海へ戻す'}).click();
   await bottle.getByRole('button',{name:'見送る'}).click();
   await page.locator('#link-wandering').click();
   assert.deepEqual(await current(),initial);
   assert.equal(await page.locator('nav.tabs a').count(),13);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(errors,[]);
   console.log('World browser smoke PASS',width);
  }finally{await page.close()}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
