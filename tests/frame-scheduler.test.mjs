import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
import {createFrameScheduler, frameScheduler} from '../apps/reader/src/runtime/animation/frames.js';

// Every source that asks for the frame scheduler gets the one instance. A specifier with a query
// (the old ?v=) would be another module to Node and to a browser, so none may carry one.
function sources(dir, out = []) {
  for (const entry of readdirSync(dir, {withFileTypes: true})) {
    const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) sources(path, out); else if (entry.name.endsWith('.js')) out.push(path);
  }
  return out;
}
const specifiers = text => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)(['"])(\.{1,2}\/[^'"\n]+)\1/gm)].map(m => m[2]);
test('Reader scenes resolve the same scheduler instance, by one specifier each', async () => {
  const root = new URL('../', import.meta.url), consumers = new Set();
  for (const importer of sources(new URL('apps/reader/src/', root))) {
    for (const specifier of specifiers(readFileSync(importer, 'utf8'))) {
      if (!specifier.includes('/animation/frames.js')) continue;
      consumers.add(importer.href);
      assert.equal(specifier.endsWith('/animation/frames.js'), true, importer.pathname);
      assert.equal((await import(new URL(specifier, importer))).frameScheduler, frameScheduler);
    }
  }
  assert.ok(consumers.size >= 26, 'the scenes that draw by frames still ask for the scheduler');
});
test('no module specifier in the Reader sources carries a query', () => {
  const root = new URL('../', import.meta.url), found = [];
  for (const importer of sources(new URL('apps/reader/src/', root)))
    for (const specifier of specifiers(readFileSync(importer, 'utf8')))
      if (/[?#]/.test(specifier)) found.push(importer.pathname.split('/apps/')[1] + ' ' + specifier);
  assert.deepEqual(found, [], 'write the import without ?v=: the built address carries the version');
});

test('route changes share one frame queue and suspended scenes cannot redraw', async () => {
  const pending = new Map(), clients = new Map(), calls = [];
  let seq = 0;
  const scheduler = createFrameScheduler({
    requestFrame(fn) { pending.set(++seq, fn); return seq; },
    cancelFrame(id) { pending.delete(id); }
  });
  const manager = createExperienceLifecycle({
    mount({id}, panel, scope) {
      const client = scheduler.client(id, scope.signal, () => scope.active);
      clients.set(id, client);
      scope.onActivate(() => client.request(time => calls.push([id,time])));
    },
    onError(_entry,_panel,error) { throw error; }
  });
  const panel = {replaceChildren() {}};
  await manager.select({id:'rain'}, panel);
  const rain = clients.get('rain');
  await manager.select({id:'map'}, panel);
  assert.equal(rain.request(() => calls.push('hidden')), 0);
  assert.equal(pending.size, 1);
  const [dispatch] = pending.values();
  pending.clear();
  dispatch(100);
  assert.deepEqual(calls, [['map',100]]);
  await manager.select({id:'rain'}, panel);
  assert.equal(clients.get('rain'), rain);
  assert.equal(pending.size, 1);
  manager.disposeAll();
  assert.equal(pending.size, 0);
  assert.equal(scheduler.stats().pending, 0);
});
