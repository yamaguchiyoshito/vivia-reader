// Replay the same anonymous, synthetic Cosense snapshots through two Reader checkouts.
// No live calls, recorded project data, response bodies or URLs in test output.
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readdirSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const json=value=>JSON.stringify(value)+'\n';
const hash=value=>createHash('sha256').update(value).digest('hex');
class Mismatch extends Error {}
function check(ok,message){if(!ok)throw new Mismatch(message)}
const id=n=>String(n).padStart(24,'0');
const title='川 / 空?#',marker='元のChatGPT会話';
const list='/api/pages/vivia?sort=created&limit=100&skip=',titles='/api/pages/vivia/search/titles';
const detail='/api/pages/v2/vivia/',cursor='a+/=';
function corpus(delta){
  const row=(n,name,body,links=[],updated=100)=>({
    page:{id:id(n),title:name,updated,created:10+n,commitId:'c'+updated,descriptions:[],linked:n===2?1:0},
    lines:[name,...body].map((text,i)=>({id:'row'+n+'-'+i,text})),links
  });
  return [
    row(1,title,[delta?'明け方の光で川の色が新しく見える。':'水鳥の動きに合わせて川面の色が変わる。',
      delta?'[雲]が流れる。':'[水面]が光る。',marker],delta?['雲']:['水面'],delta?200:100),
    row(2,'水面',['木々の影は日暮れとともに伸びていく。']),
    delta?row(4,'雲',['昼間の風が次の季節を連れてくる。']):row(3,'霧',['深い谷を朝の霧が覆い始めた。']),
    row(5,'settings',['このページは同期の対象に含めない。'])
  ];
}

// Split both indexes. Only mutate replies, never the input snapshots.
function replay(fetchJSON,delta,fault){
  const rows=corpus(delta),trace=[],bodies=[];
  let scans=0;
  const transport=async(url,options)=>{
    const headers=new Headers(options.headers),path=String(url).slice('https://scrapbox.io'.length);
    check(String(url)==='https://scrapbox.io'+path&&(options.method??'GET')==='GET'&&
      options.redirect==='error'&&!options.body&&!headers.has('authorization')&&!headers.has('cookie'),'request policy changed');
    trace.push([path,headers.get('accept'),headers.get('user-agent')]);
    check(trace.length<30,'request bound exceeded');
    if(path===list+'0'||path===list+'2'){
      const start=path===list+'0'?0:2;
      if(!start)scans++;
      const pages=rows.slice(start,start+2).map(r=>({...r.page}));
      if(fault==='moving'&&scans===2)pages[0].updated++;
      if(fault==='short'&&start)pages.length=0;
      if(fault==='duplicate'&&start)pages[0]=rows[0].page;
      return Response.json({count:rows.length,pages});
    }
    if(path===titles||path===titles+'?followingId='+encodeURIComponent(cursor)){
      const start=path===titles?0:2;
      const data=rows.slice(start,start+2).map(({page,links})=>({...page,links}));
      if(fault==='missing-link'&&!start)data.shift();
      return Response.json(data,{headers:!start||fault==='cycle'?{'X-Following-Id':cursor}:{}});
    }
    const row=rows.find(r=>detail+encodeURIComponent(r.page.title)===path);
    check(row&&row.page.id!==id(5),'unexpected article request');
    bodies.push(row.page.id);
    if(fault==='denied')return new Response(null,{status:403});
    const data=structuredClone({...row.page,lines:row.lines});
    if(fault==='stale')data.updated++;
    if(fault==='commit')data.commitId='other';
    if(fault==='line')delete data.lines[1].id;
    return Response.json(data);
  };
  return {trace,bodies,options:{get:path=>fetchJSON(path,transport),wait:async ms=>{trace.push(ms)},now:()=>delta?3000:2000}};
}

function files(root){
  return readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>{
    const path=join(e.parentPath,e.name);
    return [path.slice(root.length),readFileSync(path,'utf8')];
  }).sort(([a],[b])=>a.localeCompare(b));
}
function initialize(root){
  mkdirSync(join(root,'data'));mkdirSync(join(root,'editorial'));
  writeFileSync(join(root,'data/catalog.json'),json([{id:id(1),title,station:true,links:[]}]));
  for(const name of ['landscape','railway'])
    writeFileSync(join(root,'editorial',name+'-history.json'),json({schemaVersion:1,entries:[]}));
}
const failure={
  short:'Incomplete list',duplicate:'Invalid/duplicate list page',cycle:'Title index cursor loop',
  'missing-link':'Title index/list mismatch',stale:'Changed or inconsistent source',
  moving:'Public snapshot changed during collection',line:'Changed or inconsistent source',
  commit:'Changed or inconsistent source',denied:'HTTP 403'
};
async function run(api,root,kind,step){
  const seeds=kind==='seeds',delta=!['initial','warm'].includes(step);
  const {options,trace,bodies}=replay(api.fetchJSON,delta,step);
  const path=join(root,'editorial/seed-state.json');
  const previous=seeds?(step==='initial'?null:JSON.parse(readFileSync(path))):api.readPrevious(root);
  const old=json(previous),before=json(files(root));
  let result,failed=false;
  try{result=await (seeds?api.synchronize:api.synchronizeLibrary)(previous,options)}
  catch(error){
    if(error instanceof Mismatch)throw error;
    check(failure[step]&&error?.message?.startsWith(failure[step]),'unexpected failure type');
    failed=true;
  }
  const persist=['initial','warm','delta'].includes(step);
  // Seed sync checks the commit when present. The library requires per-line IDs.
  check(failed===!(persist||(seeds?step==='line':step==='commit')),'unexpected acceptance or rejection');
  check(old===json(previous)&&before===json(files(root)),'prior snapshot modified during collection');
  if(!failed){
    const expected=step==='warm'?[]:delta?[id(1),id(4)]:[id(1),id(2),id(3)];
    check(json(bodies)===json(expected),'incremental body set or order changed');
    const target=delta?id(4):id(2);
    if(seeds){
      const page=result.state.pages[id(1)],seed=result.library.seeds.find(s=>s.articleId===id(1));
      check(seed&&seed.sourceHash===page.sourceHash&&seed.sourceCommit===page.commitId&&
        seed.lineId===(step==='line'?null:'row1-1')&&result.library.connections.edges[id(1)]?.[target]===null,
        'seed provenance or link changed');
      check(!result.state.pages[id(5)]&&(!delta||!result.state.pages[id(3)]),'seed exclusion or removal changed');
      if(persist)api.persistValidatedSync(path,result);
    }else{
      check(result.shelf.length===3&&result.connections.edges[id(1)]?.[target]?.[0]==='row1-2'&&
        !json(result).includes(marker)&&Object.keys(result.articles).every(key=>key===id(1)),'publication boundary changed');
      if(persist)api.writeLibrary(root,result);
    }
  }
  const output=files(root);
  if(!persist)check(json(output)===before,'failed snapshot replaced previous files');
  if(step==='denied')check(bodies.length===1,'permanent errors retried');
  if(!seeds)check(output.filter(([name])=>/\/\w{24}\.json$/.test(name)).length===1,'unreviewed article published');
  return {trace,result,output,failed};
}

let stage='setup';
const tmp=mkdtempSync(join(tmpdir(),'reader-public-replay-'));
try{
  check(process.argv.length===3,'expected one base checkout');
  const roots=[realpathSync(process.argv[2]),realpathSync(fileURLToPath(new URL('../../',import.meta.url)))];
  check(roots[0]!==roots[1],'distinct checkouts required');
  globalThis.fetch=async()=>{throw new Mismatch('unexpected network access')};
  const apis=await Promise.all(roots.map(async root=>{
    const load=name=>import(pathToFileURL(join(root,'scripts',name+'.mjs')));
    return {...await load('sync-library'),...await load('sync-scrapbox')};
  }));
  for(const kind of ['library','seeds']){
    const dirs=roots.map((_,i)=>mkdtempSync(join(tmp,kind+i)));
    dirs.forEach(initialize);
    const steps=['initial','warm','short','duplicate','cycle','missing-link','denied','stale','moving','line','commit','delta'];
    let refused=0;
    const evidence=[];
    for(const step of steps){
      stage=kind+' '+step;
      const [a,b]=await Promise.all(apis.map((api,i)=>run(api,dirs[i],kind,step)));
      check(json(a.trace)===json(b.trace),'request or wait sequence differs');
      check(json(a.result)===json(b.result)&&json(a.output)===json(b.output),'response or persisted bytes differ');
      if(a.failed)refused++;
      evidence.push(a);
    }
    console.log('PUBLIC_READER_EQUIVALENCE',kind,steps.length,'cases',refused,'refused',hash(json(evidence)));
  }
}catch(error){
  console.error('PUBLIC_READER_FAILED',stage,error instanceof Mismatch?error.message:'fixture or input error');
  process.exitCode=1;
}finally{rmSync(tmp,{recursive:true,force:true})}
