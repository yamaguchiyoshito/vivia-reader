import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTree, summarize, audit } from './audit-repository.mjs';
import { validateIndex } from './check-docs.mjs';

test('tree parsing handles paths with spaces and tabs, and ignores submodules', () => {
  const files = parseTree('100644 blob abc 8\tapp.js\0' +
    '100644 blob def 12\tdocs/a b\tc.md\0' + '160000 commit xyz -\tmodule\0');
  assert.deepEqual(files, [{path:'app.js',bytes:8},{path:'docs/a b\tc.md',bytes:12}]);
  assert.equal(summarize(files, 'fixture').groups.rootJS.bytes, 8);
  assert.throws(() => parseTree('100644 blob abc invalid\tapp.js\0'));
});

test('pinned inventory reproduces exactly', () => {
  const baseline = JSON.parse(readFileSync('docs/architecture/baseline-inventory.json', 'utf8'));
  const actual = audit(baseline.commit);
  for (const key of ['schemaVersion','commit','trackedFiles','trackedBytes','groups','largestRootJS']) {
    assert.deepEqual(actual[key], baseline[key], key);
  }
});

test('documentation index and dependencies are valid', () => {
  const index = JSON.parse(readFileSync('docs/architecture/renewal-index.json', 'utf8'));
  assert.equal(validateIndex(index, process.cwd()), index.documents.length);
  const bad = structuredClone(index);
  bad.documents[0].dependsOn = ['MISSING'];
  assert.throws(() => validateIndex(bad, process.cwd()), /Unknown dependency/);
  const cycle = structuredClone(index);
  cycle.documents[0].dependsOn = [cycle.documents[0].id];
  assert.throws(() => validateIndex(cycle, process.cwd()), /cycle/);
  const missing = structuredClone(index);
  missing.documents[0].path = 'docs/architecture/nonexistent.md';
  assert.throws(() => validateIndex(missing, process.cwd()), /Missing/);
});
