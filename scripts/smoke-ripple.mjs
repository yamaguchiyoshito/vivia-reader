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
 for(const test of [{width:1440,missing:false},{width:390,missing:true,legacy:true}]){
  const page=await browser.newPage({viewport:{width:test.width,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&message.text().includes('mount failed'))errors.push(message.text())});
  if(test.missing)await page.route('**/data/fragments.json*',route=>route.fulfill({status:404,body:'missing'}));
  if(test.legacy)await page.addInitScript(()=>{Intl.Segmenter=undefined});
  try{
   await page.goto('http://127.0.0.1:'+server.address().port+'/#ripple');
   await page.locator('#ripple #pond').waitFor({state:'visible',timeout:12000});
   const word=page.locator('#ripple .word:visible').first();
   await word.waitFor({state:'visible',timeout:8000});
   const text=(await word.innerText()).trim();
   assert.ok(Array.from(text).length>=18&&Array.from(text).length<=60,text);
   await word.click();
   await page.locator('#ripple #near').waitFor({state:'visible'});
   assert.match(await page.locator('#ripple #source').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('#ripple #memory').click();
   await page.locator('#ripple #dialog').waitFor({state:'visible'});
   assert.ok((await page.locator('#ripple #trace').innerText()).includes(text));
   if(test.missing)assert.ok((await page.locator('#ripple #scope').innerText()).includes('保存済み抜粋のみ'));
   await page.locator('#ripple #close').click();
   assert.deepEqual(errors,[]);
   console.log('Ripple browser smoke PASS',JSON.stringify(test));
  }catch(error){
   console.error('Ripple browser smoke FAIL',test,errors,await page.locator('#ripple').innerText().catch(()=>''));throw error;
  }finally{await page.close()}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
