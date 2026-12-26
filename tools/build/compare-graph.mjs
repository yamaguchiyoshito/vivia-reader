// One public snapshot, two Reader checkouts. Report counts and digests only.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

if(process.argv.length<3||process.argv.length>4)
 throw Error('Usage: node tools/build/compare-graph.mjs <base-reader> [data-directory]');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const json=value=>JSON.stringify(value)+'\n';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const script='scripts/build-connections.mjs';
class ComparisonError extends Error {}
function check(ok,message){if(!ok)throw new ComparisonError(message)}
async function load(root){
 const {relationModel}=await import(pathToFileURL(join(root,'apps/reader/src/data/relations.js')));
 const {buildConnections,citation}=await import(pathToFileURL(join(root,script)));
 return {root,relationModel,buildConnections,citation};
}

// Serialize iterators in insertion order. JSON.stringify on a Map or Set alone loses its contents.
function model(api,books,connections,catalog=[],illustrations=[]){
 const args=structuredClone([books,connections,catalog,illustrations]);
 const {pages,byId,incoming,outgoing,readArticle}=api.relationModel(...args);
 check(byId instanceof Map&&incoming instanceof Set&&outgoing instanceof Map&&
  typeof readArticle==='function','relation API changed');
 check(pages.length===books.length&&byId.size===books.length,'page count differs');
 for(const [i,page] of pages.entries()){
  check(page.id===books[i].id&&byId.get(page.id)===page,'shelf order or page identity differs');
  const refs=outgoing.get(page.id);
  check(!refs||refs instanceof Map,'invalid outgoing references');
  check(json(page.links)===json([...(refs?.keys()??[])].map(id=>byId.get(id).title)),'link order differs');
 }
 check(json(args)===json([books,connections,catalog,illustrations]),'input mutated');
 return {pages,byId:[...byId.keys()],incoming:[...incoming],outgoing:[...outgoing].map(([id,refs])=>[id,[...refs]])};
}
function compareModel(apis,books,graph,catalog,illustrations){
 const [before,after]=apis.map(api=>model(api,books,graph,catalog,illustrations));
 check(json(before)===json(after),'ordered relation models differ');
 const refs=Object.entries(graph.edges).map(([id,targets])=>[id,Object.entries(targets)]);
 check(json(after.outgoing)===json(refs),'saved references or citations differ');
 const values=refs.flatMap(([,targets])=>targets.map(([,value])=>value));
 console.log('GRAPH_MODEL',after.pages.length,'pages',after.incoming.length,'incoming',refs.length,'sources',
  values.length,'edges',values.filter(Boolean).length,'saved citations sha256',sha(json(after)));
}

// railway.json is the published title index. Only linked membership, not the original
// counts, survives. Public catalog bodies retain text but not Cosense line IDs.
function fixture(data,books,graph,catalog){
 const index=read(join(data,'railway.json'));
 check(index.length===books.length&&index.every((p,i)=>p.id===books[i].id&&p.title===books[i].title),
  'rail index does not match shelf');
 const linked=new Set(graph.linked),metadata=books.map(({id})=>({id,linked:Number(linked.has(id))}));
 const bodies=new Map();
 for(const {id} of catalog){
  check(/^[a-f0-9]{24}$/.test(id),'invalid catalog entry');
  const file=join(data,id+'.json');
  if(!existsSync(file))continue;
  const {lines}=read(file);
  check(lines.every(text=>typeof text==='string'),'invalid public body');
  bodies.set(id,lines.map((text,i)=>({id:'line-'+i,text})));
 }
 return {books,index,metadata,bodies};
}
function build(api,input){
 const {books,index,metadata,bodies}=structuredClone(input);
 return api.buildConnections(books,index,metadata,id=>bodies.get(id)??[]);
}
function compareCitations(apis,{books,bodies},saved,built){
 const byId=new Map(books.map(p=>[p.id,p]));
 const topology=g=>[g.linked,Object.entries(g.edges).map(([from,refs])=>[from,Object.keys(refs)])];
 check(json(topology(saved))===json(topology(built)),'rebuilt edge or linked order differs');
 let reproduced=0,unavailable=0,unmatched=0;
 for(const [from,refs] of Object.entries(saved.edges))for(const [to,original] of Object.entries(refs)){
  const found=built.edges[from][to];
  for(const api of apis){
   const result=api.citation(bodies.get(from)??[],byId.get(to));
   check(json(result)===json(found),'citation API differs from builder');
  }
  if(!original)continue;
  if(!bodies.has(from))unavailable++;
  else if(found&&json(found.slice(1))===json(original.slice(1)))reproduced++;
  else unmatched++;
 }
 console.log('GRAPH_CITATIONS',reproduced,'matching contexts (synthetic line IDs)',unavailable,
  'without public body',unmatched,'unmatched contexts');
 check(!unmatched,'citation context differs despite available public body');
}

// Both CLIs resolve ../data/shelf.json from the script, even for an alternate snapshot.
// Give each an isolated copy so neither checkout nor its data needs to be modified.
function compareCli(apis,{books,index,metadata,bodies},expected){
 const tmp=mkdtempSync(join(tmpdir(),'vivia-graph-'));
 try{
  const titles=join(tmp,'titles.json'),pages=join(tmp,'pages.json'),articles=join(tmp,'articles');
  writeFileSync(titles,json(index));writeFileSync(pages,json({pages:metadata}));
  mkdirSync(articles);
  for(const [id,lines] of bodies)writeFileSync(join(articles,id+'.json'),json({lines}));
  for(const [i,{root}] of apis.entries()){
   const dir=join(tmp,String(i)),out=join(dir,'connections.json');
   mkdirSync(join(dir,'scripts'),{recursive:true});mkdirSync(join(dir,'data'));
   copyFileSync(join(root,script),join(dir,script));
   cpSync(join(root,'packages'),join(dir,'packages'),{recursive:true});
   writeFileSync(join(dir,'data/shelf.json'),json(books));
   execFileSync(process.execPath,[script,titles,pages,articles,out],{cwd:dir,stdio:'ignore',timeout:60000});
   check(readFileSync(out).equals(expected),'CLI bytes differ from builder');
  }
 }finally{rmSync(tmp,{recursive:true,force:true})}
}

function synthetic(apis){
 const books=[{id:'s',title:'Source'},{id:'a',title:'Ａ B'},{id:'b',title:'a_b'},{id:'c',title:'Ｃ'}];
 const index=books.map(p=>({...p,links:p.id==='s'?['Source','a_b','c','c','absent']:p.id==='c'?['a b']:[]}));
 const lines=['[Ｃ]','code:x','  [Ｃ]','table:x','  [Ｃ]','[[Ｃ]]','左 [Ｃ] 右','[a_b]'].map((text,i)=>({id:String(i),text}));
 const input={books,index,metadata:[...books,{id:'unknown',linked:1}],bodies:new Map([['s',lines]])};
 const expected={edges:{s:{b:['7','','a_b',''],c:['6','左','Ｃ','右']}},linked:[]};
 const missing={edges:{unknown:{a:null},s:{unknown:null,...expected.edges.s},a:{unknown:null}},linked:['a']};
 for(const api of apis){
  check(json(build(api,input))===json(expected),'normalization, self-link or citation case failed');
  const view=model(api,books,missing);
  check(json(view.incoming)===json(['a','b','c'])&&json(view.outgoing)===
   json([['s',Object.entries(expected.edges.s)],['a',[]]]),'missing-page case failed');
 }
 console.log('GRAPH_SYNTHETIC',books.length,'pages sha256',sha(json(expected)));
}

let stage='inputs';
try{
 const base=realpathSync(process.argv[2]),candidate=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
 check(base!==candidate,'a distinct base checkout is required');
 const data=realpathSync(process.argv[3]??join(base,'data'));
 const books=read(join(data,'shelf.json')),graph=read(join(data,'connections.json'));
 const catalog=read(join(data,'catalog.json')),illustrations=read(join(data,'landscape.json')).pages;
 check(books.length&&Object.keys(graph.edges).length,'empty graph fixture');
 stage='imports';
 const apis=await Promise.all([base,candidate].map(load));
 stage='relations';
 compareModel(apis,books,graph,catalog,illustrations);
 stage='rebuild';
 const input=fixture(data,books,graph,catalog);
 const [before,after]=apis.map(api=>build(api,input));
 const bytes=Buffer.from(json(before));
 check(bytes.equals(Buffer.from(json(after))),'rebuilt JSON differs');
 compareCitations(apis,input,graph,after);
 stage='CLI';
 compareCli(apis,input,bytes);
 console.log('GRAPH_REBUILT_API_CLI',input.bodies.size,'public bodies',bytes.length,'bytes sha256',sha(bytes));
 stage='synthetic';
 synthetic(apis);
}catch(error){
 const reason=['ENOENT','ERR_MODULE_NOT_FOUND','ETIMEDOUT'].includes(error?.code)?error.code:'input, validation or build error';
 console.error('GRAPH_FAILED',stage,error instanceof ComparisonError?error.message:reason);
 process.exitCode=1;
}
