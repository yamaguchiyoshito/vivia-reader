import test from 'node:test';
import assert from 'node:assert/strict';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
import {bindFullscreen} from '../apps/reader/src/runtime/fullscreen/index.js?v=r04d2b2';

function readerScene(native = false) {
  const root = new EventTarget(), button = new EventTarget(), expanded = new EventTarget();
  const doc = new EventTarget(), attrs = {}, changes = [];
  const scene = {parentNode:root, classList:{toggle() {}}};
  let control, historyOpen = false, focusCount = 0;
  root.replaceChildren = () => {};
  root.append = n => { n.parentNode = root; };
  expanded.append = n => { n.parentNode = expanded; };
  expanded.open = false;
  expanded.showModal = () => { expanded.open = true; };
  expanded.close = () => { expanded.open = false; expanded.dispatchEvent(new Event('close')); };
  button.setAttribute = (key, value) => { attrs[key] = value; };
  button.focus = () => { focusCount++; };
  doc.fullscreenEnabled = native;
  doc.exitFullscreen = async () => { doc.fullscreenElement = null; };
  const manager = createExperienceLifecycle({
    mount({id}, panel, lifecycle) {
      if (id !== 'shoreline') return;
      control = bindFullscreen({scene, root, expanded, button, doc, lifecycle, signal:lifecycle.signal,
        blocked:() => historyOpen, onChange:value => changes.push(value)});
    },
    onError(_entry,_panel,error) { throw error; }
  });
  function escape() {
    const key = new Event('keydown', {cancelable:true});
    key.key = 'Escape';
    root.dispatchEvent(key);
    return key.defaultPrevented;
  }
  return {manager, scene, root, expanded, doc, changes, attrs, escape,
    select:id => manager.select({id}, root),
    history:open => { historyOpen = open; },
    toggle:() => control.toggle(), focus:() => focusCount};
}

test('history owns Escape until closed, route suspension restores the scene without stealing focus', async () => {
  const f = readerScene();
  await f.select('shoreline');
  await f.toggle();
  f.history(true);
  assert.equal(f.escape(), false);
  assert.equal(f.scene.parentNode, f.expanded);
  f.history(false);
  assert.equal(f.escape(), true);
  assert.equal(f.scene.parentNode, f.root);
  await f.toggle();
  const beforeSwitch = f.focus();
  await f.select('map');
  assert.equal(f.expanded.open, false);
  assert.equal(f.attrs['aria-pressed'], 'false');
  assert.equal(f.scene.parentNode, f.root);
  assert.equal(f.focus(), beforeSwitch);
  await f.toggle();
  assert.equal(f.expanded.open, false);
  await f.select('shoreline');
  await f.toggle();
  assert.equal(f.escape(), true);
  assert.deepEqual(f.changes, [true,false,true,true,false]);
  f.manager.disposeAll();
  await f.toggle();
  assert.equal(f.expanded.open, false);
});

test('a pending native request from a previous activation cannot expand a revisited scene', async () => {
  const f = readerScene(true);
  await f.select('shoreline');
  let finish;
  f.scene.requestFullscreen = () => new Promise(resolve => { finish = resolve; });
  const late = f.toggle();
  await f.select('map');
  await f.select('shoreline');
  f.doc.fullscreenElement = f.scene;
  finish();
  await late;
  assert.equal(f.doc.fullscreenElement, null);
  assert.equal(f.expanded.open, false);
  assert.deepEqual(f.changes, []);
  f.manager.disposeAll();
});
