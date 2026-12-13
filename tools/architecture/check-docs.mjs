import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const statuses = new Set(['active', 'observed', 'proposed', 'superseded']);
export function validateIndex(index, root) {
  if (index?.schemaVersion !== 1 || !Array.isArray(index.documents) || !index.documents.length) {
    throw new Error('Invalid documentation index');
  }
  const ids = new Map(), paths = new Set();
  for (const doc of index.documents) {
    if (!/^[A-Z][A-Z0-9-]+$/.test(doc.id) || ids.has(doc.id) || paths.has(doc.path) ||
        typeof doc.path !== 'string' || !doc.path.endsWith('.md') || isAbsolute(doc.path) ||
        !statuses.has(doc.status) || typeof doc.kind !== 'string' || !Array.isArray(doc.scope) ||
        !doc.scope.length || doc.scope.some(s => typeof s !== 'string' || !s) ||
        !Array.isArray(doc.dependsOn)) throw new Error('Invalid or duplicate document: ' + doc.id);
    const path = resolve(root, doc.path), rel = relative(root, path);
    if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(path) || !statSync(path).isFile()) {
      throw new Error('Missing/outside document: ' + doc.path);
    }
    ids.set(doc.id, doc); paths.add(doc.path);
  }
  const visiting = new Set(), done = new Set();
  function visit(id) {
    if (!ids.has(id)) throw new Error('Unknown dependency: ' + id);
    if (visiting.has(id)) throw new Error('Documentation dependency cycle: ' + id);
    if (done.has(id)) return;
    visiting.add(id);
    for (const dep of ids.get(id).dependsOn) visit(dep);
    visiting.delete(id); done.add(id);
  }
  for (const id of ids.keys()) visit(id);
  return ids.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(process.argv[2] ?? '.');
  const index = JSON.parse(readFileSync(resolve(root, 'docs/architecture/renewal-index.json'), 'utf8'));
  console.log('Validated documentation index:', validateIndex(index, root), 'documents');
}
