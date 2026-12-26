import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
import {createFrameScheduler, frameScheduler} from '../apps/reader/src/runtime/animation/frames.js?v=r04e2a';

test('Reader scenes resolve the same scheduler instance before and after URL relocation', async () => {
  const root = new URL('../', import.meta.url);
  const layout = JSON.parse(readFileSync(new URL('config/public-site-layout.json', root)));
  const consumers = new Set();
  for (const [path, imports] of Object.entries(layout.importRelocations)) {
    for (const {sourceSpecifier, publishedSpecifier} of imports) {
      if (!sourceSpecifier.includes('/animation/frames.js')) continue;
      consumers.add(path);
      const importer = new URL(path, root);
      assert.ok(readFileSync(importer, 'utf8').includes(sourceSpecifier), path);
      assert.equal((await import(new URL(sourceSpecifier, importer))).frameScheduler, frameScheduler);
      assert.equal(publishedSpecifier, './frame-scheduler.js?v=r04e2a');
    }
  }
  assert.equal(consumers.size, 13);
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
