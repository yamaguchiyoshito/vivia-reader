// Capture the actual candidate UI and a deterministic cross-shore timestack.
// Timestack is an accelerated renderer diagnostic, not an observed coastal record.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve(process.argv[2]??'_site'),out=resolve('review-dynamic');
await mkdir(out,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/dynamic-harness.html'){res.setHeader('Content-Type',mime['.html']);res.end('<!doctype html><html><meta charset="utf-8"><title>Dynamic swash diagnostic</title><canvas></canvas></html>');return}
 const path=resolve(root,'.'+pathname.replace(/\/$/,'/index.html'));if(!path.startsWith(root+sep))throw Error('outside root');
 res.setHeader('Content-Type',mime[extname(path)]??'application/octet-stream');res.end(await readFile(path))
 }catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port,report={live:[],diagnostic:null,notes:'Headless Chromium. Timestack uses the actual candidate renderer, fixed seed 42 and reduced 192x96 model grid, sampled at 10Hz for 600s accelerated scene time. Full and zoomed 120s/600s images share the same simulated sequence; separate film image shows thickness, not observed brightness. The vertical axis is fixed cross-shore scene distance, not metres. Not fitted to measured coastal imagery.'};
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 for(const width of [390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.addInitScript(()=>{Math.random=()=>42.1/0xffffffff});
   const start=Date.now();await page.goto(url+'/#shoreline');
   const stage=page.locator('#shoreline .world-stage');await stage.waitFor({state:'visible',timeout:20000});
   await stage.locator('canvas').first().waitFor({state:'visible'});
   const startupMs=Date.now()-start;
   await stage.screenshot({path:out+'/live-'+width+'-initial.png'});
   const timing=await stage.evaluate(async el=>{
    const begin=performance.now(),frames=[],draw=[],fronts=[],flows=[],white=[],active=[];let last=begin,key='';
    return new Promise(resolve=>{function tick(now){
     frames.push(now-last);last=now;
     if(el.dataset.shoreFrame&&el.dataset.shoreFrame!==key){
      key=el.dataset.shoreFrame;draw.push(+el.dataset.shoreRenderMs);fronts.push(+el.dataset.swashFront);flows.push(+el.dataset.swashFlow);white.push(+el.dataset.shoreWhite);active.push(+el.dataset.swashActive)
     }
     if(now-begin<10000)requestAnimationFrame(tick);
     else{
      const p=(a,q)=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?s[Math.ceil(s.length*q)-1]:null};
      resolve({rafP95Ms:p(frames.slice(1),.95),drawP95Ms:p(draw,.95),samples:draw.length,frontRange:[Math.min(...fronts),Math.max(...fronts)],flowRange:[Math.min(...flows),Math.max(...flows)],peakBrightFieldArea:Math.max(...white),overlapFrames:active.filter(a=>a>1).length,time:+el.dataset.shoreTime})
     }
    }requestAnimationFrame(tick)})
   });
   await stage.screenshot({path:out+'/live-'+width+'-10s.png'});
   report.live.push({width,startupMs,timing,errors});
   if(errors.length||timing.samples<10||!Number.isFinite(timing.peakBrightFieldArea))throw Error('live capture invalid at '+width);
  }finally{await page.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2))}
 }
 const page=await browser.newPage({viewport:{width:768,height:600},reducedMotion:'reduce'});
 try{
  await page.goto(url+'/dynamic-harness.html');
  await page.evaluate(async()=>{
   const {createWaveClock,projectShore}=await import('./shoreline-geometry.js?v=vds0200-memory1');
   const {createSurfaceFields}=await import('./shoreline-residue.js?v=vds0200-memory1');
   const {createShoreRenderer}=await import('./shoreline-renderer.js?v=vds0200-memory1');
   const clock=createWaveClock(42),field=createSurfaceFields(clock,42,192,96),renderer=createShoreRenderer();
   const canvas=document.querySelector('canvas');canvas.width=480;canvas.height=360;const ctx=canvas.getContext('2d',{willReadFrequently:true});
   const N=6001,images=[],csv=[],s=.5,active=new Float32Array(field.rows),episodes=[],rewet=[];
   for(const range of [[-4.2,.42],[-.25,.34],[-.25,.34]]){const c=document.createElement('canvas');c.width=N;c.height=220;const context=c.getContext('2d');images.push({c,context,image:context.createImageData(N,220),range})}
   const maps=images.map(({range})=>Array.from({length:220},(_,j)=>{const n=range[0]+(range[1]-range[0])*j/219;return {y:Math.max(0,Math.min(359,Math.round(projectShore(s,n,480,360).y))),row:Math.max(0,Math.min(field.rows-1,Math.round((n-field.nRange[0])/(field.nRange[1]-field.nRange[0])*(field.rows-1))))}}));
   window.reviewDynamic={batch(from,to){
    for(let i=from;i<=to;i++){
     const t=i/10,v=clock.sample(s,t);renderer.render(ctx,480,360,t,clock,field);
     const stripe=ctx.getImageData(240,0,1,360).data;
     const col=Math.round(s*(field.cols-1));let filmCount=0,filmMax=0,filmReach=-.42;
     for(let j=0;j<field.rows;j++){const k=j*field.cols+col,f=field.film[k];filmMax=Math.max(filmMax,f);const on=f>=.0015&&field.depth[k]===0;
      if(on){active[j]+=.1;filmCount++;filmReach=field.nRange[0]+(field.nRange[1]-field.nRange[0])*j/(field.rows-1)}
      else if(active[j]>0){(field.depth[k]>0?rewet:episodes).push(active[j]);active[j]=0}}
     for(let m=0;m<images.length;m++){const data=images[m].image.data;
      for(let j=0;j<220;j++){const p=(j*N+i)*4,k=maps[m][j].y*4;
       if(m<2){data[p]=stripe[k];data[p+1]=stripe[k+1];data[p+2]=stripe[k+2]}
       else{const h=field.film[maps[m][j].row*field.cols+col]/.012;data[p]=Math.round(25+210*h);data[p+1]=Math.round(45+186*h);data[p+2]=Math.round(40+168*h)}
       data[p+3]=255
      }
     }
     csv.push([t,v.front,v.tide,v.runup,v.retreat,v.velocity,v.flow,v.activeCount,v.group,renderer.whiteAreaRatio,filmMax,filmCount,filmReach].map(x=>Number(x).toFixed(6)).join(','))
    }
    return {to,time:field.time,white:renderer.whiteAreaRatio}
   },finish(){
    const pngs={};for(let m=0;m<images.length;m++){
     const {c,context,image}=images[m];context.putImageData(image,0,0);
     const name=['full','zoom','film'][m];pngs[name+'-600s']=c.toDataURL('image/png').split(',')[1];
     const crop=document.createElement('canvas');crop.width=1201;crop.height=c.height;crop.getContext('2d').drawImage(c,0,0,1201,c.height,0,0,1201,c.height);pngs[name+'-120s']=crop.toDataURL('image/png').split(',')[1];
    }
    const summarize=a=>{a=a.slice().sort((x,y)=>x-y);const q=v=>a.length?a[Math.floor((a.length-1)*v)]:null;return{count:a.length,p50:q(.5),p90:q(.9),p95:q(.95)}};
    return {pngs,csv:'seconds,front,mean,runup,retreat,front_velocity,parcel_flow,active_events,group,bright_field_area,film_max,film_cells,film_landward_reach\n'+csv.join('\n')+'\n',samples:csv.length,time:field.time,filmEpisodes:{drained:summarize(episodes),rewet:summarize(rewet),censored:summarize(Array.from(active).filter(x=>x>0))}}
   }}
  });
  for(let from=0;from<=6000;from+=50)await page.evaluate(([a,b])=>window.reviewDynamic.batch(a,b),[from,Math.min(6000,from+49)]);
  const result=await page.evaluate(()=>window.reviewDynamic.finish());
  for(const [name,png] of Object.entries(result.pngs))await writeFile(out+'/timestack-'+name+'.png',Buffer.from(png,'base64'));await writeFile(out+'/timestack-600s.csv',result.csv);
  await page.locator('canvas').screenshot({path:out+'/diagnostic-600s.png'});
  report.diagnostic={samples:result.samples,time:result.time,seed:42,modelGrid:[192,96],transectS:.5,nRange:[-4.2,.42],filmEpisodes:result.filmEpisodes};
 }finally{await page.close()}
}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser?.close();await new Promise(r=>server.close(r))}
