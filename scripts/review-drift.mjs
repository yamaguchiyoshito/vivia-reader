import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve(process.argv[2]??'_site'),out=resolve('review-drift');
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/\/$/,'/index.html'));if(!path.startsWith(root+sep))throw Error();res.setHeader('Content-Type',mime[extname(path)]??'application/octet-stream');res.end(await readFile(path))}catch{res.writeHead(404);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const report=[];
try{for(const width of [390,768,1440]){
 const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.addInitScript(()=>{Math.random=()=>42.1/0xffffffff});
 await page.goto('http://127.0.0.1:'+server.address().port+'/#shoreline');
 const stage=page.locator('#shoreline .world-stage');await stage.waitFor({state:'visible'});
 // Real clock and actual app, no production debug hooks. Wait for naturally occurring stages.
 const states=[];
 for(const phase of ['quiet','offscreen','entry','drifting','stranded']){
 await page.waitForFunction(p=>{const d=document.querySelector('#shoreline .world-stage')?.dataset;if(!d)return false;
  if(p==='offscreen')return d.driftPhase==='drifting'&&d.driftVisible==='false';
  if(p==='entry')return d.driftPhase==='drifting'&&d.driftVisible==='true';
  if(p==='drifting')return d.driftPhase==='drifting'&&Number(d.driftY)>.24;
  return d.driftPhase===p
 },phase,{timeout:240000});
 const state=await stage.evaluate(el=>({phase:el.dataset.driftPhase,time:Number(el.dataset.shoreTime),frame:Number(el.dataset.shoreRenderMs),serial:el.dataset.driftSerial,y:Number(el.dataset.driftY),length:Number(el.dataset.driftLength),visible:el.dataset.driftVisible}));
 await stage.screenshot({path:out+'/'+width+'-'+phase+'.png'});states.push(state)
 }
 const bottle=stage.getByRole('button',{name:'瓶を開封する'});await bottle.click();
 await page.locator('#shoreline .world-dialog[open] h2').waitFor({state:'visible'});
 await page.locator('#shoreline .world-dialog').getByRole('button',{name:'海へ戻す'}).click();
 report.push({width,states,errors});
 }finally{await page.close();await writeFile(out+'/report.json',JSON.stringify(report,null,2))}
}}finally{await browser.close();await new Promise(r=>server.close(r))}
if(report.some(r=>r.errors.length))process.exitCode=1;
