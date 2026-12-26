import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { publicFiles, stageSite } from './stage-site.mjs';
import { relocateImports } from './relocate-imports.mjs';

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
  const layout=JSON.parse(readFileSync('config/public-site-layout.json','utf8'));
  for(const [source,target] of Object.entries(layout.files)) {
    const to=join(out,target);
    if(target==='articles.js'){
      // Independent legacy oracle: reconstruct the inline function from the frozen Reader copy.
      const text=readFileSync(source,'utf8').replace(
        "import {routeExcerpt} from '../../../../packages/knowledge/excerpt.js';\nexport {routeExcerpt};\n",
        ()=>readFileSync('tools/build/baselines/reader-excerpt.txt','utf8'));
      writeFileSync(to,relocateImports(text,source,layout));
    }else if(Object.hasOwn(layout.importRelocations??{},source))writeFileSync(to,relocateImports(readFileSync(source,'utf8'),source,layout));
    else cpSync(source,to);
  }
  for(const p of ['assets','data'])cpSync(p,join(out,p),{recursive:true});
  execFileSync(process.execPath,['scripts/build-fragments.mjs','data',join(out,'data/fragments.json')]);
  execFileSync(process.execPath,['scripts/build-seeds.mjs','data','editorial/seed-state.json',join(out,'data/seeds.json')]);
  mkdirSync(join(out,'analytics'));
  for(const p of ['latest.json','history.json'])if(existsSync('analytics/'+p))cpSync('analytics/'+p,join(out,'analytics',p));
}
test('candidate public output matches declared public layout and legacy data generation',()=>{
  const dir=fixture(),old=join(dir,'legacy'),next=join(dir,'candidate');
  try {
    legacy(old);stageSite(next);
    const actual=inventory(next),expected=inventory(old);
    // Frozen flat modules from Reader before each Core migration.
    const baseline={
      'relations.js':'3a7917e7a564852e7d314ed2816d255c4e1fea7398a1cc5471e6cdda6c5562f1', // 104ac8e
      'fragments.js':'0b7160f7bf7bd8398bc800961fee881be2b5a36f37240f8222ac58558f360349',
      'seed-model.js':'7140a935ae638c5f257ad41194b31ec1b62a07a91c296e786a3f9d2dde779fd3'
    };
    for(const [path,hash] of Object.entries(baseline))expected.find(e=>e.path===path).hash=hash;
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

test('relocation preserves module identity, query and untouched code bytes',()=>{
  const source='apps/reader/src/experiences/a/index.js';
  const spec='../../../../../articles.js?v=1';
  const layout={files:{[source]:'a.js','articles.js':'articles.js'},importRelocations:{
    [source]:[{sourceSpecifier:spec,publishedSpecifier:'./articles.js?v=1'}]
  }};
  const before="import {readPage} from '"+spec+"';\nconst label = '"+spec+"';\n";
  assert.equal(relocateImports(before,source,layout),"import {readPage} from './articles.js?v=1';\nconst label = '"+spec+"';\n");
  assert.throws(()=>relocateImports('const x=1;',source,layout),/Expected one/);
  assert.throws(()=>relocateImports(before+before,source,layout),/Expected one/);
  const wrong=structuredClone(layout);wrong.importRelocations[source][0].publishedSpecifier='./other.js?v=1';
  assert.throws(()=>relocateImports(before,source,wrong),/changes module identity/);
  const dynamic={files:{'app.js':'app.js',[source]:'a.js'},importRelocations:{
    'app.js':[{sourceSpecifier:'./'+source+'?v=1',publishedSpecifier:'./a.js?v=1'}]
  }};
  assert.equal(relocateImports("const load=()=>import('./"+source+"?v=1');",'app.js',dynamic),"const load=()=>import('./a.js?v=1');");
});

test('relocation supports a scene model re-export and preserves query and module identity',()=>{
  const source='apps/reader/src/experiences/shoreline/model/geometry.js';
  const target='apps/reader/src/experiences/shoreline/model/waves.js';
  const spec='./waves.js?v=1';
  const layout={files:{[source]:'shoreline-geometry.js',[target]:'shoreline-waves.js'},importRelocations:{
    [source]:[{sourceSpecifier:spec,publishedSpecifier:'./shoreline-waves.js?v=1'}]
  }};
  assert.equal(relocateImports("export {createWaveClock} from '"+spec+"';",source,layout),"export {createWaveClock} from './shoreline-waves.js?v=1';");
});
