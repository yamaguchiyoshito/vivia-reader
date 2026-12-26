// Optimistic, non-force publication of explicitly owned public state to main.
import { execFileSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { resolve, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const outputs=Object.freeze({
  observe:Object.freeze(['analytics/latest.json','analytics/history.json']),
  seeds:Object.freeze(['editorial/seed-state.json']),
  gardener:Object.freeze(['gardener/snapshot.json','gardener/latest.json','gardener/analysis-receipt.json','gardener/loops.json','gardener/loop-brief.json']),
  publication:Object.freeze(['publication/ledger.json']),
  library:Object.freeze(['data/shelf.json','data/connections.json','data/landscape.json','data/railway.json','data/strata.json','data/figures.json','data/volumes.json','data/galaxy.json','data/named-words.json','editorial/named-words-state.json','editorial/library-state.json','editorial/landscape-history.json','editorial/railway-history.json'])
});
// The library writer also refreshes the bodies of already tracked trial-reading articles.
const articleBody=/^data\/[a-f0-9]{24}\.json$/;
export const owns=(task,path)=>outputs[task].includes(path)||(task==='library'&&articleBody.test(path));
const messages={observe:'Record vivia views',seeds:'Sync public Scrapbox seed snapshot',
  gardener:'Record knowledge structure observation',publication:'Verify Observatory publication state',
  library:'Sync public Cosense library snapshot'};
const list=s=>s.split('\0').filter(Boolean);
const sha=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);

export function allowableChanges(task,paths){
  if(!Object.hasOwn(outputs,task))throw Error('Unknown public writer');
  const others=Object.keys(outputs).filter(name=>name!==task);
  return paths.every(p=>!(task==='gardener'&&p==='editorial/seed-state.json')&&others.some(name=>owns(name,p)));
}

export function persistMain(task,base,{cwd=process.cwd()}={}){
  if(!Object.hasOwn(outputs,task)||!sha(base))throw Error('Expected public writer and exact input commit');
  const root=realpathSync(cwd);
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}).trim();
  const raw=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
  if(git(['rev-parse','HEAD'])!==base)throw Error('Checkout does not match computation base');
  const allowed=outputs[task],dirty=list(raw(['diff','--name-only','-z','HEAD','--']));
  if(dirty.some(p=>!owns(task,p)))throw Error('Unexpected tracked changes in writer checkout');
  for(const p of allowed){
    const full=join(root,p);
    if(!full.startsWith(root+sep)||realpathSync(full)!==full||!lstatSync(full).isFile())throw Error('Missing or unsafe writer output: '+p);
  }
  // The target is fixed; no force push and no automatic replay of stale output.
  git(['fetch','--no-tags','origin','refs/heads/main']);
  const remote=git(['rev-parse','FETCH_HEAD']);
  try{git(['merge-base','--is-ancestor',base,remote])}catch{throw Error('Main no longer descends from computation base')}
  const changed=list(raw(['diff','--no-renames','--name-only','-z',base,remote,'--']));
  if(!allowableChanges(task,changed))throw Error('Stale public state or implementation; recompute from current main');
  git(['add','--',...new Set([...allowed,...dirty])]);
  const staged=list(raw(['diff','--cached','--name-only','-z','--']));
  if(staged.some(p=>!owns(task,p)))throw Error('Unexpected staged changes');
  if(!staged.length){
    if(remote!==base)git(['merge','--ff-only',remote]);
    return {task,status:'unchanged',base,main:remote};
  }
  git(['-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit','-m',messages[task]]);
  if(remote!==base){
    // Outputs are disjoint from all intervening changes. A race at push is
    // rejected by Git's fast-forward requirement; the next run recomputes.
    git(['-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','rebase','--onto',remote,base]);
  }
  const commit=git(['rev-parse','HEAD']);
  git(['push','origin','HEAD:refs/heads/main']);
  return {task,status:'published',base,main:commit};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{console.log('PUBLIC_PERSIST '+JSON.stringify(persistMain(process.argv[2],process.argv[3])))}
  catch(e){console.error('PUBLIC_PERSIST refused: '+e.message);process.exitCode=1}
}
