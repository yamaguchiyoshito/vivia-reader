// Exact paired renderer comparison. Synthetic public-only geometry; no external network.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import {environment,manifest,report,stats} from '../benchmark/shared.mjs';

const [before,after,output,baseSha]=process.argv.slice(2);
if(!before||!after||!output||!baseSha)throw Error('Usage: terrain-depth-compare.mjs BASE_SITE CANDIDATE_SITE OUTPUT BASE_SHA');
const roots={before:resolve(before),after:resolve(after)};
const inventories=Object.fromEntries(Object.entries(roots).map(([key,root])=>[key,manifest(root)]));
const allowed=new Set(['index.html','app.js','experience-registry.js','wandering.js','wandering-renderer.js']);
const unchanged=side=>inventories[side].files.filter(file=>!allowed.has(file.path));
assert.deepEqual(unchanged('before'),unchanged('after'),'Only the wandering renderer and version chain may change in the staged site');
const mime={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8'};
const server=createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/harness.html'){res.writeHead(200,{'Content-Type':mime['.html']});res.end('<!doctype html><title>Terrain depth comparison</title>');return}
  const [,side,...parts]=pathname.split('/'),root=roots[side];
  if(!root)throw Error('unknown side');
  const file=resolve(root,parts.join('/'));
  if(!file.startsWith(root+sep))throw Error('invalid path');
  res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Cache-Control':'no-store'});
  res.end(readFileSync(file));
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const results=[];
 for(const view of [{name:'desktop',width:1440,height:720},{name:'mobile',width:390,height:650}]){
  const page=await browser.newPage({viewport:{width:view.width,height:view.height},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  try{
   await page.goto(origin+'/harness.html');
   const result=await page.evaluate(async({width,height})=>{
    const [{makeLandscapeRenderer:old},{makeLandscapeRenderer:next},{createWalk}]=await Promise.all([
      import('/before/wandering-renderer.js?v=vds0150-landscape5'),
      import('/after/wandering-renderer.js?v=vds0150-landscape5-r04e2b'),
      import('/after/wandering-model.js?v=vds0150-landscape5')
    ]);
    const walk=createWalk({pages:[]},42),world=walk.space,pose={...walk.camera};
    walk.move(1.15,1000,true);const otherPose={...walk.camera};
    const second=createWalk({pages:[]},1234);
    const make=(renderer,w,h)=>{
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      return {canvas,ctx:canvas.getContext('2d'),renderer:renderer()};
    };
    function render(target,w,h,cam,space,time,moving=false){
      if(target.canvas.width!==w)target.canvas.width=w;
      if(target.canvas.height!==h)target.canvas.height=h;
      const start=performance.now();target.renderer.render(target.ctx,w,h,cam,space,time,false,moving);
      return performance.now()-start;
    }
    function equal(a,b,w,h,label){
      const x=new Uint32Array(a.ctx.getImageData(0,0,w,h).data.buffer),y=new Uint32Array(b.ctx.getImageData(0,0,w,h).data.buffer);
      for(let i=0;i<x.length;i++)if(x[i]!==y[i])throw Error(label+' pixel mismatch at '+i);
      for(let py=1;py<12;py++)for(let px=1;px<12;px++)for(const depth of [1,4,8,16,24,32]){
        const p={x:w*px/12,y:h*py/12,depth};
        if(a.renderer.visible(w,h,p)!==b.renderer.visible(w,h,p))throw Error(label+' visibility mismatch');
      }
    }
    const a=make(old,width,height),b=make(next,width,height);
    const cases=[
      {label:'initial',cam:pose,space:world,t:0,w:width,h:height},
      {label:'time only',cam:pose,space:world,t:.25,w:width,h:height,hit:true},
      {label:'wind change',cam:pose,space:world,t:3,w:width,h:height,hit:true},
      {label:'camera change',cam:otherPose,space:world,t:3.25,w:width,h:height},
      {label:'moving',cam:otherPose,space:world,t:3.5,w:width,h:height,moving:true},
      {label:'resize',cam:otherPose,space:world,t:4,w:Math.round(width*.8),h:Math.round(height*.8)},
      {label:'new world',cam:{...second.camera},space:second.space,t:4.25,w:width,h:height},
      {label:'new world time only',cam:{...second.camera},space:second.space,t:4.5,w:width,h:height,hit:true}
    ];
    const checks=[];
    for(const c of cases){
      const prior=b.renderer.terrainDepthStats;
      render(a,c.w,c.h,c.cam,c.space,c.t,c.moving);render(b,c.w,c.h,c.cam,c.space,c.t,c.moving);
      equal(a,b,c.w,c.h,c.label);
      const after=b.renderer.terrainDepthStats;
      if(after.hits-prior.hits!==(c.hit?1:0)||after.builds-prior.builds!==(c.hit?0:1))throw Error('Invalid reuse: '+c.label+' '+JSON.stringify({prior,after}));
      if(after.bytes>1080*620*4)throw Error('Depth cache bound exceeded');
      checks.push({label:c.label,pixels:c.w*c.h,occlusionChecks:726,hit:!!c.hit});
    }
    const raw={before:[],after:[]},repetitions=3,frames=12;
    for(let i=0;i<repetitions;i++){
      const targets={before:make(old,width,height),after:make(next,width,height)};
      for(const target of Object.values(targets))for(const t of [0,.25,.5])render(target,width,height,pose,world,t);
      for(let f=0;f<frames;f++){
        const t=.75+f*.25;
        for(const side of (i+f)%2===0?['before','after']:['after','before'])raw[side].push(render(targets[side],width,height,pose,world,t));
      }
      const counters=targets.after.renderer.terrainDepthStats;
      if(counters.builds!==1||counters.hits!==frames+2)throw Error('Stationary sample did not reuse terrain: '+JSON.stringify(counters));
      equal(targets.before,targets.after,width,height,'last timed frame');
    }
    return {seed:world.seed,checks,raw,repetitions,frames,cache:b.renderer.terrainDepthStats};
   },view);
   assert.deepEqual(errors,[]);
   const a=stats(result.raw.before),b=stats(result.raw.after);
   const row={view,...result,beforeMs:a,afterMs:b,p95ReductionPercent:100*(1-b.p95/a.p95)};
   results.push(row);
   console.log('TERRAIN_DEPTH_COMPARE '+JSON.stringify({view:view.name,checks:result.checks.length,pixelsEqual:true,occlusionEqual:true,beforeP95:a.p95,afterP95:b.p95,reductionPercent:row.p95ReductionPercent,cache:result.cache}));
  }finally{await page.close()}
 }
 report(output,{schemaVersion:1,baseSha,environment:{...environment(),browser:browser.version()},stagedHashes:Object.fromEntries(Object.entries(inventories).map(([k,v])=>[k,v.hash])),method:{seed:42,secondSeed:1234,syntheticPages:0,frameStepSeconds:.25,repetitions:3,framesPerRepetition:12,warmupFrames:3,timing:'renderer wall time; paired alternating calls; excludes readback and world/ground initialization',equivalence:'exact CSS canvas RGBA and sampled occlusion at fixed pose/time',externalNetwork:'blocked'},results});
}finally{await browser?.close();await new Promise(r=>server.close(r))}
