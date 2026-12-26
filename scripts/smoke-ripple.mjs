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
 for(const test of [{width:1440,missing:false},{width:768,missing:false},{width:390,missing:true,legacy:true}]){
  const page=await browser.newPage({viewport:{width:test.width,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&message.text().includes('mount failed'))errors.push(message.text())});
  if(test.missing)await page.route('**/data/seeds.json*',route=>route.fulfill({status:404,body:'missing'}));
  if(test.legacy)await page.addInitScript(()=>{Intl.Segmenter=undefined});
  try{
   await page.goto('http://127.0.0.1:'+server.address().port+'/#ripple');
   await page.locator('#ripple #pond').waitFor({state:'visible',timeout:12000});
   const word=page.locator('#ripple .word:visible').first();
   await word.waitFor({state:'visible',timeout:8000});
   const edgeCheck=await page.evaluate(async()=>{
    const shadow=document.querySelector('#ripple').firstElementChild.shadowRoot;
    const pond=shadow.getElementById('pond'),air=shadow.getElementById('disturbance-air');
    const {peripheralInsets,paintPeripheralForeground}=await import('./peripheral.js?v=vds0120');
    const rect=pond.getBoundingClientRect(),W=rect.width,H=rect.height;
    const {edge,wordInset}=peripheralInsets(W);
    const inspect=(canvas,side)=>{const w=canvas.width,h=canvas.height,d=canvas.getContext('2d').getImageData(0,0,w,h).data;
     let count=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const q=x/w*W;
      if((side==='left'?q<edge:side==='right'?q>=W-edge:q>edge+2&&q<W-edge-2)&&d[(y*w+x)*4+3]>10)count++;
     }return count;};
    const visibleWords=[...shadow.querySelectorAll('.word')].filter(n=>getComputedStyle(n).visibility==='visible');
    const contained=visibleWords.every(n=>{const b=n.getBoundingClientRect();return b.left>=rect.left+wordInset-1.5&&b.right<=rect.right-wordInset+1.5});
    const c=document.createElement('canvas');c.width=Math.round(W);c.height=Math.round(H);const p=c.getContext('2d');
    const draw=s=>{p.clearRect(0,0,c.width,c.height);paintPeripheralForeground(p,W,H,s);return p.getImageData(0,0,c.width,c.height).data};
    const a=draw(null),b=draw({type:'wind',direction:1,envelope:1,progress:.5}),z=draw({type:'wind',direction:1,envelope:0,progress:1});
    let leftDiff=0,rightDiff=0,restoreDiff=0;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
     const i=(y*c.width+x)*4;for(let k=0;k<4;k++){
      if(a[i+k]!==b[i+k]){if(x<edge+1)leftDiff++;if(x>W-edge-1)rightDiff++}
      if(a[i+k]!==z[i+k])restoreDiff++;
     }
    }
    return {dark:document.documentElement.dataset.appearance==='dark',wordsOnWater:visibleWords.every(n=>n.getBoundingClientRect().top>=rect.top+rect.height*.3),left:inspect(air,'left'),right:inspect(air,'right'),center:inspect(air,'center'),contained,leftDiff,rightDiff,restoreDiff,pointerEvents:getComputedStyle(air).pointerEvents};
   });
   // At night the pond is the lake at dawn: no painted bank, and sentences lie on the water, below the far shore.
   if(edgeCheck.dark){assert.equal(edgeCheck.left+edgeCheck.right,0,JSON.stringify(edgeCheck));assert.ok(edgeCheck.wordsOnWater,JSON.stringify(edgeCheck))}
   else assert.ok(edgeCheck.left>0&&edgeCheck.right>0,JSON.stringify(edgeCheck));
   assert.equal(edgeCheck.center,0,JSON.stringify(edgeCheck));
   assert.ok(edgeCheck.contained,JSON.stringify(edgeCheck));
   assert.ok(edgeCheck.leftDiff>0,JSON.stringify(edgeCheck));
   assert.equal(edgeCheck.rightDiff,0);assert.equal(edgeCheck.restoreDiff,0);
   assert.equal(edgeCheck.pointerEvents,'none');
   console.log('Peripheral World browser geometry PASS',test.width,JSON.stringify(edgeCheck));
   const text=(await word.innerText()).trim();
   assert.ok(Array.from(text).length>=12&&Array.from(text).length<=80,text);
   await word.click();
   await page.locator('#ripple #near').waitFor({state:'visible'});
   await page.locator('#ripple #reason summary').click();
   assert.match(await page.locator('#ripple #why').innerText(),/選択理由：/);
   assert.match(await page.locator('#ripple #source').getAttribute('href'),/^https:\/\/scrapbox\.io\/vivia\//);
   await page.locator('#ripple #memory').click();
   await page.locator('#ripple #dialog').waitFor({state:'visible'});
   assert.ok((await page.locator('#ripple #trace').innerText()).includes(text));
   // The residue leaves as fragments cut loose from their articles: a prompt on the clipboard, no source links.
   assert.equal(await page.locator('#ripple #trace a').count(),0);
   const stub=fails=>page.evaluate(fails=>{window.__copied=null;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{if(fails)throw Error('denied');window.__copied=value}}})},fails);
   const cutup=page.locator('#ripple #cutup');
   await stub(false);await cutup.click();await page.waitForFunction(()=>window.__copied);
   const prompt=await page.evaluate(()=>window.__copied);
   assert.ok(prompt.includes('カットアップ')&&prompt.includes('- '+text.replace(/\s+/g,' ').trim()));
   assert.ok(!/https?:\/\//.test(prompt)&&!prompt.includes('scrapbox'));
   assert.match(await page.locator('#ripple #cutup-status').textContent(),/^コピーしました/);
   await stub(true);await cutup.click();
   await page.locator('#ripple #cutup-manual').waitFor({state:'visible'});
   assert.ok((await page.locator('#ripple #cutup-manual').inputValue()).includes('# 断片'));
   if(test.missing)assert.ok((await page.locator('#ripple #scope').innerText()).includes('同一の公開版の予備データ'));
   await page.locator('#ripple #close').click();
   assert.deepEqual(errors,[]);
   console.log('Ripple browser smoke PASS',JSON.stringify(test));
  }catch(error){
   console.error('Ripple browser smoke FAIL',test,errors,await page.locator('#ripple').innerText().catch(()=>''));throw error;
  }finally{await page.close()}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
