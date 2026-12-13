// Read-only GitHub Actions historical timings; aggregate metadata only.
import { report, environment } from './shared.mjs';
const repo=process.env.GITHUB_REPOSITORY, token=process.env.GITHUB_TOKEN;
const names=['observe.yml','sync-scrapbox.yml','knowledge-gardener.yml','publication-verification.yml'];
const seconds=(a,b)=>a&&b?(Date.parse(b)-Date.parse(a))/1000:null;
const output=process.argv[2]??'benchmark-results/workflow-timing.json';
async function api(path){
  const response=await fetch('https://api.github.com/repos/'+repo+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('GitHub API HTTP '+response.status);
  return response.json();
}
const workflows=[];
if(!repo||!token||!/^[\w.-]+\/[\w.-]+$/.test(repo)){
  report(output,{schemaVersion:1,status:'unavailable',reason:'GITHUB_REPOSITORY or token missing'});process.exit(0);
}
for(const name of names){
  try{
    const result=await api('/actions/workflows/'+name+'/runs?event=schedule&status=completed&per_page=5');
    const runs=[];
    for(const r of result.workflow_runs??[]){
      const data=await api('/actions/runs/'+r.id+'/jobs?per_page=100');
      if(data.total_count>100)throw Error('Job list exceeds first page');
      runs.push({id:r.id,conclusion:r.conclusion,headSha:r.head_sha,queueSeconds:seconds(r.created_at,r.run_started_at),jobs:data.jobs.map(j=>({name:j.name,conclusion:j.conclusion,seconds:seconds(j.started_at,j.completed_at),steps:j.steps?.map(s=>({name:s.name,conclusion:s.conclusion,seconds:seconds(s.started_at,s.completed_at)}))}))});
    }
    workflows.push({name,status:runs.length?'observed':'no_completed_scheduled_runs',runs});
  }catch(e){workflows.push({name,status:'unavailable',reason:e.message})}
}
report(output,{schemaVersion:1,environment:environment(),method:'Latest five completed scheduled runs per workflow; execution duration is per job/step, not billed minutes.',workflows});
console.log('WORKFLOW_BASELINE '+JSON.stringify(workflows.map(w=>({name:w.name,status:w.status,runs:w.runs?.map(r=>({id:r.id,conclusion:r.conclusion,queueSeconds:r.queueSeconds,jobSeconds:r.jobs.map(j=>j.seconds)}))}))));
