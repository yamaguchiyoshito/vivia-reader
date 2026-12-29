// Which checks a change needs. A wrong answer here lets an unchecked screen be published,
// so every doubtful case must come out as "everything".
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PUBLISH_PARTS,READER_PARTS} from '../scripts/smoke-parts.mjs';
import {selectChecks,splitParts,ownFolders,screenIds,partsFor} from '../tools/build/select-checks.mjs';

const root=fileURLToPath(new URL('..',import.meta.url)).replace(/\/$/,'');
const contract=readFileSync(root+'/scripts/smoke-reader-routes.mjs','utf8');

test('an unknown published commit runs everything',async()=>{
  const chosen=await selectChecks(root,undefined,undefined);
  assert.deepEqual(chosen.parts,PUBLISH_PARTS);assert.equal(chosen.full,true);
});

test('a change inside one screen runs the parts that visit it, and always the routes',async()=>{
  const chosen=await selectChecks(root,['apps/reader/src/experiences/towers/index.js'],contract);
  assert.equal(chosen.full,false);
  assert.ok(chosen.parts.includes('routes')&&chosen.parts.includes('otherworld'));
  assert.ok(chosen.parts.length<PUBLISH_PARTS.length);
  const maze=await selectChecks(root,['apps/reader/src/experiences/maze/index.js'],contract);
  assert.ok(maze.parts.includes('scenes')&&maze.parts.includes('routes'));
});

test('anything shared, unknown or gone runs everything',async()=>{
  for(const path of ['apps/reader/src/styles/base.css','apps/reader/src/app/experiences.js','apps/reader/index.html',
    'apps/reader/src/runtime/fullscreen/index.js','data/catalog.json','tools/build/stage-site.mjs','.github/workflows/observe.yml',
    'scripts/smoke-parts.mjs','config/public-site-layout.json','apps/reader/src/experiences/towers/gone.js','apps/reader/src/experiences/new-screen/index.js']){
    const chosen=await selectChecks(root,['apps/reader/src/experiences/towers/index.js',path],contract);
    assert.deepEqual(chosen.parts,PUBLISH_PARTS,path);assert.equal(chosen.full,true,path);
  }
  // A screen that other screens reach into is not its own.
  const own=ownFolders(root);
  for(const [folder] of await screenIds(root))if(!own.includes(folder)){
    const file=[...new Set(['index.js','model.js'])].find(f=>{try{readFileSync(root+'/apps/reader/src/experiences/'+folder+'/'+f);return true}catch{return false}});
    assert.equal((await selectChecks(root,['apps/reader/src/experiences/'+folder+'/'+file],contract)).full,true,folder);
  }
});

test('documents, node tests and observation data need no browser part',async()=>{
  const chosen=await selectChecks(root,['docs/architecture/renewal-plan.md','DESIGN.md','tests/smoke-parts.test.mjs','analytics/latest.json'],contract);
  assert.deepEqual(chosen.parts,[]);assert.equal(chosen.full,false);
});

test('a changed check runs its part; a changed shared line of the contract runs everything',async()=>{
  const lines=contract.split('\n'),at=lines.findIndex(l=>l.endsWith('// part:maps'));
  const before=[...lines.slice(0,at+1),'  // an older line',...lines.slice(at+1)].join('\n');
  const one=await selectChecks(root,['scripts/smoke-reader-routes.mjs'],before);
  assert.deepEqual(one.parts,['routes','maps']);
  const shared=await selectChecks(root,['scripts/smoke-reader-routes.mjs'],'// an older shared line\n'+contract);
  assert.deepEqual(shared.parts,PUBLISH_PARTS);
  assert.deepEqual((await selectChecks(root,['scripts/smoke-reader-routes.mjs'],null)).parts,PUBLISH_PARTS);
  assert.deepEqual((await selectChecks(root,['scripts/smoke-reader-routes.mjs'],'no parts here')).parts,PUBLISH_PARTS);
});

test('the contract splits into exactly the named parts, and every screen has a folder',async()=>{
  assert.deepEqual([...splitParts(contract).parts.keys()],READER_PARTS);
  const ids=await screenIds(root);
  for(const [folder,list] of ids)assert.ok(partsFor(list,contract,[]).has('routes'),folder);
});
