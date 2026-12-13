// Match the current published-site staging recipe; no live API, no deployment.
import { cpSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const out = resolve(process.argv[2] ?? '_benchmark_site');
if (existsSync(out)) throw Error('Choose a new output directory: ' + out);
mkdirSync(out, { recursive: true });
for (const name of readdirSync('.')) {
  if (/^[^/]+\.(js|css)$/.test(name) || ['index.html','.nojekyll'].includes(name)) {
    cpSync(name, join(out, name));
  }
}
for (const name of ['assets','data']) cpSync(name, join(out,name), {recursive:true});
mkdirSync(join(out,'analytics'));
for (const name of ['latest.json','history.json']) {
  if (existsSync('analytics/'+name)) cpSync('analytics/'+name, join(out,'analytics',name));
}
for (const [script,args] of [
  ['scripts/build-fragments.mjs',['data',join(out,'data/fragments.json')]],
  ['scripts/build-seeds.mjs',['data','editorial/seed-state.json',join(out,'data/seeds.json')]]
]) execFileSync(process.execPath,[script,...args],{stdio:'inherit'});
