// Build the public static artifact only. No network, private stores, or deployment.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bridges, inlineKnowledge, verifyKnowledge } from './reader-knowledge.mjs';
import { verifyGraph, inlineRelations, relationsSource } from './reader-graph.mjs';
import { inlineExcerpt } from './reader-excerpt.mjs';
import { verifyInterface } from './interface-css.mjs';
import { verifyControls } from './reader-controls.mjs';
import { verifyRuntime } from './reader-runtime.mjs';
import { relocateImports } from './relocate-imports.mjs';
import { planDerived, runDerived } from './derived-cache.mjs';

const safePath = path => typeof path === 'string' && path.length > 0 &&
  !isAbsolute(path) && !path.includes('\\') && path.split('/').every(p => p && p !== '.' && p !== '..');
const readJSON = path => JSON.parse(readFileSync(path, 'utf8'));

export function publicFiles(root, layout) {
  if (layout?.schemaVersion !== 1 || !layout.files || !layout.optionalFiles ||
      !Array.isArray(layout.trees) || !Array.isArray(layout.generated)) throw Error('Invalid public layout');
  const tracked = new Set(execFileSync('git', ['ls-files', '-z', '--cached'], {
    cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024
  }).split('\0').filter(Boolean));
  const entries = new Map(), targets = new Set();
  function add(source, target, optional = false) {
    if (!safePath(source) || !safePath(target)) throw Error('Invalid path in public layout');
    if (!tracked.has(source)) {
      if (optional && !existsSync(join(root, source))) return;
      throw Error('Public source must be tracked: ' + source);
    }
    const abs = join(root, source);
    if (!lstatSync(abs).isFile() || realpathSync(abs) !== abs) throw Error('Non-regular public source: ' + source);
    if (entries.has(source) || targets.has(target)) throw Error('Duplicate public path: ' + target);
    entries.set(source, target); targets.add(target);
  }
  for (const [source, target] of Object.entries(layout.files)) add(source, target);
  for (const tree of layout.trees) {
    if (!safePath(tree.source) || !safePath(tree.target) || typeof tree.pattern !== 'string') throw Error('Invalid tree policy');
    const pattern = new RegExp(tree.pattern);
    for (const source of tracked) {
      if (!source.startsWith(tree.source + '/')) continue;
      const suffix = source.slice(tree.source.length + 1);
      if (!pattern.test(suffix)) throw Error('Unreviewed public tree file: ' + source);
      add(source, tree.target + '/' + suffix);
    }
  }
  for (const [source, target] of Object.entries(layout.optionalFiles)) add(source, target, true);
  const generated = new Set(layout.generated);
  if (generated.size !== 3 || !['data/fragments.json','data/seeds.json','data/seeds-fallback.json'].every(p=>generated.has(p))) {
    throw Error('Unexpected generated-output contract');
  }
  // A tracked generated output may be overwritten only by the documented builders.
  return [...entries].map(([source, target]) => ({source, target})).sort((a,b)=>a.target<b.target?-1:a.target>b.target?1:0);
}

export function stageSite(destination, sourceRoot = process.cwd(), {cacheRoot=process.env.VIVIA_DERIVED_CACHE_DIR||null} = {}) {
  const root = realpathSync(sourceRoot), out = resolve(destination), rel = relative(root, out);
  if (!rel || ['assets','data','analytics','editorial','pie','publication'].some(p => rel === p || rel.startsWith(p+sep))) {
    throw Error('Unsafe output directory');
  }
  if (existsSync(out)) throw Error('Output already exists: ' + out);
  const layout = readJSON(join(root, 'config/public-site-layout.json'));
  const entries = publicFiles(root, layout);
  const {assets}=verifyKnowledge(root);
  const graph=verifyGraph(root);
  if(layout.files[relationsSource]!=='relations.js'||Object.hasOwn(layout.importRelocations??{},relationsSource)){
    throw Error('Invalid relations bridge');
  }
  for(const [source,target] of Object.entries(bridges)){
    if(layout.files[source]!==target || Object.hasOwn(layout.importRelocations??{},source))throw Error('Invalid knowledge bridge: '+source);
  }
  execFileSync('git',['ls-files','--error-unmatch','packages/knowledge/excerpt.js','config/vivia-core.lock.json'],{cwd:root,stdio:'pipe'});
  if(!Object.hasOwn(layout.importRelocations ?? {}, 'apps/reader/src/data/articles.js'))throw Error('Missing articles bridge');
  for (const source of Object.keys(layout.importRelocations ?? {})) {
    if (!Object.hasOwn(layout.files, source)) throw Error('Unknown relocated source: ' + source);
  }
  const state = join(root,'editorial/seed-state.json');
  if (existsSync(state)) {
    execFileSync('git',['ls-files','--error-unmatch','editorial/seed-state.json'],{cwd:root,stdio:'pipe'});
    if (!lstatSync(state).isFile() || realpathSync(state) !== state) throw Error('Invalid editorial state path');
  }
  mkdirSync(dirname(out),{recursive:true});
  const temp = mkdtempSync(join(dirname(out),'.vivia-stage-'));
  try {
    for (const {source,target} of entries) {
      const to=join(temp,target);
      mkdirSync(dirname(to),{recursive:true});
      if (source===relationsSource) {
        writeFileSync(to,inlineRelations(readFileSync(join(root,source),'utf8'),graph.assets));
      } else if (Object.hasOwn(bridges,source)) {
        writeFileSync(to,inlineKnowledge(source,readFileSync(join(root,source),'utf8'),assets));
      } else if (Object.hasOwn(layout.importRelocations ?? {}, source)) {
        const text=readFileSync(join(root,source),'utf8');
        const content=source==='apps/reader/src/data/articles.js'?inlineExcerpt(root,text):text;
        writeFileSync(to, relocateImports(content,source,layout));
      } else copyFileSync(join(root,source),to);
    }
    mkdirSync(join(temp,'analytics'),{recursive:true});
    // Fingerprint source inputs; only the staged public inputs are used for generation.
    const tasks=runDerived(root,join(temp,'data'),planDerived(root,entries),{cacheRoot});
    for (const name of layout.generated) if (!lstatSync(join(temp,name)).isFile()) throw Error('Missing generated file: '+name);
    verifyInterface(root,temp);
    verifyRuntime(root,temp);
    verifyControls(root,temp);
    renameSync(temp,out);
    return {copied:entries.length,generated:layout.generated.length,tasks};
  } finally { rmSync(temp,{recursive:true,force:true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log('Public staging:', JSON.stringify(stageSite(process.argv[2]??'_site')));
}
