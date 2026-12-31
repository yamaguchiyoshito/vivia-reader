// Every screen carries an i: its own legend or guide, or the shared note (ui/info.js) with words
// in ui/notes.js. A new screen without one fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {NOTES,NOTE_LABEL} from '../apps/reader/src/ui/notes.js';
import {INFO_CSS} from '../apps/reader/src/ui/info.js';

const root=new URL('../apps/reader/src/experiences/',import.meta.url);
const screens=readdirSync(root,{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(entry=>entry.name);
const source=name=>readFileSync(new URL(name+'/index.js',root),'utf8');
const shared=/(?:withInfo|attachInfo)\(\s*(?:'([a-z]+)'|\{id:'([a-z]+)')/;
const own=/icon:'info'|'この画面の読み方'|'読み方'|'凡例'|'操作方法'/;

test('every screen has an i: the shared note or a legend of its own',()=>{
  const missing=screens.filter(name=>!shared.test(source(name))&&!own.test(source(name)));
  assert.deepEqual(missing,[]);
});
test('the i has one name on every screen',()=>{
  const stray=/(?:label:|ICON\.info,|-info',type:'button','aria-label':)\s*'(?:凡例|読み方)'/;
  assert.deepEqual(screens.filter(name=>stray.test(source(name))),[]);
  assert.equal(NOTE_LABEL,'この画面の読み方');
});
test('the shared note of a screen has words, and no words are left without a screen',()=>{
  const used=new Set(screens.map(name=>source(name).match(shared)).filter(Boolean).map(found=>found[1]??found[2]));
  assert.deepEqual([...used].filter(id=>!NOTES[id]),[]);
  assert.deepEqual(Object.keys(NOTES).filter(id=>!used.has(id)),[]);
});
test('a note is short: two to five pairs of a name and one or two sentences',()=>{
  assert.ok(NOTE_LABEL);
  for(const [id,items] of Object.entries(NOTES)){
    assert.ok(items.length>=2&&items.length<=5,id);
    for(const [mark,says] of items){assert.ok(mark.length<=6,id+' '+mark);assert.ok(says.length<=90&&says.endsWith('。'),id+' '+mark)}
  }
});
test('the icon keeps a 44px target and the note stays inside a narrow screen',()=>{
  assert.match(INFO_CSS,/\.vv-info\{[^}]*width:44px;min-width:44px;height:44px/);
  assert.match(INFO_CSS,/\.vv-note\{[^}]*width:min\(360px,calc\(100vw - 32px\)\)/);
});
