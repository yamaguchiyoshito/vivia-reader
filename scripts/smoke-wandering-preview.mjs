// Validate the downloaded HTML itself, including its embedded article body.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce',offline:true});
  await page.addInitScript(()=>{Math.random=()=>42.1/0xffffffff});
  const errors=[],remote=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))remote.push(r.url())});
  try{
   await page.goto(pathToFileURL(resolve(process.argv[2]??'review-wandering/散策-preview.html')).href);
   const stage=page.locator('#wandering .world-stage');
   await stage.getByRole('button',{name:'前進',exact:true}).waitFor({timeout:15000});
   const initial=await stage.getAttribute('data-walk-place');
   assert.ok(initial);
   await stage.getByRole('button',{name:'前進',exact:true}).click();
   assert.notEqual(await stage.getAttribute('data-walk-place'),initial);
   await stage.getByRole('button',{name:'後退',exact:true}).click();
   assert.equal(await stage.getAttribute('data-walk-place'),initial);
   await stage.getByRole('button',{name:'近くの言葉',exact:true}).click();
   await page.locator('.world-dialog .world-list button').first().click();
   assert.match(await page.locator('.world-dialog a').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('.world-dialog').getByRole('button',{name:'戻る',exact:true}).click();
   assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
   console.log('Offline Wandering preview PASS',width)
  }finally{await page.close()}
 }
}finally{await browser.close()}
