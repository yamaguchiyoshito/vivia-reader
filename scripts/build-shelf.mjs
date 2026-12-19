// Use a Cosense page list, optionally supplemented with the opening lines of individual pages.
import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {routeExcerpt} from '../apps/reader/src/data/articles.js';

function opening(title, lines = []) {
  const publicLines = lines.filter(t => typeof t === 'string' && t.trim() !== title &&
    !/元のChatGPT会話|chatgpt\.com\/c\//i.test(t));
  return routeExcerpt([{}, ...publicLines.map(text => ({text}))], 180, 2);
}

export function buildShelf(pages, openings = {}) {
  const books = new Map();
  for (const p of pages) {
    if (!p.id || !p.title || /^(ymgc|settings|new|custom-scripts)$|\.icon$/i.test(p.title)) continue;
    const excerpt = opening(p.title, p.descriptions) || opening(p.title, openings[p.id]);
    books.set(p.id, {id:p.id, title:p.title, created:p.created ?? null, excerpt});
  }
  return [...books.values()];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , input, output, openingFile] = process.argv;
  if (!input || !output) throw Error('Usage: node scripts/build-shelf.mjs pages.json data/shelf.json [openings.json]');
  const {pages} = JSON.parse(readFileSync(input, 'utf8'));
  const openings = openingFile ? JSON.parse(readFileSync(openingFile, 'utf8')) : {};
  writeFileSync(output, JSON.stringify(buildShelf(pages, openings)) + '\n');
}
