import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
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
const moduleFile=/^m\/[A-Za-z0-9_-]{6,}\/([a-z0-9-]+\.js)$/;
const entryTag=/<script type="module" src="\.\/[^"]+"><\/script>/;
test('candidate public output: everything but JavaScript matches the legacy layout, and every module is built',async()=>{
  const dir=fixture(),old=join(dir,'legacy'),next=join(dir,'candidate'),again=join(dir,'again');
  try {
    legacy(old);stageSite(next);
    const layout=JSON.parse(readFileSync('config/public-site-layout.json','utf8'));
    const names=Object.entries(layout.files).filter(([source])=>source.endsWith('.js')).map(([,target])=>target).sort();
    const actual=inventory(next),expected=inventory(old);
    // 1. Data, pictures, styles: byte for byte what the declared layout publishes.
    const plain=list=>list.filter(f=>!f.path.endsWith('.js')&&f.path!=='index.html');
    assert.deepEqual(plain(actual),plain(expected));
    // 2. The page: the same bytes except the one entry script, which names the built entry.
    const page=readFileSync(join(next,'index.html'),'utf8'),before=readFileSync(join(old,'index.html'),'utf8');
    const entry=/<script type="module" src="\.\/(m\/[^"]+\/app\.js)"><\/script>/.exec(page)?.[1];
    assert.ok(entry&&existsSync(join(next,entry)));
    assert.equal(page.replace(entryTag,''),before.replace(entryTag,''));
    // 3. Modules: one built module per reviewed source, plus the pinned Core modules and the
    // bundler's import helper. Nothing else is JavaScript.
    const built=actual.filter(f=>moduleFile.test(f.path)).map(f=>moduleFile.exec(f.path)[1]).sort();
    const extra=built.filter(name=>!names.includes(name));
    assert.deepEqual(built.filter(name=>names.includes(name)),names);
    assert.deepEqual(extra,['core-excerpt.js','core-graph-relations.js','core-model-seeds.js','core-parser-fragments.js','import-helper.js','module-helper.js',
      'vendor-react-dom-client.js','vendor-react-dom-index.js','vendor-react-dom-react-dom-client.js','vendor-react-dom-react-dom.js',
      'vendor-react-index.js','vendor-react-react.js','vendor-scheduler-index.js','vendor-scheduler-scheduler.js']);
    assert.deepEqual(actual.filter(f=>f.path.endsWith('.js')&&!moduleFile.test(f.path)).map(f=>f.path).sort(),names);
    // 4. Each public name at the root passes on the module built for it, and nothing else.
    for(const name of names){
      const text=readFileSync(join(next,name),'utf8');
      const target=/^export \* from "\.\/(m\/[^"]+)";\n(export \{default\} from "\.\/(m\/[^"]+)";\n)?$/.exec(text);
      assert.ok(target&&target[1].endsWith('/'+name)&&(!target[3]||target[3]===target[1])&&existsSync(join(next,target[1])),'bad public name: '+name);
    }
    // 5. A named module and the built one are the same instance, with the source's exports.
    const direct=await import(pathToFileURL(join(next,'frame-scheduler.js')).href);
    const hashed=await import(pathToFileURL(join(next,/"\.\/(m\/[^"]+)"/.exec(readFileSync(join(next,'frame-scheduler.js'),'utf8'))[1])).href);
    assert.equal(direct.frameScheduler,hashed.frameScheduler);
    assert.deepEqual(Object.keys(direct).sort(),Object.keys(await import('../../apps/reader/src/runtime/animation/frames.js')).sort());
    // 6. The data is found from the site root, not beside the built module.
    const {createReaderData}=await import(pathToFileURL(join(next,'reader-resources.js')).href);
    let asked=null;
    await createReaderData({fetcher:async url=>{asked=String(url);return new Response('[]')}}).snapshot('catalog').catch(()=>{});
    assert.ok(asked.startsWith(pathToFileURL(join(next,'data/catalog.json')).href),asked);
    // 7. No private tree, and the same input builds the same bytes.
    assert.ok(!actual.some(f=>/^(pie|editorial|publication|docs|tools|config|node_modules)\//.test(f.path)));
    assert.ok(actual.some(f=>f.path==='data/seeds.json'));
    assert.throws(()=>stageSite(next),/already exists/);
    stageSite(again);
    assert.deepEqual(inventory(again),actual);
    console.log('PUBLIC_STAGE_EQUIVALENCE '+JSON.stringify({files:actual.length,modules:built.length,hash:createHash('sha256').update(JSON.stringify(actual)).digest('hex')}));
  } finally {rmSync(dir,{recursive:true,force:true})}
});
test('a module outside the reviewed layout is not built',async()=>{
  const {bundleReader,publicName}=await import('./bundle-reader.mjs');
  const layout=JSON.parse(readFileSync('config/public-site-layout.json','utf8'));
  assert.equal(publicName('tools/build/stage-site.mjs',layout),null);
  assert.equal(publicName('pie/core/engine.js',layout),null);
  assert.equal(publicName('packages/knowledge/core/graph/relations.js',layout),'core-graph-relations.js');
  const dir=fixture();
  try {
    // The entry is reviewed; one of the modules it imports is taken off the list.
    const narrowed=structuredClone(layout);delete narrowed.files['apps/reader/src/app/lifecycle.js'];
    await assert.rejects(bundleReader(process.cwd(),join(dir,'out'),narrowed),/Unreviewed public module: apps\/reader\/src\/app\/lifecycle\.js/);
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
