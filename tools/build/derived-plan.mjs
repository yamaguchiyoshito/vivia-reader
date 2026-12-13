// Compute exact independent Actions cache keys from the tracked public inputs.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publicFiles } from './stage-site.mjs';
import { planDerived } from './derived-cache.mjs';
const root=realpathSync(process.cwd());
const layout=JSON.parse(readFileSync(join(root,'config/public-site-layout.json'),'utf8'));
const plan=planDerived(root,publicFiles(root,layout));
if(process.env.GITHUB_OUTPUT)writeFileSync(process.env.GITHUB_OUTPUT,Object.values(plan).map(task=>task.name+'_key='+task.key+'\n').join(''),{flag:'a'});
console.log('DERIVED_PLAN '+JSON.stringify(plan));
