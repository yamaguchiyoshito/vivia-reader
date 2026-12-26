// Compare both checkouts on one immutable input. Never log article text, IDs or paths.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const args=process.argv.slice(2),phase1=args.includes('--phase1');
const paths=args.filter(a=>a!=='--phase1');
if(paths.length<1||paths.length>2||paths.some(p=>p.startsWith('--')))
 throw Error('Usage: node tools/build/compare-knowledge.mjs <base-reader> [data-directory] [--phase1]');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const json=value=>JSON.stringify(value)+'\n';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const load=(root,path)=>import(pathToFileURL(join(root,path)));
const fragments='packages/knowledge/fragments/index.js';
class ComparisonError extends Error {}
const check=(ok,message)=>{if(!ok)throw new ComparisonError(message)};
function fragmentHash(text){
 let h=2166136261;
 for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
 return (h>>>0).toString(16).padStart(8,'0');
}

// Isolate the lazy Segmenter cache. Test body extraction and the runtime excerpt fallback.
function withoutSegmenter(root,data){
 const output=execFileSync(process.execPath,['--input-type=module','-e',`
  import {readFileSync} from 'node:fs';
  import {join} from 'node:path';
  import {pathToFileURL} from 'node:url';
  Intl.Segmenter=undefined;
  const [root,data]=process.argv.slice(1);
  const {buildFragmentIndex}=await import(pathToFileURL(join(root,'scripts/build-fragments.mjs')));
  const {excerptFallbackIndex}=await import(pathToFileURL(join(root,'${fragments}')));
  const {pages}=JSON.parse(readFileSync(join(data,'landscape.json'),'utf8'));
  process.stdout.write(JSON.stringify([buildFragmentIndex(data),excerptFallbackIndex(pages)]));
 `,root,data],{stdio:['ignore','pipe','ignore'],maxBuffer:32*1024*1024,timeout:60000});
 return JSON.parse(output);
}

// Verify the publishing CLIs, including final newlines and both seed filenames.
function verifyFiles(root,data,state,mode,expected){
 const dir=mkdtempSync(join(tmpdir(),'vivia-knowledge-'));
 try{
  const isIndex=mode==='fragments',script=isIndex?'build-fragments.mjs':'build-seeds.mjs';
  const out=join(dir,isIndex?'fragments.json':'seeds.json');
  const inputs=isIndex?[data]:[data,mode==='bootstrap'?join(dir,'absent.json'):state];
  execFileSync(process.execPath,[join(root,'scripts',script),...inputs,out],{cwd:root,stdio:'ignore',timeout:60000});
  check(readFileSync(out).equals(expected),'published bytes differ');
  if(!isIndex)check(readFileSync(join(dir,'seeds-fallback.json')).equals(expected),'mirror bytes differ');
 }finally{rmSync(dir,{recursive:true,force:true})}
}

let stage='inputs';
try{
 const base=realpathSync(paths[0]),candidate=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
 check(base!==candidate,'a distinct base checkout is required');
 const data=realpathSync(paths[1]??join(base,'data')),state=join(base,'editorial/seed-state.json');
 const {pages}=read(join(data,'landscape.json')),stored=new Map();
 for(const page of pages){
  if(!/^[a-f0-9]{24}$/.test(page.id))continue;
  const path=join(data,page.id+'.json'),excerpt=page.excerpt??'';
  const lines=existsSync(path)?read(path).lines.map(l=>typeof l==='string'?l:l.text):null;
  stored.set(page.id,{lines,excerpt,hash:sha(lines?JSON.stringify(lines):excerpt)});
 }
 console.log('KNOWLEDGE_INPUTS',pages.length,'pages',[...stored.values()].filter(p=>p.lines).length,'bodies');
 function verifySlice(item,fallback){
  const {articleId,source,line,start,end,text}=item,page=stored.get(articleId);
  const body=!fallback&&page?.lines;
  check(page&&source===(body?'stored-body':'stored-excerpt'),'incorrect source');
  check(body?Number.isInteger(line)&&line>0:line===null,'incorrect source line');
  const raw=body?body[line]:page.excerpt;
  check(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end-start===text.length&&
   raw?.slice(start,end)===text,'original slice differs');
  return page.hash;
 }
 stage='imports';
 const roots=[base,candidate];
 const [before,after]=await Promise.all(roots.map(async root=>({
  ...await load(root,'scripts/build-fragments.mjs'),...await load(root,'scripts/build-seeds.mjs'),
  ...await load(root,fragments),...await load(root,'packages/knowledge/seeds/model.js')
 })));
 function compare(expected,result,count,publish=false){
  const bytes=Buffer.from(json(expected));
  check(bytes.equals(Buffer.from(json(result))),'JSON bytes differ');
  if(publish)for(const root of roots)verifyFiles(root,data,state,stage,bytes);
  console.log('KNOWLEDGE_EQUIVALENCE',stage,count,bytes.length,'bytes sha256',sha(bytes));
 }
 function verifyIndex(label,expected,index,fallback=false){
  stage=label;
  check(json(index)===json(after.validateFragmentIndex(pages,index)),'validation changed index');
  const ids=new Set();
  for(const [id,items] of Object.entries(index.entries))for(const f of items){
   verifySlice(f,fallback);
   const n=Array.from(f.text).length;
   check(n>=18&&n<=60,'invalid fragment length');
   check(f.articleId===id&&!ids.has(f.id)&&
    f.id===[id,f.source,f.line??'excerpt',f.start,f.end,fragmentHash(f.text)].join(':'),'invalid fragment ID');
   ids.add(f.id);
  }
  check(ids.size>0&&(fallback?index.fallback===true:index.stats.total===ids.size),'invalid fragment count');
  if(phase1&&label==='fragments')check(ids.size===1443,'expected 1443 Phase 1 fragments');
  compare(expected,index,ids.size,label==='fragments');
 }
 stage='fragments';
 verifyIndex(stage,before.buildFragmentIndex(data),after.buildFragmentIndex(data));
 stage='excerpt-fallback';
 verifyIndex(stage,before.excerptFallbackIndex(pages),after.excerptFallbackIndex(pages),true);
 stage='without-segmenter';
 const [oldIndex,oldFallback]=withoutSegmenter(base,data),[index,fallback]=withoutSegmenter(candidate,data);
 verifyIndex(stage,oldIndex,index);
 verifyIndex('excerpt-fallback-without-segmenter',oldFallback,fallback,true);
 for(const mode of ['bootstrap','synced']){
  stage=mode;
  if(mode==='synced'&&!existsSync(state)){console.log('KNOWLEDGE_SKIPPED synced (no saved state)');continue}
  const sync=mode==='synced'?read(state):null;
  const build=api=>sync?api.buildLibrary(data,state):api.buildBootstrap(data);
  const expected=build(before),library=build(after);
  after.validateSeedLibrary(library);
  check(library.mode===mode&&library.stats.seeds===library.seeds.length,'invalid library mode or count');
  if(phase1&&!sync)check(library.seeds.length===1716,'expected 1716 Phase 1 bootstrap seeds');
  for(const seed of library.seeds){
   const {text,id,articleId}=seed,n=Array.from(text).length;
   check(n>=12&&n<=80,'invalid seed length');
   check(id==='seed-'+sha(articleId+'\0'+text).slice(0,32),'invalid seed ID');
   if(!sync)check(verifySlice(seed,false)===seed.sourceHash,'stored source hash differs');
   else{
    // The sync snapshot stores extracted records and provenance, not the full raw lines.
    const page=sync.pages[articleId];
    check(page?.id===articleId&&seed.source==='synced-body'&&seed.sourceHash===page.sourceHash&&
     seed.sourceUpdated===(page.updated??null)&&seed.sourceCommit===(page.commitId??null)&&
     page.seeds.some(s=>s.id===id&&json(s)===json(seed)),'saved seed or provenance differs');
   }
  }
  compare(expected,library,library.seeds.length,true);
 }
}catch(error){
 const reason=['ENOENT','ERR_MODULE_NOT_FOUND','ETIMEDOUT'].includes(error?.code)?error.code:'input, validation or build error';
 console.error('KNOWLEDGE_FAILED',stage,error instanceof ComparisonError?error.message:reason);
 process.exitCode=1;
}
