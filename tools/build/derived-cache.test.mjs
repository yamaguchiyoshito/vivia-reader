import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { publicFiles, stageSite } from './stage-site.mjs';
import { planDerived } from './derived-cache.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
function inventory(root){
  const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    const p=join(dir,e.name);return e.isDirectory()?walk(p):[{path:relative(root,p),hash:sha(readFileSync(p))}];
  });
  return walk(root).sort((a,b)=>a.path.localeCompare(b.path));
}
test('cold, warm, corrupt and missing caches produce identical complete public artifacts',()=>{
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'vivia-derived-test-')));
  try{
    const cacheRoot=join(dir,'cache'),cold=join(dir,'cold'),warm=join(dir,'warm'),repaired=join(dir,'repaired'),missing=join(dir,'missing');
    const a=stageSite(cold,process.cwd(),{cacheRoot});
    const b=stageSite(warm,process.cwd(),{cacheRoot});
    assert.deepEqual(a.tasks.map(t=>t.decision),['build','build']);
    assert.deepEqual(b.tasks.map(t=>t.decision),['reuse','reuse']);
    assert.deepEqual(inventory(warm),inventory(cold));
    const bad=JSON.parse(readFileSync(join(cacheRoot,'seeds.json'),'utf8'));
    bad.files[0].data='e30=';writeFileSync(join(cacheRoot,'seeds.json'),JSON.stringify(bad));
    const c=stageSite(repaired,process.cwd(),{cacheRoot});
    assert.deepEqual(c.tasks.map(t=>t.decision),['reuse','build']);
    assert.deepEqual(inventory(repaired),inventory(cold));
    rmSync(join(cacheRoot,'fragments.json'));
    const d=stageSite(missing,process.cwd(),{cacheRoot});
    assert.deepEqual(d.tasks.map(t=>t.decision),['build','reuse']);
    assert.deepEqual(inventory(missing),inventory(cold));
    console.log('DERIVED_CACHE_EQUIVALENCE '+JSON.stringify({files:inventory(cold).length,cold:a.tasks,warm:b.tasks}));
  }finally{rmSync(dir,{recursive:true,force:true})}
});
test('fingerprints track each task independently, including source time, body additions and implementation changes',()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'vivia-derived-inputs-')));
  try{
    const core={
      'tools/build/core-release.mjs':['fragments','seeds'],
      'packages/knowledge/core/parser/fragments.js':['fragments'],
      'packages/knowledge/core/model/seeds.js':['seeds'],
      'packages/knowledge/core/parser/node/seed-compiler.mjs':['seeds'],
      'schemas/epistemic-seed.schema.json':['seeds'],
      'config/vivia-knowledge.lock.json':['fragments','seeds'],
      'tools/build/reader-knowledge.mjs':['fragments','seeds']
    };
    const paths=[...Object.keys(core),'tools/build/derived-cache.mjs','tools/build/stage-site.mjs','config/public-site-layout.json',
      'config/vivia-core.lock.json','packages/knowledge/excerpt.js','tools/build/reader-excerpt.mjs',
      'scripts/build-fragments.mjs','packages/knowledge/fragments/index.js','scripts/build-seeds.mjs','scripts/seed-compiler.mjs','packages/knowledge/seeds/model.js',
      'editorial/seed-state.json','data/landscape.json','data/shelf.json','data/connections.json','analytics/latest.json'];
    for(const p of paths){mkdirSync(join(root,p,'..'),{recursive:true});writeFileSync(join(root,p),'fixture:'+p)}
    execFileSync('git',['init','-q'],{cwd:root});execFileSync('git',['add','.'],{cwd:root});
    const entries=paths.filter(p=>p.startsWith('data/')||p.startsWith('analytics/')).map(p=>({source:p,target:p}));
    const env={node:'22.fixture'},plan=()=>planDerived(root,entries,env),initial=plan();
    writeFileSync(join(root,'analytics/latest.json'),'new views');assert.deepEqual(plan(),initial);
    writeFileSync(join(root,'editorial/seed-state.json'),'new asOf');const seedChange=plan();
    assert.equal(seedChange.fragments.key,initial.fragments.key);assert.notEqual(seedChange.seeds.key,initial.seeds.key);
    writeFileSync(join(root,'data/landscape.json'),'new excerpt');const landscape=plan();
    assert.notEqual(landscape.fragments.key,seedChange.fragments.key);assert.equal(landscape.seeds.key,seedChange.seeds.key);
    writeFileSync(join(root,'scripts/seed-compiler.mjs'),'new implementation');const compiler=plan();
    assert.equal(compiler.fragments.key,landscape.fragments.key);assert.notEqual(compiler.seeds.key,landscape.seeds.key);
    function verifyCoreKeys(){
      for(const [path,affected] of Object.entries(core)){
        const before=plan();
        writeFileSync(join(root,path),'changed '+path);
        const next=plan();
        assert.deepEqual(Object.keys(next).filter(k=>before[k].key!==next[k].key),affected,path);
        writeFileSync(join(root,path),'fixture:'+path);
      }
    }
    verifyCoreKeys();
    rmSync(join(root,'editorial/seed-state.json'));verifyCoreKeys();const bootstrap=plan();assert.equal(bootstrap.seeds.mode,'bootstrap');
    for(const path of ['packages/knowledge/excerpt.js','config/vivia-core.lock.json']){
      const before=plan();
      writeFileSync(join(root,path),'updated '+path);
      const next=plan();
      assert.notEqual(before.fragments.key,next.fragments.key);
      assert.notEqual(before.seeds.key,next.seeds.key);
      writeFileSync(join(root,path),'fixture:'+path);
    }
    const body='data/000000000000000000000001.json';writeFileSync(join(root,body),'new body');entries.push({source:body,target:body});
    const added=plan();assert.notEqual(added.fragments.key,bootstrap.fragments.key);assert.notEqual(added.seeds.key,bootstrap.seeds.key);
    assert.notEqual(planDerived(root,entries,{node:'23.fixture'}).seeds.key,added.seeds.key);
  }finally{rmSync(root,{recursive:true,force:true})}
});
