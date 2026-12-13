import test from 'node:test';
import assert from 'node:assert/strict';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
const entry=id=>({id});
const panel=()=>({clears:0,replaceChildren(){this.clears++}});
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}

test('pending A-B-A cancels each previous mount and ignores stale success and failure',async()=>{
  const jobs=[],errors=[];
  const manager=createExperienceLifecycle({mount(e,p,scope){const job=deferred();jobs.push({id:e.id,scope,...job});return job.promise},onError(...args){errors.push(args)}});
  const a=panel(),b=panel();
  const first=manager.select(entry('a'),a);
  const second=manager.select(entry('b'),b);
  const third=manager.select(entry('a'),a);
  assert.equal(jobs[0].scope.signal.aborted,true);
  assert.equal(jobs[1].scope.activationSignal.aborted,true);
  assert.equal(jobs[2].scope.signal.aborted,false);
  jobs[0].resolve();jobs[1].reject(Error('old failure'));
  await Promise.all([first,second]);
  assert.equal(manager.state('a'),'mounting');assert.equal(manager.state('b'),'unmounted');
  assert.equal(a.clears,1);assert.equal(b.clears,1);assert.deepEqual(errors,[]);
  jobs[2].resolve();await third;assert.equal(manager.state('a'),'active');
});

test('suspension preserves mounted state and renews only the activation scope',async()=>{
  const jobs=[];
  const manager=createExperienceLifecycle({mount(e,p,scope){jobs.push(scope)},onError:assert.fail});
  const a=panel(),b=panel();
  await manager.select(entry('a'),a);
  const firstActivation=jobs[0].activationSignal;
  await manager.select(entry('b'),b);
  assert.equal(manager.state('a'),'suspended');assert.equal(jobs[0].active,false);
  assert.equal(firstActivation.aborted,true);assert.equal(jobs[0].signal.aborted,false);assert.equal(a.clears,0);
  await manager.select(entry('a'),a);
  assert.equal(manager.state('a'),'active');assert.equal(jobs[0].active,true);
  assert.notEqual(jobs[0].activationSignal,firstActivation);assert.equal(jobs[0].activationSignal.aborted,false);
  assert.equal(jobs.length,2);
  manager.disposeAll();assert.equal(a.clears,1);assert.equal(b.clears,1);
  assert.equal(jobs[0].signal.aborted,true);assert.equal(manager.state('a'),'unmounted');
});

test('explicit direct resume replaces old reader, duplicate route does not',async()=>{
  const jobs=[],a=panel(),b=panel();
  const manager=createExperienceLifecycle({mount(e,p,scope,resumeId){jobs.push({scope,resumeId})},onError:assert.fail});
  await manager.select(entry('a'),a);
  await manager.select(entry('b'),b);
  await manager.select(entry('a'),a,'article');
  await manager.select(entry('a'),a,'article');
  assert.equal(jobs.length,3);assert.equal(jobs[0].scope.signal.aborted,true);assert.equal(jobs[2].resumeId,'article');assert.equal(a.clears,1);
  await manager.select(entry('a'),a);
  await manager.select(entry('a'),a,'article');
  assert.equal(jobs.length,4);assert.equal(jobs[2].scope.signal.aborted,true);assert.equal(jobs[3].resumeId,'article');
});

test('current failure discards the instance and permits retry',async()=>{
  const errors=[],a=panel();let attempts=0;
  const manager=createExperienceLifecycle({mount(){if(++attempts===1)throw Error('temporary')},onError(e,p,error){errors.push(error.message)}});
  await manager.select(entry('a'),a);
  assert.equal(manager.state('a'),'unmounted');assert.deepEqual(errors,['temporary']);assert.equal(a.clears,1);
  await manager.select(entry('a'),a);assert.equal(manager.state('a'),'active');
  manager.dispose('a');assert.equal(manager.state('a'),'unmounted');assert.equal(a.clears,2);
});

test('activation setup runs once per active period; disposal aborts and clears registrations',async()=>{
  const starts=[],stops=[],a=panel(),b=panel();
  const manager=createExperienceLifecycle({mount(e,p,scope){
    scope.onActivate(activeSignal=>{
      starts.push(e.id);activeSignal.addEventListener('abort',()=>stops.push(e.id),{once:true});
    });
  },onError:assert.fail});
  await manager.select(entry('a'),a);await manager.select(entry('a'),a);
  await manager.select(entry('b'),b);await manager.select(entry('a'),a);
  assert.deepEqual(starts,['a','b','a']);assert.deepEqual(stops,['a','b']);
  manager.disposeAll();assert.deepEqual(stops,['a','b','a']);
});

test('failed activation disposes its resources and remains retryable',async()=>{
  let count=0;const errors=[],stops=[],a=panel(),b=panel();
  const manager=createExperienceLifecycle({mount(e,p,scope){
    if(e.id!=='a')return;
    scope.onActivate(s=>{s.addEventListener('abort',()=>stops.push('a'),{once:true});if(++count===2)throw Error('activation failure')});
  },onError(e,p,error){errors.push(error.message)}});
  await manager.select(entry('a'),a);await manager.select(entry('b'),b);await manager.select(entry('a'),a);
  assert.equal(manager.state('a'),'unmounted');assert.deepEqual(errors,['activation failure']);assert.deepEqual(stops,['a','a']);
  await manager.select(entry('a'),a);assert.equal(manager.state('a'),'active');
});
