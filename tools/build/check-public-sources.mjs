// Check the actual declared public JS sources, not obsolete root glob patterns.
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { publicFiles } from './stage-site.mjs';
const root=realpathSync(process.cwd());
const layout=JSON.parse(readFileSync(join(root,'config/public-site-layout.json'),'utf8'));
const sources=publicFiles(root,layout).filter(x=>x.target.endsWith('.js'));
for(const {source} of sources)execFileSync(process.execPath,['--check',join(root,source)],{stdio:'inherit'});
console.log('PUBLIC_SOURCE_SYNTAX '+JSON.stringify({checked:sources.length}));
