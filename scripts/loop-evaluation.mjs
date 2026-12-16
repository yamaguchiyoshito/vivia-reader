// Evidence-anchored semantic evaluation of observed loops.
// This module never executes a model. It prepares a brief for an external
// evaluator and validates the evaluator's proposals against the current
// public source. Every accepted evaluation remains a hypothesis.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {findLoops,writeDerived} from './knowledge-loops.mjs';

export const SHIFTS=Object.freeze({up:1,lateral:0,down:-1});
const TEXT_LIMIT=300,MIN_QUOTE=4;
const titleKey=s=>s.normalize('NFKC').replace(/_/g,' ').trim().toLowerCase();
const sha256=value=>createHash('sha256').update(value).digest('hex');

function sourcePages(state){
 const byId=new Map();
 for(const p of Object.values(state.pages)){
  if(typeof p.sourceHash!=='string'||!Array.isArray(p.seeds))throw Error('Invalid page record');
  for(const s of p.seeds)if(typeof s.id!=='string'||typeof s.text!=='string'||s.articleId!==p.id)throw Error('Invalid seed record');
  byId.set(p.id,p);
 }
 return byId;
}

// Binds an evaluation to the exact loop shape and member page bodies.
function bindingOf(loop,byId){
 return sha256(JSON.stringify({version:1,id:loop.id,layers:loop.steps.map(s=>s.layers),hashes:loop.articles.map(a=>byId.get(a.id).sourceHash)}));
}

function currentLoops(state){
 const byId=sourcePages(state);
 const {loops}=findLoops(state,{limit:Infinity});
 return {byId,loops:loops.map(loop=>({...loop,binding:bindingOf(loop,byId)}))};
}

// Evidence shown to the evaluator: sentences naming another loop member
// first, then syntactically classified ones, then source order.
function evidenceSeeds(page,memberTitles,seedsPerArticle){
 const own=titleKey(page.title);
 const others=memberTitles.filter(t=>t!==own);
 const priority=seed=>{
  const text=titleKey(seed.text);
  if(others.some(t=>text.includes(t)))return 0;
  return seed.kind==='unclassified'?2:1;
 };
 return page.seeds.map((seed,order)=>({seed,order,rank:priority(seed)}))
  .sort((a,b)=>a.rank-b.rank||a.order-b.order).slice(0,seedsPerArticle)
  .map(({seed})=>({id:seed.id,kind:seed.kind,text:seed.text}));
}

const CONTRACT=Object.freeze({
 file:'schema_version=1, producer={name,model_version,prompt_version}, proposed_at=UTC ISO, evaluations=[{loop,binding,operation,steps}]',
 step:'{from,to,shift,inverts,anchor,explanation}; one per loop step, same order',
 shift:'up: the target is more general or abstract than the source; down: more specific or concrete; lateral: same level or undecidable',
 inverts:'true only if the source negates or reverses a claim of the target',
 anchor:'{seed_id,quote}; the seed belongs to the step source or target and quote is an exact substring of its text. null is allowed only with shift=lateral and inverts=false',
 operation:'what following this loop lets a reader explain, generate, transfer or question; not a summary',
 limits:'operation and explanation: 1-'+TEXT_LIMIT+' characters; quote: at least '+MIN_QUOTE+' characters'
});

/**
 * Deterministic evaluation brief for an external evaluator.
 * @param {object} state editorial/seed-state.json
 * @param {{limit?:number,seedsPerArticle?:number}} [options]
 */
export function buildBrief(state,{limit=40,seedsPerArticle=12}={}){
 const {byId,loops}=currentLoops(state);
 return {
  schemaVersion:1,sourceAsOf:state.asOf,source:'editorial/seed-state.json',
  scope:'public seed sentences only; an evaluation is a hypothesis, not a verified reading of the full page',
  contract:CONTRACT,totalLoops:loops.length,
  loops:loops.slice(0,limit).map(loop=>{
   const memberTitles=loop.articles.map(a=>titleKey(a.title));
   return {
    loop:loop.id,binding:loop.binding,kind:loop.kind,
    steps:loop.steps.map(({from,to,layers})=>({from,to,layers})),
    articles:loop.articles.map(a=>({id:a.id,title:a.title,seeds:evidenceSeeds(byId.get(a.id),memberTitles,seedsPerArticle)}))
   };
  })
 };
}

const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exactKeys=(value,keys,what)=>{
 if(!isObject(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))throw Error('Malformed '+what);
};
const text=(value,what)=>{
 if(typeof value!=='string'||!value.trim()||value.length>TEXT_LIMIT)throw Error('Malformed '+what);
};

// Shape errors make the whole file invalid: a producer that cannot follow
// the contract is not partially trusted.
function assertShape(proposals){
 exactKeys(proposals,['schema_version','producer','proposed_at','evaluations'],'proposals file');
 if(proposals.schema_version!==1)throw Error('Unsupported proposals schema');
 exactKeys(proposals.producer,['name','model_version','prompt_version'],'producer');
 for(const k of ['name','model_version','prompt_version'])text(proposals.producer[k],'producer.'+k);
 if(typeof proposals.proposed_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(proposals.proposed_at)||Number.isNaN(Date.parse(proposals.proposed_at)))throw Error('Malformed proposed_at');
 if(!Array.isArray(proposals.evaluations))throw Error('Malformed evaluations');
 const seen=new Set();
 for(const e of proposals.evaluations){
  exactKeys(e,['loop','binding','operation','steps'],'evaluation');
  if(typeof e.loop!=='string'||typeof e.binding!=='string'||seen.has(e.loop))throw Error('Malformed or duplicate evaluation loop');
  seen.add(e.loop);text(e.operation,'operation');
  if(!Array.isArray(e.steps)||!e.steps.length)throw Error('Malformed steps');
  for(const s of e.steps){
   exactKeys(s,['from','to','shift','inverts','anchor','explanation'],'step');
   if(typeof s.from!=='string'||typeof s.to!=='string'||!Object.hasOwn(SHIFTS,s.shift)||typeof s.inverts!=='boolean')throw Error('Malformed step');
   text(s.explanation,'explanation');
   if(s.anchor===null)continue;
   exactKeys(s.anchor,['seed_id','quote'],'anchor');
   if(typeof s.anchor.seed_id!=='string'||typeof s.anchor.quote!=='string')throw Error('Malformed anchor');
  }
 }
}

// Returns null when the step is supported by current evidence, else a reason.
function stepProblem(step,expected,byId){
 if(step.from!==expected.from||step.to!==expected.to)return 'steps do not match the loop';
 if(step.anchor===null)return step.shift==='lateral'&&!step.inverts?null:'a shift or inversion needs an anchor';
 const owner=[step.from,step.to].map(id=>byId.get(id)).find(p=>p.seeds.some(s=>s.id===step.anchor.seed_id));
 if(!owner)return 'anchor seed is not in the step source or target';
 const seed=owner.seeds.find(s=>s.id===step.anchor.seed_id);
 if(seed.sourceHash!==owner.sourceHash)return 'anchor seed is not from the current page body';
 if(step.anchor.quote.length<MIN_QUOTE||!seed.text.includes(step.anchor.quote))return 'quote is not in the anchor seed';
 return null;
}

function evaluationProblem(evaluation,loop,byId){
 if(!loop)return 'unknown loop';
 if(evaluation.binding!==loop.binding)return 'stale binding: the loop or a member page changed';
 if(evaluation.steps.length!==loop.steps.length)return 'steps do not match the loop';
 for(let i=0;i<loop.steps.length;i++){
  const problem=stepProblem(evaluation.steps[i],loop.steps[i],byId);
  if(problem)return 'step '+(i+1)+': '+problem;
 }
 return null;
}

/**
 * Validates proposals against the current source and derives the loop
 * invariants from the per-step claims.
 * levelCirculation: sum of shifts around the loop. Non-zero means the local
 *   level judgements cannot be explained by any single hierarchy.
 * inversions: steps that reverse a claim. Odd means one turn returns to the
 *   start with the claim negated.
 */
export function evaluateLoops(state,proposals){
 assertShape(proposals);
 const {byId,loops}=currentLoops(state),byLoop=new Map(loops.map(l=>[l.id,l]));
 const evaluations=[],rejected=[];
 for(const e of proposals.evaluations){
  const loop=byLoop.get(e.loop),problem=evaluationProblem(e,loop,byId);
  if(problem){rejected.push({loop:e.loop,reason:problem});continue}
  const levelCirculation=e.steps.reduce((sum,s)=>sum+SHIFTS[s.shift],0);
  const inversions=e.steps.filter(s=>s.inverts).length;
  const classes=[...(levelCirculation!==0?['level-crossing']:[]),...(inversions%2===1?['inverting']:[])];
  evaluations.push({
   loop:e.loop,binding:e.binding,kind:loop.kind,status:'hypothesis',
   articles:loop.articles.map(({id,title})=>({id,title})),
   steps:e.steps.map((s,i)=>({...s,layers:loop.steps[i].layers})),
   levelCirculation,inversions,classes:classes.length?classes:['feedback'],operation:e.operation
  });
 }
 const count=name=>evaluations.filter(e=>e.classes.includes(name)).length;
 return {
  schemaVersion:1,sourceAsOf:state.asOf,producer:proposals.producer,proposedAt:proposals.proposed_at,
  scope:'evidence-anchored hypotheses from an external evaluator; not confirmed, not feedback, not approval',
  metrics:{submitted:proposals.evaluations.length,accepted:evaluations.length,rejected:rejected.length,
   levelCrossing:count('level-crossing'),inverting:count('inverting'),feedback:count('feedback')},
  evaluations,rejected
 };
}

/** Writes loop-brief.json into the output directory unless its bytes are unchanged. */
export function runBrief(input,output){
 const brief=buildBrief(JSON.parse(readFileSync(input)));
 return {decision:writeDerived(output+'/loop-brief.json',brief),sourceAsOf:brief.sourceAsOf,loops:brief.loops.length,totalLoops:brief.totalLoops};
}

const usage='Usage: loop-evaluation.mjs brief <seed-state.json> <output directory> | validate <seed-state.json> <proposals.json> [output.json]';
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [command,input,second,third]=process.argv.slice(2);
 try{
  if(!input||!second||!['brief','validate'].includes(command))throw Error(usage);
  if(command==='brief'){
   const result=runBrief(input,second);
   if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,'decision='+result.decision+'\n',{flag:'a'});
   console.log('LOOP_BRIEF_TASK '+JSON.stringify(result));
  }else{
   const result=evaluateLoops(JSON.parse(readFileSync(input)),JSON.parse(readFileSync(second)));
   if(third)writeFileSync(third,JSON.stringify(result,null,2)+'\n');
   console.log('LOOP_EVALUATION '+JSON.stringify({metrics:result.metrics,rejected:result.rejected}));
  }
 }catch(e){console.error('LOOP_EVALUATION refused: '+e.message);process.exitCode=1}
}
