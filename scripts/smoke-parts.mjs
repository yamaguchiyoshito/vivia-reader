// The Reader browser contract is cut into named parts so that the publish workflow can run
// them on separate runners at the same time. Without VIVIA_SMOKE_PART every part runs, in order.
export const READER_PARTS=['routes','walk','shell','otherworld','depths','cities','maps','water','lifecycle','runtime'];
// The publish workflow's matrix: the Reader parts, and one runner for the smaller scene scripts.
export const PUBLISH_PARTS=['scenes',...READER_PARTS];
export function partSelector(value=process.env.VIVIA_SMOKE_PART??''){
  if(value&&!READER_PARTS.includes(value))throw Error('Unknown VIVIA_SMOKE_PART: '+value+' (known: '+READER_PARTS.join(', ')+')');
  return name=>{
    if(!READER_PARTS.includes(name))throw Error('Unknown part in the script: '+name);
    return !value||value===name;
  };
}

// The quick run, used when publishing: each check at the phone width only. The full run (no
// VIVIA_SMOKE_QUICK) keeps every width and is what the pre-merge preview workflow runs.
export const QUICK=process.env.VIVIA_SMOKE_QUICK==='1';
export const QUICK_WIDTH=390;
export function widths(list,quick=QUICK){
  if(!quick)return list;
  if(!list.includes(QUICK_WIDTH))throw Error('A check has no '+QUICK_WIDTH+' width for the quick run: '+list);
  return [QUICK_WIDTH];
}

// The scene scripts that are not part of the Reader contract; small enough to share one runner.
export const SCENE_SCRIPTS=['smoke-traces.mjs','smoke-zenji.mjs','smoke-kakkoku.mjs','smoke-foam.mjs','smoke-maze.mjs','smoke-seatrain.mjs','smoke-phase.mjs','smoke-front.mjs','smoke-ripple.mjs','smoke-world.mjs'];

// node scripts/smoke-parts.mjs <part> <staged site>: run one part of the publish checks.
import {spawnSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [part,site='_site']=process.argv.slice(2),here=dirname(fileURLToPath(import.meta.url));
  if(!PUBLISH_PARTS.includes(part)){console.error('Usage: smoke-parts.mjs <'+PUBLISH_PARTS.join('|')+'> [site]');process.exit(2)}
  const runs=part==='scenes'?SCENE_SCRIPTS.map(script=>({script,env:{}})):[{script:'smoke-reader-routes.mjs',env:{VIVIA_SMOKE_PART:part}}];
  for(const {script,env} of runs){
    const started=Date.now();
    const {status}=spawnSync(process.execPath,[resolve(here,script),site],{stdio:'inherit',env:{...process.env,...env}});
    console.log('SMOKE_PART '+JSON.stringify({part,script,seconds:Math.round((Date.now()-started)/1000),status}));
    if(status!==0)process.exit(status??1);
  }
}
