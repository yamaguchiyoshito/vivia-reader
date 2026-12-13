// Strict compatibility gate for mechanical moves: compare every public file and byte.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { manifest } from '../benchmark/shared.mjs';
const [before,after]=process.argv.slice(2);
if(!before||!after)throw Error('Usage: node tools/build/compare-sites.mjs <before> <after>');
const a=manifest(resolve(before)),b=manifest(resolve(after));
assert.deepEqual(b.files,a.files,'Published file inventory/content changed during mechanical move');
console.log('MECHANICAL_PUBLIC_EQUIVALENCE '+JSON.stringify({files:b.files.length,hash:b.hash}));
