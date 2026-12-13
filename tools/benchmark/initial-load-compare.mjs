// Paired cold-load measurement against an exact staged base and candidate.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {environment,manifest,report,stats} from './shared.mjs';

const [before,after,output='benchmark-results/initial-load-comparison.json',baseSha]=process.argv.slice(2);
if(!before||!after||!baseSha)throw Error('Usage: initial-load-compare.mjs BASE_SITE CANDIDATE_SITE OUTPUT BASE_SHA');
const roots={before:resolve(before),after:resolve(after)},inventories=Object.fromEntries(Object.entries(roots).map(([id,root])=>[id,manifest(root)]));
const changed=new Set(['app.js','experience-registry.js','index.html']);
const unchanged=side=>inventories[side].files.filter(f=>!changed.has(f.path));
assert.deepEqual(unchanged('before'),unchanged('after'),'Comparison must use identical data, styles and scene modules');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const entries={shidoku:'reader.js',rail:'rail.js',map:'map.js',wandering:'wandering.js',rain:'rain.js',ripple:'ripple.js',shoreline:'shoreline.js',shoka:'shelf.js',trail:'trail.js',islands:'islands.js',discovery:'discovery.js',observe:'observe.js'};
const cache=new Map();
for(const [side,root] of Object.entries(roots))for(const file of inventories[side].files){
  const bytes=readFileSync(resolve(root,file.path));
  cache.set(side+'/'+file.path,{bytes,gzip:gzipSync(bytes)});
}
const server=createServer((req,res)=>{
  try{
    const [,side,...parts]=decodeURIComponent(new URL(req.url,'http://localhost').pathname).split('/');
    const root=roots[side],rel=parts.join('/')||'index.html';
    if(!root||!resolve(root,rel).startsWith(root+sep)||!cache.has(side+'/'+rel)){res.writeHead(404);res.end();return;}
    const file=cache.get(side+'/'+rel),compressed=/\bgzip\b/.test(req.headers['accept-encoding']??'');
    res.writeHead(200,{'Content-Type':mime[extname(rel)]??'application/octet-stream','Cache-Control':'no-store',...(compressed?{'Content-Encoding':'gzip'}:{}),'Vary':'Accept-Encoding'});
    res.end(compressed?file.gzip:file.bytes);
  }catch{res.writeHead(400);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
const repetitions=3,viewport={width:1440,height:900};
async function sample(side,tab){
  const page=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('mount failed'))errors.push(m.text())});
  page.on('request',req=>{const url=new URL(req.url());if(url.origin===origin&&url.pathname.startsWith('/'+side+'/'))requests.push(url.pathname.slice(side.length+2))});
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(()=>{let seed=246813579;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};performance.setResourceTimingBufferSize(4000)});
  try{
    const started=performance.now();
    await page.goto(origin+'/'+side+'/#'+tab,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(id=>{
      const p=document.getElementById(id);
      if(!p||p.hidden||!p.firstElementChild||p.firstElementChild.classList.contains('status'))return false;
      if(id==='observe')return !!p.querySelector('select')||p.textContent.includes('初回の観測データを収集中');
      if(id==='wandering')return !!p.querySelector('[data-walk-frame]');
      if(id==='shoreline')return !!p.querySelector('[data-shore-frame]');
      return p.firstElementChild.getBoundingClientRect().height>0;
    },tab,{timeout:30000});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const readyMs=performance.now()-started;
    // Include immediately scheduled module loads, independently of the readiness clock.
    await page.waitForTimeout(250);
    const resources=await page.evaluate(prefix=>performance.getEntriesByType('resource').filter(e=>e.name.startsWith(prefix)).map(e=>({
      path:new URL(e.name).pathname.slice(new URL(prefix).pathname.length),encodedBytes:e.encodedBodySize,decodedBytes:e.decodedBodySize,transferBytes:e.transferSize
    })),origin+'/'+side+'/');
    const js=resources.filter(r=>r.path.endsWith('.js'));
    const entrypoints=Object.entries(entries).filter(([,file])=>requests.includes(file)).map(([id])=>id);
    assert.ok(entrypoints.includes(tab),'missing selected entry '+side+' '+tab);
    if(side==='after')assert.deepEqual(entrypoints,[tab],'unrelated entrypoint requested');
    assert.deepEqual(errors,[],side+' '+tab);
    const jsEncodedBytes=js.reduce((sum,r)=>sum+r.encodedBytes,0);
    assert.ok(jsEncodedBytes>0,'missing resource timing');
    return {readyMs,jsEncodedBytes,jsRequests:requests.filter(p=>p.endsWith('.js')).length,entrypoints,resources};
  }finally{await page.close()}
}
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const rows=[];
  for(const tab of Object.keys(entries)){
    const values={before:[],after:[]};
    for(let i=0;i<repetitions;i++)for(const side of i%2===0?['before','after']:['after','before'])values[side].push(await sample(side,tab));
    const summarize=xs=>({jsEncodedBytes:stats(xs.map(x=>x.jsEncodedBytes)),jsRequests:stats(xs.map(x=>x.jsRequests)),readyMs:stats(xs.map(x=>x.readyMs)),entrypoints:xs[0].entrypoints});
    const a=summarize(values.before),b=summarize(values.after);
    assert.ok(b.jsEncodedBytes.p50<a.jsEncodedBytes.p50,'JS transfer regression on '+tab);
    rows.push({tab,before:a,after:b,savedBytes:a.jsEncodedBytes.p50-b.jsEncodedBytes.p50,savedPercent:100*(1-b.jsEncodedBytes.p50/a.jsEncodedBytes.p50),samples:values});
    console.log('LAZY_LOAD_ROUTE '+JSON.stringify({tab,beforeBytes:a.jsEncodedBytes.p50,afterBytes:b.jsEncodedBytes.p50,beforeRequests:a.jsRequests.p50,afterRequests:b.jsRequests.p50,beforeReadyMs:a.readyMs.p50,afterReadyMs:b.readyMs.p50,beforeEntrypoints:a.entrypoints,afterEntrypoints:b.entrypoints}));
  }
  report(output,{schemaVersion:1,baseSha,environment:{...environment(),browser:browser.version()},inventories:Object.fromEntries(Object.entries(inventories).map(([k,v])=>[k,v.hash])),method:{repetitions,viewport,deviceScaleFactor:1,reducedMotion:'reduce',seed:246813579,cache:'fresh context and no-store',network:'local gzip, external blocked',readiness:'visible panel plus two animation frames, then 250ms resource settle',sampleOrder:'alternating'},rows});
  console.log('LAZY_LOAD_COMPARISON '+JSON.stringify({routes:rows.length,repetitions,meanSavedPercent:rows.reduce((s,r)=>s+r.savedPercent,0)/rows.length,unrelatedEntrypoints:0}));
}finally{await browser?.close();await new Promise(r=>server.close(r))}
