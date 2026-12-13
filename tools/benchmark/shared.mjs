import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { platform, release, arch, cpus, totalmem } from 'node:os';

export const sha = value => createHash('sha256').update(value).digest('hex');
export function percentile(values, p) {
  if (!values.length || !Number.isFinite(p) || p < 0 || p > 1 || values.some(v=>!Number.isFinite(v))) return null;
  const sorted = [...values].sort((a,b)=>a-b);
  return sorted[Math.max(0,Math.ceil(p*sorted.length)-1)];
}
export function stats(values) {
  return {count:values.length,p50:percentile(values,.5),p95:percentile(values,.95),p99:percentile(values,.99),max:percentile(values,1)};
}
export function manifest(root) {
  const walk = dir => readdirSync(dir,{withFileTypes:true}).flatMap(entry => {
    const path = join(dir,entry.name);
    if(entry.isDirectory()) return walk(path);
    if(!entry.isFile()) throw Error('Non-regular benchmark input: '+path);
    return [{path:relative(root,path),sha256:sha(readFileSync(path))}];
  });
  const files=walk(root).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  return {files,hash:sha(JSON.stringify(files))};
}
export function environment() {
  return {commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
    node:process.version,platform:platform(),release:release(),arch:arch(),
    cpu:cpus()[0]?.model,logicalCPUs:cpus().length,totalMemoryBytes:totalmem()};
}
export function report(path, value) {
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,JSON.stringify(value,null,2)+'\n');
}
