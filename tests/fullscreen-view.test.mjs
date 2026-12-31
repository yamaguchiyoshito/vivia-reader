import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {aspectOf,stageRoom,FULLSCREEN_CSS} from '../apps/reader/src/runtime/fullscreen/view.js';

test('a stage proportion is read from the computed aspect-ratio', () => {
  assert.equal(aspectOf('1440 / 680'),1440/680);
  assert.equal(aspectOf('auto 3 / 4'),.75);
  assert.equal(aspectOf('1.6'),1.6);
  assert.equal(aspectOf('auto'),0);
  assert.equal(aspectOf(undefined),0);
});

test('the stage takes the room under the head, and keeps its proportion when asked', () => {
  const room={sceneTop:0,sceneHeight:900,stageTop:60,paddingBottom:12};
  assert.deepEqual(stageRoom({...room,ratio:1.6}),{height:828,width:1324});
  assert.deepEqual(stageRoom(room),{height:828,width:0});
  // A scrolled scene measures from its own top, not from the screen.
  assert.equal(stageRoom({...room,stageTop:-40,scrollTop:100}).height,828);
  assert.equal(stageRoom({...room,sceneHeight:40}).height,0);
});

test('the switch keeps a 44px target and the dialog covers the viewport', () => {
  assert.match(FULLSCREEN_CSS,/\.vv-full-button\.vv-full-icon\{[^}]*width:44px;min-width:44px;height:44px/);
  assert.match(FULLSCREEN_CSS,/\.vv-full-expanded\{[^}]*width:100vw;height:100dvh/);
});

// A picture that fills takes the whole screen: no padding, no radius, and the head row lies on it.
test('a filling picture bleeds to the edges and keeps its head on the picture', () => {
  assert.match(FULLSCREEN_CSS,/\.vv-full-scene\.vv-full-bleed\.big\{[^}]*padding:0;border-radius:0/);
  assert.match(FULLSCREEN_CSS,/\.vv-full-bleed\.big \.vv-full-stage\{border-radius:0\}/);
  assert.match(FULLSCREEN_CSS,/\.vv-full-bleed\.big \.vv-full-head\{position:absolute;[^}]*pointer-events:none\}/);
  assert.match(FULLSCREEN_CSS,/\.vv-full-head :is\(button,a[^)]*\)\{pointer-events:auto\}/);
  const source=readFileSync(new URL('../apps/reader/src/runtime/fullscreen/view.js',import.meta.url),'utf8');
  assert.match(source,/bleed=fill&&!!stage/);
  // The pictures that are dark under a light page ask for pale ink.
  for(const folder of ['section','wall','seatrain','foam','phase'])
    assert.match(readFileSync(new URL('../apps/reader/src/experiences/'+folder+'/index.js',import.meta.url),'utf8'),/attachFullscreen\(\{[^\n]*ink:'light'/,folder);
});

// The views whose words and controls stood round the picture: enlarged, they lie on it instead.
test('the remaining pictures take the whole screen too', () => {
  const read=path=>readFileSync(new URL('../apps/reader/src/experiences/'+path,import.meta.url),'utf8');
  assert.match(read('rain/index.js'),/\.wrap\.big main\{position:absolute;inset:0\}/);
  assert.match(read('sky/sky.css'),/\.sky-scene\.big \.sky-field,\.sky-scene:fullscreen \.sky-field\{position:absolute;inset:0/);
  assert.match(read('traces/style.js'),/\.traces\.big \.traces-stage\{height:100dvh;border-radius:0\}/);
  assert.match(read('zenji/style.js'),/\.zenji\.big \.zenji-stage\{height:100dvh;border-radius:0\}/);
  assert.match(read('garden/index.js'),/\.garden\.big \.garden-stage\{position:absolute;left:0;[^}]*width:100%;border-radius:0\}/);
  assert.match(read('cities/index.js'),/attachFullscreen\(\{[^\n]*bleed:true/);
  for(const file of ['traces/index.js','zenji/index.js'])assert.match(read(file),/attachFullscreen\(\{[^\n]*bleed:true/,file);
});

// Every view that mounts a picture or a sheet carries the same switch. 観測 is a plain table of
// numbers with no view head; the views listed under own keep the switch they already had.
test('every view carries a fullscreen switch', () => {
  // The screens are named by the pack declarations.
  const packs=new URL('../apps/reader/src/packs/',import.meta.url);
  const registry=readdirSync(packs).map(name=>readFileSync(new URL(name,packs),'utf8')).join('\n');
  const folders=[...registry.matchAll(/import\('\.\.\/experiences\/([a-z]+)\/index\.js/g)].map(match=>match[1]);
  const own=new Set(['reading','strata','wandering','rain','ripple','shoreline','sky','galaxy','garden']),none=new Set(['observe']);
  assert.ok(folders.length>=30);
  for(const folder of new Set(folders)){
    const source=readFileSync(new URL('../apps/reader/src/experiences/'+folder+'/index.js',import.meta.url),'utf8');
    if(none.has(folder))continue;
    if(own.has(folder))assert.doesNotMatch(source,/attachFullscreen/,folder);
    else assert.match(source,/attachFullscreen\(\{/,folder+' has no fullscreen switch');
  }
});
