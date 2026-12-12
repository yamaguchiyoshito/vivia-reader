// Review the actual staged page and the exact previous shoreline source.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const roots={candidate:resolve(process.argv[2]??'_site'),baseline:resolve(process.argv[3]??'_baseline')},out=resolve('review-shoreline');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),parts=pathname.split('/'),root=roots[parts[1]];
 if(!root){res.writeHead(404);res.end();return}
 if(parts[2]==='review-harness.html'){res.writeHead(200,{'Content-Type':mime['.html']});res.end('<!doctype html><html lang="ja"><meta charset="utf-8"><title>Shore review</title><style>html,body{margin:0;background:#EAE4D5}canvas{display:block}</style><canvas></canvas></html>');return}
 const rel=parts.slice(2).join('/')||'index.html',path=resolve(root,rel);
 if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return}
 const body=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(body)
 }catch{res.writeHead(404);res.end('not found')}});
await mkdir(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
let browser;const report={screens:[],timeline:[],notes:'Headless Chromium; frame percentiles are not physical-device measurements. Timeline is accelerated model time using the normative mobile grid, with no intermediate raster draws. No comfort guarantee.'};
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const variant of ['baseline','candidate'])for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'no-preference'});
  await page.addInitScript(()=>{let s=42;Math.random=()=>{s=(s+0x6D2B79F5)>>>0;let x=Math.imul(s^(s>>>15),1|s);x^=x+Math.imul(x^(x>>>7),61|x);return ((x^(x>>>14))>>>0)/4294967296}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   const started=Date.now();await page.goto(url+'/'+variant+'/#shoreline');
   const stage=page.locator('#shoreline .world-stage');await stage.locator('canvas').waitFor({state:'visible',timeout:20000});
   const startupMs=Date.now()-started;
   const timing=await stage.evaluate(async el=>{
    const start=performance.now(),frames=[],draws=[],cover=[];let last=start,serial='';
    return new Promise(resolve=>{
     function tick(now){
      frames.push(now-last);last=now;
      const key=el.dataset.shoreFrame;
      if(key&&key!==serial){serial=key;const n=Number(el.dataset.shoreRenderMs);if(Number.isFinite(n))draws.push(n);const a=Number(el.dataset.shoreWhite);if(Number.isFinite(a))cover.push(a)}
      if(now-start<5000)requestAnimationFrame(tick);
      else{
       const p=(a,q)=>{const b=a.filter(Number.isFinite).sort((x,y)=>x-y);return b.length?Math.round(b[Math.ceil(b.length*q)-1]*100)/100:null};
       resolve({rafP95Ms:p(frames.slice(1),.95),drawP50Ms:p(draws,.5),drawP95Ms:p(draws,.95),frameSamples:frames.length,drawSamples:draws.length,peakBrightFieldArea:cover.length?Math.max(...cover):null,time:el.dataset.shoreTime??null,grid:el.dataset.shoreGrid??null})
      }
     }requestAnimationFrame(tick)
    })
   });
   await stage.screenshot({path:out+'/'+variant+'-'+width+'-live.png'});
   if(variant==='candidate'){
    await stage.getByRole('button',{name:'一時停止',exact:true}).click();
    const before=await stage.getAttribute('data-shore-time');await page.waitForTimeout(400);
    const after=await stage.getAttribute('data-shore-time');if(before!==after)throw Error('Paused clock moved');
    await stage.getByRole('button',{name:'言葉を表示',exact:true}).click();
    await stage.screenshot({path:out+'/candidate-'+width+'-paused.png'});
    await stage.getByRole('button',{name:'再開',exact:true}).click();
    await page.waitForTimeout(300);
    if(Number(await stage.getAttribute('data-shore-time'))<=Number(after))throw Error('Resume did not advance');
   }
   report.screens.push({variant,width,startupMs,timing,errors})
  }catch(e){report.screens.push({variant,width,error:String(e),errors});await page.screenshot({path:out+'/'+variant+'-'+width+'-failure.png'}).catch(()=>{})}
  finally{await page.close()}
 }
 // The same renderer and fields as production, sampled at defined times.
 // The mobile profile limits CI cost for ten minutes of accelerated simulation.
 const page=await browser.newPage({viewport:{width:1440,height:850},reducedMotion:'reduce'});
 try{
  await page.goto(url+'/candidate/review-harness.html');
  await page.evaluate(async()=>{
   const {createWaveClock}=await import('./shoreline-geometry.js?v=vds0160-shore1');
   const {createSurfaceFields}=await import('./shoreline-residue.js?v=vds0160-shore1');
   const {createShoreRenderer}=await import('./shoreline-renderer.js?v=vds0160-shore1');
   const clock=createWaveClock(42),field=createSurfaceFields(clock,42,384,128),renderer=createShoreRenderer(),canvas=document.querySelector('canvas');
   canvas.width=1440;canvas.height=850;
   window.reviewShore={render(t){
    const start=performance.now();renderer.render(canvas.getContext('2d'),1440,850,t,clock,field);
    return{t,simulatedSeconds:field.time,elapsedMs:Math.round(performance.now()-start),grid:[field.cols,field.rows],brightFieldArea:renderer.whiteAreaRatio,field:field.stats(),visibleMarks:field.visibleMarks(t).length}
   }};
  });
  for(const t of [5,30,180,600]){
   const stats=await page.evaluate(t=>window.reviewShore.render(t),t);
   report.timeline.push(stats);
   await page.screenshot({path:out+'/candidate-landscape-'+t+'s.png'});
   await writeFile(out+'/report.json',JSON.stringify(report,null,2))
  }
 }catch(e){report.timeline.push({error:String(e)})}finally{await page.close()}
 await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 console.log('Shore review',JSON.stringify(report));if([...report.screens,...report.timeline].some(r=>r.error||r.errors?.length))process.exitCode=1
}finally{await browser?.close();await new Promise(r=>server.close(r))}
