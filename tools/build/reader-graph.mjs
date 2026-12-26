import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyCore,verifyCoreRelease} from './core-release.mjs';

const distribution={
  lock:'config/vivia-graph.lock.json',
  paths:{'connections.js':'graph/connections.js','relations.js':'graph/relations.js'}
};
export const verifyGraph=root=>verifyCore(root,distribution);
export const verifyGraphRelease=(root,get)=>verifyCoreRelease(root,distribution,get);
export const relationsSource='apps/reader/src/data/relations.js';

// The browser still loads only the historical flat relations.js. The extraction
// is deliberately limited to the exact pinned function and adapter signatures.
export function inlineRelations(source,assets){
  const code=assets['relations.js'].toString();
  const match=/^\/\/ [^\n]+\nexport function buildRelations\(books, connections\) \{\n([\s\S]+)  return \{pages, byId, incoming, outgoing\};\n\}\n$/.exec(code);
  assert.ok(match,'unexpected Core graph signature');
  const header="import {buildRelations} from '../../../../packages/knowledge/core/graph/relations.js';\n";
  const call='  const {pages, byId, incoming, outgoing} = buildRelations(books, connections);\n';
  assert.ok(source.startsWith(header)&&source.split(header).length===2,'expected one graph import');
  const parts=source.slice(header.length).split(call);
  assert.equal(parts.length,2,'expected one graph call');
  return parts[0]+match[1]+parts[1];
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const mode=process.argv[2];
  assert.ok(['check','verify-release'].includes(mode),'expected check or verify-release');
  const pin=mode==='check'?verifyGraph(process.cwd()).pin:await verifyGraphRelease(process.cwd());
  console.log('READER_GRAPH',mode,pin.version,pin.commit,Object.keys(pin.assets).length);
}
