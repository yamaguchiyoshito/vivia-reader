// Reproducible, read-only inventory. Inspect tracked Git objects, never private working files.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const definitions = {
  "rootJS": "^[^/]+\\.js$",
  "rootCSS": "^[^/]+\\.css$",
  "workflows": "^\\.github/workflows/",
  "scripts": "^scripts/",
  "tests": "^tests/",
  "data": "^data/",
  "markdown": "\\.md$",
  "pie": "^pie/"
};

export function parseTree(raw) {
  return raw.split('\0').filter(Boolean).flatMap(entry => {
    const tab = entry.indexOf('\t');
    if (tab < 0) throw new Error('Invalid git ls-tree record');
    const [mode, type, sha, size] = entry.slice(0, tab).trim().split(/\s+/);
    if (!mode || !sha || !type || size === undefined) throw new Error('Invalid tree metadata');
    if (type !== 'blob') return [];
    const bytes = Number(size);
    if (!/^\d+$/.test(size) || !Number.isSafeInteger(bytes)) throw new Error('Invalid blob size');
    return [{ path: entry.slice(tab + 1), bytes }];
  });
}

export function summarize(files, commit) {
  const groups = Object.fromEntries(Object.entries(definitions).map(([name, pattern]) => {
    const matches = files.filter(file => new RegExp(pattern).test(file.path));
    return [name, { count: matches.length, bytes: matches.reduce((sum, file) => sum + file.bytes, 0) }];
  }));
  return {
    schemaVersion: 1, commit, trackedFiles: files.length,
    trackedBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    groups,
    largestRootJS: files.filter(file => /^[^/]+\.js$/.test(file.path))
      .sort((a, b) => b.bytes - a.bytes || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)).slice(0, 10),
  };
}

export function audit(ref = 'HEAD', cwd = process.cwd()) {
  const git = args => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const commit = git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).trim();
  const raw = git(['ls-tree', '-r', '-l', '-z', commit]);
  return summarize(parseTree(raw), commit);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(audit(process.argv[2] ?? 'HEAD'), null, 2));
}
