// Keep an older build from replacing a newer one on Pages.
//
// A run that finishes late (a re-run of failed jobs, a slow runner) would publish its own, older
// commit over the newer commit that is already on the site. So just before publishing, this asks
// which commit is on Pages. If that commit already contains the one built here and is not the same
// commit, publishing is skipped. Anything that cannot be read with certainty publishes, as before.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { publishedCommit } from './select-checks.mjs';

const SHA=/^[a-f0-9]{40}$/;
// built: the commit this run staged. published: the commit on Pages, or '' when unknown.
// contains(a,b): whether commit b has commit a in its history; it may throw when either is unknown here.
export function publishDecision(built,published,contains){
  if(!SHA.test(built??''))return {publish:true,reason:'the built commit is unknown'};
  if(!SHA.test(published??''))return {publish:true,reason:'the published commit is unknown'};
  if(built===published)return {publish:true,reason:'the same commit, staged again'};
  let behind;
  try{behind=contains(built,published)}catch{return {publish:true,reason:'the two commits cannot be compared here'}}
  return behind?{publish:false,reason:'Pages already has a newer commit: '+published}:{publish:true,reason:'the built commit is not behind the published one'};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  // node tools/build/publish-guard.mjs <built commit>
  const root=process.cwd(),built=process.argv[2]??'';
  const contains=(a,b)=>{
    // Exit 0: a is in b's history. Exit 1: it is not. Anything else (an unknown commit) throws.
    try{execFileSync('git',['merge-base','--is-ancestor',a,b],{cwd:root,stdio:'ignore'});return true}
    catch(error){if(error.status===1)return false;throw error}
  };
  const decision=publishDecision(built,await publishedCommit(),contains);
  if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'publish='+decision.publish+'\n',{flag:'a'});
  console.log('PUBLISH_GUARD '+JSON.stringify({built:built||null,...decision}));
  if(!decision.publish)console.log('::notice title=Not published::This run built '+built.slice(0,7)+', and '+decision.reason+'. The site keeps the newer one.');
}
