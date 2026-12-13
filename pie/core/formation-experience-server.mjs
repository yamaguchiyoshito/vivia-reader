// Private loopback experience. No file export, CORS, analytics or external assets.
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {PrivateStore,privateDirectory,keyFromHex} from './private-store.mjs';
import {experienceCatalog,experienceView,experienceEvidence,experienceReviews,experiencePrepareReview,experienceSubmitReview} from './formation-experience-model.mjs';
import {experienceLinkCatalog,experienceLinkView,experienceSubmitLinkReview} from './formation-link-experience.mjs';
const assets=new Map([
 ['/', ['index.html','text/html; charset=utf-8']],
 ['/app.mjs',['app.mjs','text/javascript; charset=utf-8']],
 ['/views.mjs',['views.mjs','text/javascript; charset=utf-8']],
 ['/styles.css',['styles.css','text/css; charset=utf-8']]
]);
const actions=new Map([
 ['/api/catalog',s=>experienceCatalog(s)],
 ['/api/link-catalog',s=>experienceLinkCatalog(s)],
 ['/api/links',(s,b)=>experienceLinkView(s,b)],
 ['/api/link-review',(s,b)=>experienceSubmitLinkReview(s,b,new Date().toISOString())],
 ['/api/view',(s,b)=>experienceView(s,b)],
 ['/api/evidence',(s,b)=>experienceEvidence(s,b)],
 ['/api/reviews',(s,b)=>experienceReviews(s,b)],
 ['/api/prepare',(s,b)=>experiencePrepareReview(s,b)],
 ['/api/review',(s,b)=>experienceSubmitReview(s,b,new Date().toISOString())]
]);
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"};
function reply(res,status,body,type='application/json; charset=utf-8'){
 res.writeHead(status,{...headers,'Content-Type':type});res.end(body);
}
const json=(res,status,body)=>reply(res,status,JSON.stringify(body));
async function bodyOf(req){
 const chunks=[];let bytes=0;
 for await(const chunk of req){bytes+=chunk.length;if(bytes>12*1024*1024)throw Error('Request too large');chunks.push(chunk)}
 const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('Invalid request body');
 return body;
}
function authorized(req,secret){
 const supplied=req.headers.authorization,expected='Bearer '+secret;
 return typeof supplied==='string'&&Buffer.byteLength(supplied)===Buffer.byteLength(expected)&&timingSafeEqual(Buffer.from(supplied),Buffer.from(expected));
}
export async function startFormationExperience(dir,key,{port=0}={}){
 const root=privateDirectory(dir);
 if(!Buffer.isBuffer(key)||key.length!==32||!Number.isSafeInteger(port)||port<0||port>65535)throw Error('Invalid local experience settings');
 const localKey=Buffer.from(key),secret=randomBytes(32).toString('hex');
 // Verify the key/store before opening the socket; do not hold writer lock
 // while the browser is idle. Every API operation takes the existing lock.
 try{const store=new PrivateStore(root,localKey);store.close()}catch(e){localKey.fill(0);throw e}
 const staticBodies=new Map([...assets].map(([url,[file,type]])=>[url,{type,body:readFileSync(new URL('../experience/'+file,import.meta.url))}]));
 let origin=null;
 const server=createServer({requestTimeout:30000,headersTimeout:10000,maxHeaderSize:8192},async(req,res)=>{
  try{
   if(!origin||req.headers.host!==new URL(origin).host||req.headers['sec-fetch-site']==='cross-site'){json(res,403,{error:'Access denied'});return}
   const asset=staticBodies.get(req.url);
   if(req.method==='GET'&&asset){reply(res,200,asset.body,asset.type);return}
   const action=actions.get(req.url);
   if(!action||req.method!=='POST'){json(res,404,{error:'Not found'});return}
   if(req.headers.origin!==origin||!authorized(req,secret)||req.headers['content-type']!=='application/json'){json(res,403,{error:'Access denied'});return}
   if(Number(req.headers['content-length']??0)>12*1024*1024){json(res,413,{error:'Request too large'});return}
   const body=await bodyOf(req),store=new PrivateStore(root,localKey);
   try{json(res,200,action(store,body))}finally{store.close()}
  }catch{if(!res.headersSent)json(res,400,{error:'Local operation failed. Check the selected snapshot, current build, review input or writer lock.'});else res.end()}
 });
 server.maxConnections=16;
 try{
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,'127.0.0.1',()=>{server.removeListener('error',fail);ok()})});
 }catch(e){localKey.fill(0);throw e}
 origin='http://127.0.0.1:'+server.address().port;
 return {origin,url:origin+'/#'+secret,close:async()=>{await new Promise((ok,fail)=>{server.close(e=>e?fail(e):ok());server.closeAllConnections()});localKey.fill(0)}};
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length!==2||args[0]!=='--store-dir')throw Error('Usage: node pie/core/formation-experience-server.mjs --store-dir /private/path');
 const key=keyFromHex(process.env.PIE_STORE_KEY_HEX);let app;
 try{app=await startFormationExperience(args[1],key)}finally{key.fill(0)}
 // This ephemeral bearer URL is intentionally printed to the local terminal
 // only. Do not send or capture terminal output in logs/CI.
 console.log('Open this private local URL (do not share): '+app.url);
 const stop=()=>app.close().catch(()=>{process.exitCode=1});
 process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(()=>{console.error('PIE local experience failed. Check private directory, key, and writer lock.');process.exitCode=1});
