// Local feedback ledger for loop evaluations.
// Evaluations and the owner's decisions are personal evaluation history: they
// live in a private directory outside any Git checkout, never in this
// repository. Only an accepted evaluation with an owner-supplied manuscript
// can become an entry of the public approved manifest.
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync,realpathSync,chmodSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {evaluateLoops,buildBrief} from './loop-evaluation.mjs';
import {compile} from './publication-manager.mjs';

export const DECISIONS=Object.freeze(['accepted','held','known','rejected']);
const STORE_FILE='loop-feedback.json',NOTE_LIMIT=500;
const sha256=value=>createHash('sha256').update(value).digest('hex');
const emptyStore=()=>({schemaVersion:1,evaluations:{},decisions:[]});
// Feedback IDs carry the Japan-time date, like the existing manifest entries.
const jstDate=nowMs=>new Date(nowMs+9*3600*1000).toISOString().slice(0,10);

function assertStore(store){
 if(store?.schemaVersion!==1||!store.evaluations||typeof store.evaluations!=='object'||!Array.isArray(store.decisions))throw Error('Invalid loop feedback store');
 return store;
}
const evaluationId=(evaluation,producer)=>'le-'+sha256(JSON.stringify({
 binding:evaluation.binding,operation:evaluation.operation,producer,
 steps:evaluation.steps.map(({from,to,shift,inverts,anchor})=>({from,to,shift,inverts,anchor}))
})).slice(0,16);
const latestDecision=(store,id)=>store.decisions.findLast(d=>d.evaluationId===id)??null;
const usedFeedbackIds=(store,approved)=>new Set([...store.decisions.map(d=>d.feedbackId).filter(Boolean),...approved.entries.map(e=>e.id)]);

/**
 * Validates proposals against the current source and records the accepted
 * hypotheses. Recording the same evaluation again changes nothing.
 */
export function recordEvaluations(store,state,proposals,{nowMs}){
 assertStore(store);
 const result=evaluateLoops(state,proposals),evaluations={...store.evaluations};
 const added=[],duplicates=[];
 for(const evaluation of result.evaluations){
  const id=evaluationId(evaluation,result.producer);
  if(evaluations[id]){duplicates.push(id);continue}
  evaluations[id]={id,recordedAt:new Date(nowMs).toISOString(),sourceAsOf:result.sourceAsOf,producer:result.producer,proposedAt:result.proposedAt,evaluation};
  added.push(id);
 }
 return {store:{...store,evaluations},added,duplicates,rejected:result.rejected};
}

/**
 * Every recorded evaluation with its latest decision. An evaluation nobody
 * decided on stays "unevaluated"; it is never treated as rejected.
 * current=false means the loop or a member page changed after the evaluation.
 */
export function listEvaluations(store,state){
 assertStore(store);
 const currentBindings=new Set(buildBrief(state,{limit:Infinity,seedsPerArticle:0}).loops.map(l=>l.binding));
 return Object.values(store.evaluations).sort((a,b)=>a.recordedAt.localeCompare(b.recordedAt)||a.id.localeCompare(b.id)).map(record=>{
  const decision=latestDecision(store,record.id),{evaluation}=record;
  return {id:record.id,status:decision?.decision??'unevaluated',feedbackId:decision?.feedbackId??null,
   current:currentBindings.has(evaluation.binding),classes:evaluation.classes,
   titles:evaluation.articles.map(a=>a.title),operation:evaluation.operation};
 });
}

function nextFeedbackId(used,date){
 for(let n=1;n<=99;n++){
  const id=date+'-G'+String(n).padStart(2,'0');
  if(!used.has(id))return id;
 }
 throw Error('No free Gardener feedback ID for '+date);
}

/**
 * Appends the owner's decision. Accepting assigns a Feedback ID that is
 * unused in both the local ledger and the public manifest; an ID is never
 * reused, even if the acceptance is later withdrawn.
 */
export function decide(store,state,approved,id,decision,{nowMs,note=''}){
 assertStore(store);
 if(!DECISIONS.includes(decision))throw Error('Decision must be one of '+DECISIONS.join(', '));
 if(typeof note!=='string'||note.length>NOTE_LIMIT)throw Error('Malformed note');
 const record=store.evaluations[id];
 if(!record)throw Error('Unknown evaluation: '+id);
 const previous=latestDecision(store,id);
 if(previous?.decision===decision)throw Error('Evaluation is already '+decision);
 let feedbackId=null;
 if(decision==='accepted'){
  if(!listEvaluations(store,state).find(e=>e.id===id).current)throw Error('Stale evaluation: the loop or a member page changed; evaluate it again');
  feedbackId=nextFeedbackId(usedFeedbackIds(store,approved),jstDate(nowMs));
 }
 const entry={evaluationId:id,decision,feedbackId,decidedAt:new Date(nowMs).toISOString(),note};
 return {store:{...store,decisions:[...store.decisions,entry]},entry};
}

// The evaluation whose latest decision is the acceptance carrying this ID.
function acceptedRecord(store,feedbackId){
 const decision=store.decisions.find(d=>d.feedbackId===feedbackId);
 if(!decision)throw Error('Unknown feedback ID: '+feedbackId);
 if(latestDecision(store,decision.evaluationId)!==decision)throw Error('Acceptance was withdrawn: '+feedbackId);
 return store.evaluations[decision.evaluationId];
}

/** Input for writing the article of an accepted loop. Contains no decision history. */
export function compilerPacket(store,feedbackId){
 assertStore(store);
 const {evaluation,producer}=acceptedRecord(store,feedbackId);
 const titleOf=new Map(evaluation.articles.map(a=>[a.id,a.title]));
 return {
  schemaVersion:1,feedbackId,status:'accepted hypothesis; the article is the owner\'s to write and approve',
  classes:evaluation.classes,levelCirculation:evaluation.levelCirculation,inversions:evaluation.inversions,
  operation:evaluation.operation,producer,
  articles:evaluation.articles.map(a=>a.title),
  steps:evaluation.steps.map(s=>({from:titleOf.get(s.from),to:titleOf.get(s.to),layers:s.layers,shift:s.shift,inverts:s.inverts,quote:s.anchor?.quote??null,explanation:s.explanation})),
  manuscript:{mode:'create or append',title:'single line',body:'Cosense notation; internal links as [title]',
   figure:'https://raw.githubusercontent.com/yamaguchiyoshito/vivia-reader/<40-hex commit>/assets/observatory/'+feedbackId.slice(0,10)+'/'+feedbackId.slice(11)+'.svg'}
 };
}

/**
 * Adds the owner's manuscript for an accepted evaluation to the approved
 * manifest. Existing entries are kept byte-for-byte in order; the new entry
 * must pass the Publication Manager's own validation.
 */
export function registerApproved(store,approved,feedbackId,manuscript){
 assertStore(store);
 if(approved?.schemaVersion!==1||!Array.isArray(approved.entries))throw Error('Invalid approved manifest');
 acceptedRecord(store,feedbackId);
 if(approved.entries.some(e=>e.id===feedbackId))throw Error('Feedback ID is already in the approved manifest');
 const keys=['mode','title','body','figure'];
 if(manuscript===null||typeof manuscript!=='object'||Object.keys(manuscript).length!==keys.length||keys.some(k=>typeof manuscript[k]!=='string'))throw Error('Manuscript must be exactly {mode,title,body,figure}');
 const entry={id:feedbackId,decision:'accepted',mode:manuscript.mode,title:manuscript.title,body:manuscript.body,figure:manuscript.figure};
 compile(entry);
 const expectedFigure='/assets/observatory/'+feedbackId.slice(0,10)+'/'+feedbackId.slice(11)+'.svg';
 if(!new URL(entry.figure).pathname.endsWith(expectedFigure))throw Error('Figure path does not belong to '+feedbackId);
 return {...approved,entries:[...approved.entries,entry]};
}

// A private directory must not be inside any Git work tree.
// Checked before anything is created, from the nearest existing ancestor up.
export function assertPrivateDirectory(directory){
 let existing=resolve(directory);
 while(!existsSync(existing))existing=dirname(existing);
 for(let at=realpathSync(existing);;at=dirname(at)){
  if(existsSync(join(at,'.git')))throw Error('Store directory is inside a Git checkout: '+at);
  if(dirname(at)===at)break;
 }
 mkdirSync(directory,{recursive:true,mode:0o700});
 return realpathSync(directory);
}
function writeJson(path,value,mode){
 writeFileSync(path+'.tmp',JSON.stringify(value,null,2)+'\n',{mode});
 if(mode)chmodSync(path+'.tmp',mode);
 renameSync(path+'.tmp',path);
}
export function loadStore(directory){
 const path=join(assertPrivateDirectory(directory),STORE_FILE);
 return existsSync(path)?assertStore(JSON.parse(readFileSync(path))):emptyStore();
}
export function saveStore(directory,store){
 writeJson(join(assertPrivateDirectory(directory),STORE_FILE),assertStore(store),0o600);
}

const usage=`Usage: node scripts/loop-feedback.mjs --store-dir <private directory> <command>
  record <seed-state.json> <proposals.json>
  list <seed-state.json>
  decide <seed-state.json> <approved.json> <evaluation id> <${DECISIONS.join('|')}> [note]
  packet <feedback id> [output.json]
  register <feedback id> <manuscript.json> <approved.json>`;
const readJson=path=>JSON.parse(readFileSync(path));
const commands={
 record(dir,[statePath,proposalsPath]){
  const {store,...summary}=recordEvaluations(loadStore(dir),readJson(statePath),readJson(proposalsPath),{nowMs:Date.now()});
  saveStore(dir,store);return summary;
 },
 list:(dir,[statePath])=>listEvaluations(loadStore(dir),readJson(statePath)),
 decide(dir,[statePath,approvedPath,id,decision,note='']){
  const {store,entry}=decide(loadStore(dir),readJson(statePath),readJson(approvedPath),id,decision,{nowMs:Date.now(),note});
  saveStore(dir,store);return entry;
 },
 packet(dir,[feedbackId,output]){
  const packet=compilerPacket(loadStore(dir),feedbackId);
  if(output)writeJson(output,packet);
  return output?{feedbackId,written:output}:packet;
 },
 register(dir,[feedbackId,manuscriptPath,approvedPath]){
  writeJson(approvedPath,registerApproved(loadStore(dir),readJson(approvedPath),feedbackId,readJson(manuscriptPath)));
  return {feedbackId,registered:approvedPath};
 }
};
const required={record:2,list:1,decide:4,packet:1,register:3};
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [flag,dir,command,...args]=process.argv.slice(2);
 try{
  if(flag!=='--store-dir'||!dir||!Object.hasOwn(commands,command)||args.length<required[command])throw Error(usage);
  console.log(JSON.stringify(commands[command](dir,args),null,2));
 }catch(e){console.error('LOOP_FEEDBACK refused: '+e.message);process.exitCode=1}
}
