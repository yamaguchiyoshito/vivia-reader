import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { publicFiles, stageSite } from './stage-site.mjs';

const fixture=()=>realpathSync(mkdtempSync(join(tmpdir(),'vivia-stage-test-')));
function inventory(root) {
  const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    const p=join(dir,e.name);
    return e.isDirectory()?walk(p):[{path:relative(root,p),hash:createHash('sha256').update(readFileSync(p)).digest('hex')}];
  });
  return walk(root).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function legacy(out) {
  mkdirSync(out);
  for (const p of readdirSync('.')) if (/^[^/]+\.(js|css)$/.test(p)||['index.html','.nojekyll'].includes(p)) cpSync(p,join(out,p));
  for(const p of ['assets','data'])cpSync(p,join(out,p),{recursive:true});
  execFileSync(process.execPath,['scripts/build-fragments.mjs','data',join(out,'data/fragments.json')]);
  execFileSync(process.execPath,['scripts/build-seeds.mjs','data','editorial/seed-state.json',join(out,'data/seeds.json')]);
  mkdirSync(join(out,'analytics'));
  for(const p of ['latest.json','history.json'])if(existsSync('analytics/'+p))cpSync('analytics/'+p,join(out,'analytics',p));
}
test('candidate public output matches legacy clean-checkout staging byte for byte',()=>{
  const dir=fixture(),old=join(dir,'legacy'),next=join(dir,'candidate');
  try {
    legacy(old);stageSite(next);
    const actual=inventory(next),expected=inventory(old);
    assert.deepEqual(actual,expected);
    assert.ok(!actual.some(f=>/^(pie|editorial|publication|docs|tools|config)\//.test(f.path)));
    assert.ok(actual.some(f=>f.path==='data/seeds.json'));
    assert.throws(()=>stageSite(next),/already exists/);
    console.log('PUBLIC_STAGE_EQUIVALENCE '+JSON.stringify({files:actual.length,hash:createHash('sha256').update(JSON.stringify(actual)).digest('hex')}));
  } finally {rmSync(dir,{recursive:true,force:true})}
});
test('allowlist excludes private and untracked data, rejects unreviewed tracked data and symlinks',()=>{
  const root=fixture(),git=args=>execFileSync('git',args,{cwd:root,stdio:'pipe'});
  try {
    git(['init','-q']);mkdirSync(join(root,'data'));mkdirSync(join(root,'pie'));
    writeFileSync(join(root,'index.html'),'public');
    writeFileSync(join(root,'data/catalog.json'),'{}');
    writeFileSync(join(root,'data/seed-private.json'),'synthetic private sentinel');
    writeFileSync(join(root,'pie/private.json'),'synthetic private sentinel');
    git(['add','index.html','data/catalog.json','pie/private.json']);
    const layout={schemaVersion:1,files:{'index.html':'index.html'},trees:[{source:'data',target:'data',pattern:'^catalog\\.json$'}],optionalFiles:{},generated:['data/fragments.json','data/seeds.json','data/seeds-fallback.json']};
    assert.deepEqual(publicFiles(root,layout).map(x=>x.source),['data/catalog.json','index.html']);
    git(['add','data/seed-private.json']);assert.throws(()=>publicFiles(root,layout),/Unreviewed public tree file/);
    git(['rm','--cached','-f','data/seed-private.json']);
    rmSync(join(root,'data/catalog.json'));symlinkSync(join(root,'pie/private.json'),join(root,'data/catalog.json'));
    assert.throws(()=>publicFiles(root,layout),/Non-regular public source/);
  } finally {rmSync(root,{recursive:true,force:true})}
});
