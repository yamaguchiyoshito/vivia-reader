import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const normalize = text => text.replace(/_/g, ' ').normalize('NFKC').trim().toLowerCase();

// Keep the visible context of the first matching link. Omit unrelated URLs in surrounding text.
function plain(text) {
  return text.replace(/https?:\/\/[^\s\[\]]+/gu, '').replace(/\[+([*/_~-]+\s+)?/g, '').replace(/\]+/g, '').trim();
}
export function citation(lines, target) {
  let codeDepth = null;
  for (const line of lines.slice(1)) {
    const text = line.text;
    if (!text.trim()) continue;
    const indent = text.length - text.trimStart().length;
    if (codeDepth !== null && indent > codeDepth) continue;
    codeDepth = null;
    if (/^\s*(?:code|table):/.test(text)) { codeDepth = indent; continue; }
    for (const match of text.matchAll(/\[\[([^\[\]]*)\]\]|\[([^\[\]]+)\]|(?:^|[\s　])#([^\s#\[\]]+)/gu)) {
      const label = match[2] || match[3];
      if (!label || normalize(label) !== normalize(target.title) || !line.id) continue;
      const left = plain(text.slice(0, match.index));
      const right = plain(text.slice(match.index + match[0].length));
      return [line.id, (left.length>64?'…':'')+left.slice(-64), label, right.slice(0,96)+(right.length>96?'…':'')];
    }
  }
  return null;
}

// index: title index entries {id,title,links}; metadata: page-list entries {id,linked};
// linesFor(id): source lines [{id,text}] used for the citation, or [] when unavailable.
export function buildConnections(books, index, metadata, linesFor) {
  const ids = new Set(books.map(book => book.id));
  const pages = index.filter(page => ids.has(page.id));
  if (new Set(pages.map(page => page.id)).size !== ids.size) throw Error('The title index must cover the shelf snapshot.');
  const byTitle = new Map(pages.map(page => [page.title, page]));
  const byKey = new Map();
  for (const page of pages) {
    const key = normalize(page.title);
    byKey.set(key, byKey.has(key) ? null : page);
  }
  const edges = {};
  for (const page of pages) {
    const targets = page.links.map(title => byTitle.get(title) || byKey.get(normalize(title)))
      .filter(target => target && target.id !== page.id);
    if (!targets.length) continue;
    const lines = linesFor(page.id);
    edges[page.id] = Object.fromEntries(targets.map(target => [target.id, citation(lines, target)]));
  }
  if (new Set(metadata.filter(page => ids.has(page.id)).map(page => page.id)).size !== ids.size) throw Error('Missing article metadata.');
  const linked = metadata.filter(page => ids.has(page.id) && page.linked > 0).map(page => page.id);
  return {edges, linked};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [indexPath, metadataPath, articlesDir, outputPath] = process.argv.slice(2);
  if (!outputPath) throw Error('Usage: node scripts/build-connections.mjs titles.json pages.json article-directory output.json');
  const books = read(new URL('../data/shelf.json', import.meta.url));
  const linesFor = id => {
    const detailPath = join(articlesDir, id + '.json');
    return existsSync(detailPath) ? read(detailPath).lines : [];
  };
  writeFileSync(outputPath, JSON.stringify(buildConnections(books, read(indexPath), read(metadataPath).pages, linesFor)) + '\n');
}
