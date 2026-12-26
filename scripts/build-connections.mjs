import {buildConnections} from '../packages/knowledge/core/graph/connections.js';
export {buildConnections, citation} from '../packages/knowledge/core/graph/connections.js';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const read = path => JSON.parse(readFileSync(path, 'utf8'));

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
