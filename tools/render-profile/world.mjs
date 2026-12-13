// Public-only Chromium render profiling. No source-site calls or runtime mutations in production.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {environment,manifest,report,stats} from '../benchmark/shared.mjs';

const root=resolve(process.argv[2]??'_site'),output=process.argv[3]??'benchmark-results/render-profile.json';
const inventory=manifest(root),duration=2000,full=process.argv.includes('--full'),repetitions=full?5:2,windowMs=full?10000:duration;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  try{
    const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html')));
    if(!path.startsWith(root+sep)){res.writeHead(403);res.end();return}
    const bytes=readFileSync(path);
    res.writeHead(200,{'Content-Type':mime[extname(path)]??'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const scenes=[['wandering','idle'],['wandering','moving'],['shoreline','idle'],['rain','idle'],['ripple','idle']];
const devices=[{name:'desktop',viewport:{width:1440,height:900},deviceScaleFactor:1},{name:'mobile-viewport',viewport:{width:390,height:844},deviceScaleFactor:2}];
const keys=['LayoutCount','LayoutDuration','RecalcStyleCount','RecalcStyleDuration','ScriptDuration','TaskDuration'];
function delta(a,b){const value=Object.fromEntries(keys.map(k=>[k,a[k]===undefined||b[k]===undefined?null:Math.max(0,b[k]-a[k])]));return value}
function summarizeCPU(profile){
  const byId=new Map(profile.nodes.map(n=>[n.id,n.callFrame])),counts=new Map();
  for(const id of profile.samples??[])counts.set(id,(counts.get(id)??0)+1);
  const total=profile.samples?.length??0;
  const rows=[...counts].map(([id,samples])=>{
    const f=byId.get(id),url=f?.url??'';
    let file=url;
    try{const parsed=new URL(url);if(parsed.origin===origin)file=parsed.pathname.slice(1)}catch{}
    return {function:f?.functionName||'(anonymous)',file,line:(f?.lineNumber??-1)+1,samples,percent:total?100*samples/total:0};
  }).sort((a,b)=>b.samples-a.samples);
  return {totalSamples:total,top:rows.slice(0,20),topPublicScripts:rows.filter(r=>r.file.endsWith('.js')&&!r.file.startsWith('http')).slice(0,15)};
}
async function ready(page,id){
  await page.waitForFunction(id=>{
    const p=document.getElementById(id);
    if(!p||p.hidden||!p.firstElementChild||p.firstElementChild.classList.contains('status'))return false;
    if(id==='wandering')return !!p.querySelector('[data-walk-frame]');
    if(id==='shoreline')return !!p.querySelector('[data-shore-frame]');
    return p.firstElementChild.getBoundingClientRect().height>0;
  },id,{timeout:30000});
}
async function measure(page,client,scene,mode){
  const getMetrics=async()=>Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const start=await getMetrics();
  const measured=await page.evaluate(async({scene,mode,duration})=>{
    const p=window.__renderProbe;p.reset();
    const begin=performance.now();
    const stage=document.querySelector('#'+scene+' .world-stage');
    const count=()=>Number(stage?.dataset.walkFrame??stage?.dataset.shoreFrame??0);
    const initial=count();
    let steps=0;
    const timer=mode==='moving'?setInterval(()=>{if(stage){stage.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));steps++}},100):null;
    try{await new Promise(r=>setTimeout(r,duration))}
    finally{if(timer!==null)clearInterval(timer)}
    const result=p.read();p.stop();
    return {...result,elapsedMs:performance.now()-begin,renderCount:count()-initial,inputSteps:steps};
  },{scene,mode,duration:windowMs});
  const end=await getMetrics();
  return {...measured,metrics:delta(start,end)};
}
let browser;
const results=[];
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  for(const device of devices)for(const [scene,mode] of scenes){
    const page=await browser.newPage({viewport:device.viewport,deviceScaleFactor:device.deviceScaleFactor,reducedMotion:'no-preference'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.addInitScript(()=>{
      let seed=246813579;
      Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
      // Instrument only while an explicit measurement window is open. These are
      // observed JS callback durations, not GPU presentation or compositor timing.
      let active=false,frames=[],intervals=[],rects={},last=null;
      const nativeRAF=window.requestAnimationFrame.bind(window),nativeRect=Element.prototype.getBoundingClientRect;
      window.requestAnimationFrame=callback=>nativeRAF(timestamp=>{
        if(!active)return callback(timestamp);
        const start=performance.now();
        if(last!==null&&timestamp>last)intervals.push(timestamp-last);
        last=timestamp;
        try{return callback(timestamp)}finally{frames.push(performance.now()-start)}
      });
      Element.prototype.getBoundingClientRect=function(){
        if(!active)return nativeRect.call(this);
        const name=this.classList.contains('world-stage')?'world-stage':this.classList.contains('word')?'word':this.classList.contains('pond')?'pond':'other';
        const start=performance.now(),value=nativeRect.call(this);
        const row=rects[name]??(rects[name]={count:0,ms:0});row.count++;row.ms+=performance.now()-start;
        return value;
      };
      window.__renderProbe={
        reset(){frames=[];intervals=[];rects={};last=null;active=true},
        stop(){active=false},
        read(){return {callbackMs:[...frames],intervalMs:[...intervals],rects:structuredClone(rects)}}
      };
    });
    try{
      const client=await page.context().newCDPSession(page);
      await client.send('Performance.enable');
      await page.goto(origin+'/#'+scene,{waitUntil:'domcontentloaded'});await ready(page,scene);
      await page.waitForTimeout(1000);
      const raw=[];
      for(let i=0;i<repetitions;i++)raw.push(await measure(page,client,scene,mode));
      // Sample CPU stacks separately: profiler overhead must not enter timing windows.
      await client.send('Profiler.enable');
      await client.send('Profiler.setSamplingInterval',{interval:1000});
      await client.send('Profiler.start');
      await page.evaluate(async({scene,mode,duration})=>{
        const stage=document.querySelector('#'+scene+' .world-stage');
        const timer=mode==='moving'?setInterval(()=>stage?.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true})),100):null;
        try{await new Promise(r=>setTimeout(r,duration))}
        finally{if(timer!==null)clearInterval(timer)}
      },{scene,mode,duration:windowMs});
      const {profile}=await client.send('Profiler.stop');
      await client.send('Profiler.disable');
      assert.deepEqual(errors,[],device.name+' '+scene+' '+mode);
      const callbacks=stats(raw.flatMap(x=>x.callbackMs)),intervals=stats(raw.flatMap(x=>x.intervalMs));
      assert.ok(callbacks.count>0,'No active frame callbacks in '+scene);
      const rectCalls=raw.reduce((sum,x)=>sum+Object.values(x.rects).reduce((n,r)=>n+r.count,0),0);
      const stageRects=raw.reduce((sum,x)=>sum+(x.rects['world-stage']?.count??0),0);
      const renderCount=raw.reduce((sum,x)=>sum+x.renderCount,0);
      const totalElapsed=raw.reduce((sum,x)=>sum+x.elapsedMs,0);
      const layoutMs=raw.every(x=>x.metrics.LayoutDuration!==null)?1000*raw.reduce((sum,x)=>sum+x.metrics.LayoutDuration,0):null;
      const cpu=summarizeCPU(profile);
      const row={device:device.name,scene,mode,callbacks,intervals,rectCalls,stageRects,renderCount,totalElapsed,layoutMs,cpu,raw};
      results.push(row);
      console.log('RENDER_PROFILE '+JSON.stringify({device:device.name,scene,mode,callbackP95Ms:callbacks.p95,intervalP95Ms:intervals.p95,callbacks:callbacks.count,rectCalls,stageRects,renderCount,totalElapsedMs:totalElapsed,layoutMs,topPublicScripts:cpu.topPublicScripts.slice(0,3)}));
    }finally{await page.close()}
  }
  report(output,{schemaVersion:1,environment:{...environment(),browser:browser.version()},artifactHash:inventory.hash,method:{repetitions,windowMs,warmupMs:1000,seed:246813579,network:'local staged artifact, external blocked',motion:'normal, ArrowUp each 100ms for moving scenario',timing:'instrumented native RAF callbacks and rectangle calls; CDP main-thread metrics; separate CPU sampling; not presentation FPS'},results});
  console.log('RENDER_PROFILE_COMPLETE '+JSON.stringify({scenarios:results.length,repetitions,windowMs}));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
