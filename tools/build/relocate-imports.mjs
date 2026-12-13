// Temporary flat-public-layout bridge. Only declared module imports may be relocated.
import { posix } from 'node:path';

function splitSpecifier(specifier) {
  if (typeof specifier !== 'string' || !/^\.{1,2}\//.test(specifier)) throw Error('Expected relative module specifier');
  const at = specifier.search(/[?#]/);
  return at < 0 ? [specifier, ''] : [specifier.slice(0, at), specifier.slice(at)];
}
function resolveSpecifier(from, specifier) {
  const [path, suffix] = splitSpecifier(specifier);
  const resolved = posix.normalize(posix.join(posix.dirname(from), path));
  if (resolved.startsWith('../') || resolved === '..' || posix.isAbsolute(resolved)) throw Error('Import escapes source tree');
  return [resolved, suffix];
}

// Explicit entries keep this transition auditable and avoid general-purpose JS rewriting.
// The exact relative import expression must exist once and resolve to the same module
// on both sides of the source-to-public mapping.
export function relocateImports(text, source, layout) {
  const rules = layout.importRelocations?.[source] ?? [];
  if (!Array.isArray(rules) || (rules.length && !source.endsWith('.js'))) throw Error('Invalid import relocation: ' + source);
  const seen = new Set();
  for (const rule of rules) {
    const before = rule.sourceSpecifier, after = rule.publishedSpecifier;
    if (seen.has(before)) throw Error('Duplicate import relocation: ' + before);
    seen.add(before);
    const [sourceTarget, sourceSuffix] = resolveSpecifier(source, before);
    const [publicTarget, publicSuffix] = resolveSpecifier(layout.files[source], after);
    if (layout.files[sourceTarget] !== publicTarget || sourceSuffix !== publicSuffix) {
      throw Error('Import relocation changes module identity: ' + source + ' ' + before);
    }
    // Current repository uses single-line ESM import/re-export declarations and literal dynamic imports.
    // Replace only the import specifier token, retaining quotes, queries and all other bytes.
    const pattern = /(^[ \t]*(?:import[ \t]+(?:[^;\r\n]*?\bfrom[ \t]*)?|export[ \t]+[^;\r\n]*?\bfrom[ \t]*)|\bimport\([ \t]*)(['"])([^'"\r\n]+)\2/gm;
    let count = 0;
    text = text.replace(pattern, (all, prefix, quote, specifier) => {
      if (specifier !== before) return all;
      count++;
      return prefix + quote + after + quote;
    });
    if (count !== 1) throw Error('Expected one declared import, got ' + count + ': ' + source + ' ' + before);
  }
  return text;
}
