import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { persistMain,allowableChanges,outputs,owns } from './persist-main.mjs';

function fixture(fn){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'vivia-persist-')));
  const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  const write=(cwd,p,value)=>{mkdirSync(dirname(join(cwd,p)),{recursive:true});writeFileSync(join(cwd,p),value)};
  const commit=(cwd,message)=>{git(cwd,'add','.');git(cwd,'-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-m',message)};
  try{
    const remote=join(root,'remote.git'),a=join(root,'a'),b=join(root,'b');
    git(root,'init','--bare','--initial-branch=main',remote);git(root,'clone',remote,a);
    for(const p of Object.values(outputs).flat())write(a,p,'original');
    write(a,'script.mjs','original code');commit(a,'initial');git(a,'push','origin','HEAD:main');
    git(root,'clone',remote,b);const base=git(a,'rev-parse','HEAD');
    const advance=(p,value)=>{write(b,p,value);commit(b,'advance');git(b,'push','origin','HEAD:main')};
    fn({a,b,remote,base,git,write,advance});
  }finally{rmSync(root,{recursive:true,force:true})}
}
test('independent writers can advance main without losing either output',()=>fixture(({a,remote,base,git,write,advance})=>{
  advance('publication/ledger.json','new ledger');
  write(a,'analytics/latest.json','new observations');
  assert.equal(persistMain('observe',base,{cwd:a}).status,'published');
  assert.equal(git(remote,'show','main:publication/ledger.json'),'new ledger');
  assert.equal(git(remote,'show','main:analytics/latest.json'),'new observations');
}));
test('same output or changed upstream/implementation rejects stale publication',()=>{
  for(const [task,changed] of [['observe','analytics/latest.json'],['gardener','editorial/seed-state.json'],['seeds','script.mjs'],['publication','script.mjs']]){
    fixture(({a,remote,base,git,write,advance})=>{
      advance(changed,'new remote');const p=outputs[task][0];write(a,p,'stale candidate');
      assert.throws(()=>persistMain(task,base,{cwd:a}),/Stale public state/);
      assert.equal(git(remote,'show','main:'+changed),'new remote');
      if(p!==changed)assert.equal(git(remote,'show','main:'+p),'original');
    });
  }
});
test('gardener publishes loop observation alone or with its analysis, never over a changed seed snapshot',()=>{
  fixture(({a,remote,base,git,write,advance})=>{
    advance('analytics/latest.json','new observations');write(a,'gardener/loops.json','new loops');
    assert.equal(persistMain('gardener',base,{cwd:a}).status,'published');
    assert.equal(git(remote,'show','main:gardener/loops.json'),'new loops');
    assert.equal(git(remote,'show','main:gardener/latest.json'),'original');
    assert.equal(git(remote,'show','--name-only','--format=','main'),'gardener/loops.json');
  });
  fixture(({a,remote,base,git,write,advance})=>{
    advance('editorial/seed-state.json','new seeds');write(a,'gardener/loops.json','stale loops');
    assert.throws(()=>persistMain('gardener',base,{cwd:a}),/Stale public state/);
    assert.equal(git(remote,'show','main:gardener/loops.json'),'original');
  });
  assert.equal(allowableChanges('observe',['gardener/loops.json','gardener/loop-brief.json']),true);
  assert.equal(allowableChanges('gardener',['gardener/loop-brief.json']),false);
  assert.equal(allowableChanges('gardener',['gardener/loops.json']),false);
});
test('unchanged output fast-forwards only independent changes and does not create a commit',()=>fixture(({a,remote,base,git,advance})=>{
  advance('publication/ledger.json','new ledger');const tip=git(remote,'rev-parse','main');
  assert.equal(persistMain('observe',base,{cwd:a}).status,'unchanged');
  assert.equal(git(a,'rev-parse','HEAD'),tip);assert.equal(git(remote,'rev-parse','main'),tip);
}));
test('unrelated local tracked edits and mismatched computation bases are refused',()=>fixture(({a,base,git,write})=>{
  write(a,'script.mjs','local code');assert.throws(()=>persistMain('observe',base,{cwd:a}),/Unexpected tracked/);
  assert.throws(()=>persistMain('observe','0'.repeat(40),{cwd:a}),/computation base/);
  assert.equal(allowableChanges('gardener',['editorial/seed-state.json']),false);
  assert.equal(allowableChanges('observe',['editorial/seed-state.json']),true);
  assert.equal(allowableChanges('publication',['publication/approved.json']),false);
}));
test('library writer publishes its snapshot and tracked article bodies, and stays independent of other writers',()=>{
  const article='data/0123456789abcdef01234567.json';
  // The article body is tracked before the computation starts.
  const tracked=fn=>fixture(context=>{
    const {a,git,advance}=context;advance(article,'original body');git(a,'pull','--ff-only','origin','main');
    fn({...context,base:git(a,'rev-parse','HEAD')});
  });
  tracked(({a,remote,base,git,write,advance})=>{
    advance('analytics/latest.json','new observations');
    write(a,'data/shelf.json','new shelf');write(a,article,'new body');
    assert.equal(persistMain('library',base,{cwd:a}).status,'published');
    assert.equal(git(remote,'show','main:data/shelf.json'),'new shelf');
    assert.equal(git(remote,'show','main:'+article),'new body');
    assert.equal(git(remote,'show','main:analytics/latest.json'),'new observations');
    assert.equal(git(remote,'show','--name-only','--format=','main'),[article,'data/shelf.json'].join('\n'));
  });
  tracked(({a,remote,base,git,write,advance})=>{
    advance(article,'newer remote body');write(a,article,'stale body');
    assert.throws(()=>persistMain('library',base,{cwd:a}),/Stale public state/);
    assert.equal(git(remote,'show','main:'+article),'newer remote body');
  });
  tracked(({a,base,write})=>{
    write(a,'script.mjs','rewritten');
    assert.throws(()=>persistMain('library',base,{cwd:a}),/Unexpected tracked/);
  });
  assert.equal(owns('library',article),true);assert.equal(owns('observe',article),false);
  assert.equal(owns('library','data/catalog.json'),false);
  assert.equal(allowableChanges('observe',['data/shelf.json',article]),true);
  assert.equal(allowableChanges('library',['data/landscape.json']),false);
  assert.equal(allowableChanges('library',[article]),false);
  assert.equal(allowableChanges('library',['editorial/seed-state.json','analytics/history.json']),true);
});
