// Choose which parts of the publish checks a change needs.
//
// A change that stays inside one screen's own folder is checked by the parts that visit that
// screen, plus `routes`, which opens every screen once. Anything shared, anything unknown, and
// anything this file cannot read with certainty runs every part: the answer errs toward more.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { READER_PARTS, PUBLISH_PARTS, SCENE_SCRIPTS } from '../../scripts/smoke-parts.mjs';
import { publicFiles } from './stage-site.mjs';

const SCREENS='apps/reader/src/experiences';
const CONTRACT='scripts/smoke-reader-routes.mjs';
// Observation data is checked by its own schema validation on every run, as in validation-receipt.mjs.
const OBSERVED=new Set(['analytics/latest.json','analytics/history.json']);
const read=(root,path)=>readFileSync(join(root,path),'utf8');
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// The Reader contract cut at its `// part:name` marks: the text of each part, and everything outside them.
export function splitParts(text){
  const parts=new Map(),outside=[];let open=null;
  for(const line of text.split('\n')){
    const mark=line.match(/\/\/ part:(\w+)$/);
    if(!mark){(open?parts.get(open):outside).push(line);continue}
    if(!open){if(parts.has(mark[1]))throw Error('Part opened twice: '+mark[1]);open=mark[1];parts.set(open,[]);}
    else{if(open!==mark[1])throw Error('Part '+open+' closed as '+mark[1]);open=null}
  }
  if(open)throw Error('Part never closed: '+open);
  return {outside:outside.join('\n'),parts:new Map([...parts].map(([name,lines])=>[name,lines.join('\n')]))};
}

function sources(root,dir){
  return readdirSync(join(root,dir),{withFileTypes:true}).flatMap(e=>{
    const path=dir+'/'+e.name;
    return e.isDirectory()?sources(root,path):/\.(js|mjs|css|html)$/.test(e.name)?[path]:[];
  });
}
// A screen folder is its own when no browser source outside it reaches into it. The registry
// (app/experiences.js) and the pack declarations (packs/) name every screen, so they do not count.
export function ownFolders(root){
  const folders=readdirSync(join(root,SCREENS),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name);
  const shared=new Set();
  for(const path of [...sources(root,'apps/reader'),...(existsSync(join(root,'packages'))?sources(root,'packages'):[])]){
    if(path==='apps/reader/src/app/experiences.js'||path.startsWith('apps/reader/src/packs/'))continue;
    const inside=path.startsWith(SCREENS+'/')?path.slice(SCREENS.length+1).split('/')[0]:null,text=read(root,path);
    for(const name of folders){
      if(name===inside)continue;
      const reach=inside?new RegExp('(?:experiences|\\.\\.)/'+escape(name)+'/'):new RegExp('experiences/'+escape(name)+'/');
      if(reach.test(text))shared.add(name);
    }
  }
  return folders.filter(name=>!shared.has(name));
}
// Which parts visit a screen: the parts whose text names one of the screen's ids as '#id' or a quoted 'id'.
// A name that also means something else (map, section) only adds parts, never removes one.
export function partsFor(ids,contract,scenes){
  const named=text=>ids.some(id=>new RegExp('[\'"`#]'+escape(id)+'(?![\\w-])').test(text));
  const parts=new Set(['routes']);
  for(const [name,text] of splitParts(contract).parts)if(named(text))parts.add(name);
  if(scenes.some(named))parts.add('scenes');
  return parts;
}
export async function screenIds(root){
  const {EXPERIENCES}=await import(pathToFileURL(join(root,'apps/reader/src/app/experiences.js')).href);
  const ids=new Map();
  for(const e of EXPERIENCES){
    const folder=String(e.load).match(/experiences\/(\w+)\//)?.[1];
    if(!folder)throw Error('No source folder for screen: '+e.id);
    ids.set(folder,[...(ids.get(folder)??[]),e.id]);
  }
  return ids;
}

// changed: paths changed since the site last published. previousContract: the Reader contract at that commit.
export async function selectChecks(root,changed,previousContract){
  const all=reason=>({parts:[...PUBLISH_PARTS],full:true,reason});
  if(!Array.isArray(changed))return all('the last published commit is unknown');
  const staged=new Set(publicFiles(root,JSON.parse(read(root,'config/public-site-layout.json'))).map(f=>f.source));
  const own=new Set(ownFolders(root)),ids=await screenIds(root);
  const contract=read(root,CONTRACT),scenes=SCENE_SCRIPTS.map(s=>read(root,'scripts/'+s));
  const parts=new Set(),why=[];
  for(const path of changed){
    if(OBSERVED.has(path))continue;
    // Not part of the site, and covered by the model tests: documents and the node tests themselves.
    if(!staged.has(path)&&(/\.md$/.test(path)||/^tests\/[^/]+\.test\.mjs$/.test(path)))continue;
    if(path===CONTRACT){
      if(typeof previousContract!=='string')return all('the Reader contract is new');
      let before,after;
      try{before=splitParts(previousContract);after=splitParts(contract)}catch{return all('the Reader contract had no parts before')}
      if(before.outside!==after.outside||[...before.parts.keys()].join()!==[...after.parts.keys()].join())return all('the shared lines of the Reader contract changed');
      for(const [name,text] of after.parts)if(before.parts.get(name)!==text){parts.add(name);why.push(name+': its checks changed')}
      continue;
    }
    const scene=SCENE_SCRIPTS.find(s=>path==='scripts/'+s);
    if(scene){parts.add('scenes');why.push('scenes: '+scene+' changed');continue}
    const folder=path.startsWith(SCREENS+'/')?path.slice(SCREENS.length+1).split('/')[0]:null;
    if(!folder||!own.has(folder)||!ids.has(folder)||!existsSync(join(root,path)))return all('shared or unknown: '+path);
    for(const part of partsFor(ids.get(folder),contract,scenes)){parts.add(part)}
    why.push(folder+': '+path);
  }
  if(parts.size)parts.add('routes');
  return {parts:PUBLISH_PARTS.filter(p=>parts.has(p)),full:false,reason:why.length?why.join('; '):'nothing that reaches the site or its checks changed'};
}

function changedSince(root,base){
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,stdio:['ignore','pipe','ignore']});
  if(!/^[a-f0-9]{40}$/.test(base))return {};
  try{
    git(['merge-base','--is-ancestor',base,'HEAD']);
    const changed=git(['diff','--name-only','-z','--no-renames',base,'HEAD']).split('\0').filter(Boolean);
    let previousContract=null;
    try{previousContract=git(['show',base+':'+CONTRACT])}catch{}
    return {changed,previousContract};
  }catch{return {}}
}

// The commit of the latest successful Pages deployment, or '' when it cannot be read.
export async function publishedCommit(){
  const repo=process.env.GITHUB_REPOSITORY,token=process.env.GH_TOKEN;
  if(!repo||!token)return '';
  const get=async path=>{
    const res=await fetch('https://api.github.com/repos/'+repo+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'vivia-publish-checks'}});
    if(!res.ok)throw Error('GitHub answered '+res.status);
    return res.json();
  };
  try{
    for(const d of await get('/deployments?environment=github-pages&per_page=10')){
      const [latest]=await get('/deployments/'+d.id+'/statuses?per_page=1');
      if(latest?.state==='success')return d.sha;
    }
  }catch(error){console.log('CHECK_SELECTION_BASE_UNKNOWN '+error.message)}
  return '';
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  // node tools/build/select-checks.mjs <commit | --published | --all>
  // --published asks GitHub which commit is on Pages; --all, or a commit that cannot be used, runs every part.
  const root=process.cwd(),arg=process.argv[2]??'--all';
  const base=arg==='--published'?await publishedCommit():arg==='--all'?'':arg;
  const {changed,previousContract}=changedSince(root,base);
  const chosen=await selectChecks(root,changed,previousContract);
  if(chosen.parts.some(p=>!PUBLISH_PARTS.includes(p))||chosen.parts.some(p=>p!=='scenes'&&!READER_PARTS.includes(p)))throw Error('Unknown part chosen');
  if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'parts='+JSON.stringify(chosen.parts)+'\n',{flag:'a'});
  console.log('CHECK_SELECTION '+JSON.stringify({base:base||null,changed:changed?.length??null,...chosen}));
}
