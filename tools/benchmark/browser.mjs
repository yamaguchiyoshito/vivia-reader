// Local public-only page measurements. No network access to source sites.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { environment, manifest, report, stats } from './shared.mjs';

const root=resolve(process.argv[2]??'_benchmark_site'), output=process.argv[3]??'benchmark-results/browser.json';
const full=process.argv.includes('--full'), config=JSON.parse(readFileSync('config/performance-budgets.json','utf8'));
const tabs=config.scenarios.tabs.sequence;
const samples=full?config.scenarios.animation.repetitions:2;
const duration=(full?config.scenarios.animation.sampleSeconds:3)*1000;
const warmup=(full?config.scenarios.animation.warmupSeconds:1)*1000;
const staged=manifest(root);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const cache=new Map();
for(const file of staged.files){
  const bytes=readFileSync(resolve(root,file.path));
  cache.set(resolve(root,file.path),{bytes,gzip:gzipSync(bytes)});
}
const server=createServer((req,res)=>{
  try{
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));
    if(!path.startsWith(root+sep)||!cache.has(path)){res.writeHead(404);res.end();return;}
    const file=cache.get(path),compressed=/\bgzip\b/.test(req.headers['accept-encoding']??'');
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream','Cache-Control':'no-store',
      ...(compressed?{'Content-Encoding':'gzip'}:{}),'Vary':'Accept-Encoding'});
    res.end(compressed?file.gzip:file.bytes);
  }catch{res.writeHead(400);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
let browser;
const results=[];
async function makePage(view){
  const page=await browser.newPage({viewport:view.viewport,deviceScaleFactor:view.deviceScaleFactor,reducedMotion:'no-preference'});
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  await page.addInitScript(()=>{
    let seed=246813579;
    Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    performance.setResourceTimingBufferSize(4000);
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  return {page,errors};
}
async function ready(page,tab){
  await page.waitForFunction(id=>{
    const p=document.getElementById(id);
    if(!p||p.hidden||!p.firstElementChild||p.firstElementChild.classList.contains('status'))return false;
    if(id==='observe')return !!p.querySelector('select')||p.textContent.includes('初回の観測データを収集中');
    if(id==='wandering')return !!p.querySelector('[data-walk-frame]');
    if(id==='shoreline')return !!p.querySelector('[data-shore-frame]');
    return p.firstElementChild.getBoundingClientRect().height>0;
  },tab,{timeout:30000});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function resources(page){
  return page.evaluate(origin=>performance.getEntriesByType('resource').filter(e=>new URL(e.name).origin===origin).map(e=>({
    path:new URL(e.name).pathname+new URL(e.name).search,encodedBytes:e.encodedBodySize,decodedBytes:e.decodedBodySize,
    transferBytes:e.transferSize,durationMs:e.duration,initiator:e.initiatorType
  })),base);
}
async function navigate(page,tab){
  const start=performance.now();
  await page.evaluate(id=>{location.hash=id},tab);
  await ready(page,tab);
  return performance.now()-start;
}
async function sampleFrames(page,tab,mode){
  await page.waitForTimeout(warmup);
  return page.evaluate(async({duration,tab,mode})=>{
    const urls=[...new Set(performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.endsWith('/frame-scheduler.js')).map(e=>e.name))];
    if(urls.length!==1)throw Error('Expected one frame scheduler URL: '+urls.length);
    const {frameScheduler}=await import(urls[0]);
    const session=frameScheduler.startMeasurement({owner:tab,capacity:8192,budgetMs:16.7});
    try{return await new Promise(resolve=>{
    const frames=[],renders=[],start=performance.now();
    let prev=null,seen=null,steps=0,lastMove=start;
    const stage=document.querySelector('#'+tab+' .world-stage');
    function tick(now){
      if(prev!==null)frames.push(now-prev);prev=now;
      if(mode==='moving'&&now-lastMove>=100&&stage){
        stage.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));lastMove=now;steps++;
      }
      const frame=stage?.dataset.walkFrame??stage?.dataset.shoreFrame;
      if(frame&&frame!==seen){seen=frame;const ms=Number(stage.dataset.walkRenderMs??stage.dataset.shoreRenderMs);if(Number.isFinite(ms))renders.push(ms);}
      if(now-start>=duration){resolve({frames,renders,elapsedMs:now-start,inputSteps:steps,scheduler:session.stop()});return;}
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });}finally{session.stop()}
  },{duration,tab,mode});
}
async function memory(page,client){
  await client.send('HeapProfiler.collectGarbage');
  const value=await client.send('Runtime.getHeapUsage');
  const dom=await client.send('Memory.getDOMCounters');
  return {usedBytes:value.usedSize,nodes:dom.nodes,listeners:dom.jsEventListeners};
}
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const [name,view] of Object.entries({desktop:config.scenarios.desktop,mobile:config.scenarios.mobile})){
    const cold=[];
    for(const tab of tabs){
      const {page,errors}=await makePage(view);
      try{
        const start=performance.now();await page.goto(base+'/#'+tab,{waitUntil:'domcontentloaded'});await ready(page,tab);
        const readyMs=performance.now()-start;
        // Capture resources initiated through readiness + a fixed settle window, not a full HAR.
        await page.waitForTimeout(250);
        cold.push({tab,readyMs,resources:await resources(page)});
        assert.deepEqual(errors,[],tab+' mount errors');
      }finally{await page.close()}
    }
    const {page,errors}=await makePage(view);
    try{
      await page.goto(base+'/#'+tabs[0]);await ready(page,tabs[0]);
      for(const tab of tabs.slice(1))await navigate(page,tab);
      await navigate(page,tabs[0]);
      const client=await page.context().newCDPSession(page),before=await memory(page,client),warm=[];
      const rounds=full?config.scenarios.tabs.cycles:2;
      for(let i=0;i<rounds;i++)for(const tab of [...tabs.slice(1),tabs[0]])warm.push({tab,ms:await navigate(page,tab)});
      const after=await memory(page,client);
      const frames=[];
      for(const [tab,mode] of [['wandering','idle'],['wandering','moving'],['shoreline','idle'],['ripple','idle'],['rain','idle']]){
        await navigate(page,tab);
        const raw=[];
        for(let i=0;i<samples;i++)raw.push(await sampleFrames(page,tab,mode));
        const profiles=raw.map(s=>s.scheduler);
        assert.ok(profiles.every(p=>p.frameCount>0),tab+' missing scheduler samples');
        const measured=profiles.flatMap(p=>p.samples);
        frames.push({tab,mode,raw,intervalMs:stats(raw.flatMap(s=>s.frames)),renderMs:stats(raw.flatMap(s=>s.renders)),
          scheduler:{callbackMs:stats(measured.map(s=>s.callbackMs)),ownerFrameIntervalMs:stats(measured.map(s=>s.intervalMs).filter(v=>v!==null)),
            frameCount:profiles.reduce((n,p)=>n+p.frameCount,0),callbackCount:profiles.reduce((n,p)=>n+p.callbackCount,0),
            overBudgetFrames:profiles.reduce((n,p)=>n+p.overBudgetFrames,0),multiCallbackFrames:profiles.reduce((n,p)=>n+p.multiCallbackFrames,0),
            droppedSamples:profiles.reduce((n,p)=>n+p.droppedSamples,0),budgetMs:16.7}});
      }
      await navigate(page,'shidoku');await page.waitForTimeout(250);
      const counts=()=>page.evaluate(()=>['wandering','shoreline'].map(id=>{
        const d=document.querySelector('#'+id+' .world-stage')?.dataset;
        return Number(d?.walkFrame??d?.shoreFrame??0)
      }));
      const first=await counts();await page.waitForTimeout(1000);const last=await counts();
      assert.deepEqual(errors,[],'warm navigation mount errors');
      results.push({device:name,view,cold,warm:{rounds,raw:warm,ms:stats(warm.map(x=>x.ms))},
        heap:{before,after,growthPercent:100*(after.usedBytes-before.usedBytes)/before.usedBytes},
        hiddenWorldRenderDelta:last.map((v,i)=>v-first[i]),frames});
    }finally{await page.close()}
  }
  const value={schemaVersion:1,mode:full?'full':'quick',environment:{...environment(),browser:browser.version()},stagedHash:staged.hash,stagedFiles:staged.files,
    method:{readiness:'visible mounted panel + two requestAnimationFrame callbacks; proxy, not first meaningful paint',externalNetwork:'blocked',httpCache:'disabled; warm means already mounted in same document',randomSeed:246813579,samples,durationMs:duration,warmupMs:warmup,renderSamples:'world scene dataset counters sampled by rAF; shared scheduler callback wall time and owner-frame intervals captured separately; 16.7ms diagnostic threshold, not a blocking budget'},results};
  report(output,value);
  console.log('BROWSER_BASELINE '+JSON.stringify(results.map(r=>({device:r.device,cold:r.cold.map(c=>({tab:c.tab,readyMs:Math.round(c.readyMs),jsEncodedBytes:c.resources.filter(x=>x.path.split('?')[0].endsWith('.js')).reduce((a,x)=>a+x.encodedBytes,0)})),warmP95Ms:r.warm.ms.p95,heapGrowthPercent:r.heap.growthPercent,hiddenWorldRenderDelta:r.hiddenWorldRenderDelta,frames:r.frames.map(f=>({tab:f.tab,mode:f.mode,p95:f.intervalMs.p95,renderP95:f.renderMs.p95,callbackP95:f.scheduler.callbackMs.p95,ownerIntervalP95:f.scheduler.ownerFrameIntervalMs.p95,overBudgetFrames:f.scheduler.overBudgetFrames,multiCallbackFrames:f.scheduler.multiCallbackFrames,droppedSamples:f.scheduler.droppedSamples}))}))));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
