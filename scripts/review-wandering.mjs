// Review evidence for the candidate; not a subjective quality certification.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve(process.argv[2]??'_site'),out=resolve('review-wandering');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const path=resolve(root,'.'+(decodeURIComponent(new URL(req.url,'http://localhost').pathname)==='/'?'/index.html':decodeURIComponent(new URL(req.url,'http://localhost').pathname)));
 if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return}
 const body=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream'});res.end(body)
 }catch{res.writeHead(404);res.end('not found')}});
await mkdir(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;const results=[];
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
  await page.addInitScript(()=>{Math.random=()=>42.1/0xffffffff});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   const start=Date.now();await page.goto('http://127.0.0.1:'+server.address().port+'/#wandering');
   const stage=page.locator('#wandering .world-stage');
   await stage.locator('canvas').waitFor({state:'visible',timeout:20000});
   const forward=stage.getByRole('button',{name:'前進',exact:true});await forward.waitFor({state:'visible'});
   await stage.getAttribute('data-walk-place');
   const startupMs=Date.now()-start;
   await stage.screenshot({path:out+'/'+width+'-start.png'});
   let n=0,offer=false;
   while(n++<45){await forward.click();if(await stage.getAttribute('data-walk-offer')==='yes'){offer=true;break}}
   if(!offer)throw Error('No detour offer at first approach');
   await stage.screenshot({path:out+'/'+width+'-entrance.png'});
   for(const angle of ['ArrowLeft','ArrowLeft','ArrowRight','ArrowRight','ArrowRight','ArrowRight']){
    await stage.focus();await page.keyboard.press(angle);
   }
   await stage.screenshot({path:out+'/'+width+'-entrance-right.png'});
   await stage.focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowLeft');
   const options=stage.locator('.walk-options summary');await options.click();
   await stage.getByRole('button',{name:'小径へ',exact:true}).click();
   let entered=false,merged=false,k=0;
   for(;k<65;k++){
    await forward.click();const kind=await stage.getAttribute('data-walk-kind');
    if(kind==='detour')entered=true;
    if(entered&&k===12)await stage.screenshot({path:out+'/'+width+'-detour.png'});
    if(entered&&kind==='main'){merged=true;break}
   }
   if(!entered||!merged)throw Error('Detour could not be traversed');
   await stage.screenshot({path:out+'/'+width+'-rejoined.png'});
   await page.addStyleTag({content:'#wandering .world-words,#wandering .world-controls,#wandering .world-bottom{visibility:hidden!important}'});
   await stage.screenshot({path:out+'/'+width+'-landscape-only.png'});
   await page.addStyleTag({content:'#wandering .world-words,#wandering .world-controls,#wandering .world-bottom{visibility:visible!important}'});
   await page.emulateMedia({reducedMotion:'no-preference'});
   // Active input is queued on the model; one event burst must not render synchronously.
   const coalesced=await stage.evaluate(el=>{
    const before=el.dataset.walkFrame;
    for(let i=0;i<5;i++)el.dispatchEvent(new WheelEvent('wheel',{deltaY:8,bubbles:true,cancelable:true}));
    return {before,after:el.dataset.walkFrame,synchronousDraws:Number(el.dataset.walkFrame)-Number(before)};
   });
   if(coalesced.synchronousDraws!==0)throw Error('Active wheel burst rendered synchronously');
   const timing=await stage.evaluate(async el=>{
    const samples=[],motion=[],still=[],frames=[],movingFrames=[],start=performance.now();let last=start,serial='',nextInput=start;
    return new Promise(resolve=>{
     function tick(now){
      const dt=now-last;frames.push(dt);if(now-start>100&&now-start<2200)movingFrames.push(dt);last=now;
      const key=el.dataset.walkFrame;
      if(key&&key!==serial){serial=key;const value=Number(el.dataset.walkRenderMs);if(Number.isFinite(value)){samples.push(value);(el.dataset.walkQuality==='motion'?motion:still).push(value)}}
      if(now>=nextInput&&now-start<2200){el.dispatchEvent(new WheelEvent('wheel',{deltaY:52,bubbles:true,cancelable:true}));nextInput=now+100}
      if(now-start<3000)requestAnimationFrame(tick);
      else{
       const percentile=(arr,q)=>{const a=arr.filter(Number.isFinite).sort((a,b)=>a-b);return a.length?Math.round(a[Math.ceil(q*a.length)-1]*100)/100:null};
       resolve({renderSamples:samples.length,renderP50Ms:percentile(samples,.5),renderP95Ms:percentile(samples,.95),motionSamples:motion.length,motionP95Ms:percentile(motion,.95),stillSamples:still.length,stillP95Ms:percentile(still,.95),rafP95Ms:percentile(frames.slice(1),.95),movingRafP95Ms:percentile(movingFrames,.95),raster:el.dataset.walkRaster})
      }
     }requestAnimationFrame(tick)
    })
   });
   const frameTarget=width<540?1000/30:1000/60;
   const goals={startupMs:2000,movingRafP95Ms:frameTarget,clockToleranceMs:.5,passed:startupMs<=2000&&timing.movingRafP95Ms!==null&&timing.movingRafP95Ms<=frameTarget+.5};
   results.push({width,startupMs,approachSteps:n,detourSteps:k+1,timing,coalesced,goals,errors,source:'headless Chromium, static screenshots and normal-motion synthetic wheel measurement; not physical-device performance'});
  }catch(e){results.push({width,error:String(e),errors});await page.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{})}
  finally{await page.close()}
 }
 await writeFile(out+'/report.json',JSON.stringify(results,null,2));
 console.log('Wandering review',JSON.stringify(results));if(results.some(r=>r.error||r.errors.length))process.exitCode=1;
}finally{await browser?.close();await new Promise(r=>server.close(r))}
