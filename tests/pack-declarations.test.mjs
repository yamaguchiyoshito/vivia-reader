import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {EXPERIENCES,PACKS,TOOL_PACK,LOOK_COLORS} from '../apps/reader/src/app/experiences.js';

const folder=new URL('../apps/reader/src/packs/',import.meta.url);
const declared=readdirSync(folder).filter(name=>name.endsWith('.js')&&name!=='plans.js'&&name!=='tools.js').map(name=>name.slice(0,-3));

// A pack is added by writing its declaration; the registry has to gather every one of them.
test('every declaration in packs/ is a pack of the registry, and the other way round',async()=>{
  assert.deepEqual([...declared].sort(),PACKS.map(pack=>pack.id).sort());
  for(const id of declared)assert.equal((await import(new URL(id+'.js',folder))).default,PACKS.find(pack=>pack.id===id),id);
});

test('a declaration names itself, asks one question and lists its own screens',()=>{
  const twoKanji=/^\p{Script=Han}{2}$/u;
  for(const pack of PACKS){
    assert.match(pack.id,/^[a-z]+$/);assert.match(pack.label,twoKanji,pack.id);
    assert.ok(pack.question.length>0,pack.id);assert.equal(typeof pack.included,'boolean');
    assert.ok(pack.screens.length>0,pack.id);
    assert.ok(Object.isFrozen(pack)&&Object.isFrozen(pack.screens)&&Object.isFrozen(pack.defaults)&&Object.isFrozen(pack.covers));
    const ids=new Set(pack.screens.map(screen=>screen.id));
    for(const screen of pack.screens){
      assert.equal(screen.pack,pack.id,screen.id);assert.match(screen.label,twoKanji,screen.id);
      assert.ok(['day','night','shared'].includes(screen.environment),screen.id);
      assert.ok(screen.data.sources.length>0,screen.id+' names the records it reads');
      assert.match(String(screen.load),/import\('\.\.\/experiences\/[a-z]+\/index\.js'\)/,screen.id);
    }
    for(const mode of ['day','night'])assert.ok(ids.has(pack.defaults[mode]),pack.id+' opens on one of its own screens by '+mode);
    for(const id of pack.covers)assert.ok(ids.has(id),pack.id+' is pictured by its own screen '+id);
  }
});

test('the tab row is the first tools, the packs in the order of the switch, the last tools',async()=>{
  const tools=(await import(new URL('tools.js',folder))).default;
  assert.equal(tools.id,TOOL_PACK);
  assert.deepEqual(EXPERIENCES,[...tools.first,...PACKS.flatMap(pack=>pack.screens),...tools.last]);
  for(const screen of [...tools.first,...tools.last])assert.equal(screen.pack,TOOL_PACK,screen.id);
  assert.equal(new Set(EXPERIENCES.map(screen=>screen.id)).size,EXPERIENCES.length);
});

// What surrounds a pack's pictures may wear the pack's own colours; the pictures are not told.
test('a pack that names a look names every colour of the frame, and only 物質 names one',()=>{
  assert.deepEqual(PACKS.filter(pack=>pack.look).map(pack=>pack.id),['matter']);
  for(const pack of PACKS){
    if(!pack.look){assert.equal(pack.look,null,pack.id);continue}
    assert.ok(['dark','light'].includes(pack.look.scheme),pack.id);
    assert.deepEqual(Object.keys(pack.look.colors).sort(),[...LOOK_COLORS].sort(),pack.id);
    for(const value of Object.values(pack.look.colors))assert.match(value,/^#[0-9A-F]{6}$/,pack.id);
    assert.ok(Object.isFrozen(pack.look)&&Object.isFrozen(pack.look.colors));
  }
});
