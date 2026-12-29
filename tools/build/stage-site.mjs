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
import { planDerived, runDerived } from './derived-cache.mjs';
import { ENTRY, MODULE_DIR } from './bundle-reader.mjs';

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

// The bundler is build-time tooling pinned by package-lock.json. A checkout that has not
// installed it yet does so once; nothing from it is published except the modules it writes.
function ensureBundler(root) {
  if (existsSync(join(root,'node_modules/vite/package.json'))) return;
  execFileSync('npm',['ci','--ignore-scripts','--no-audit','--no-fund'],{cwd:root,stdio:['ignore','ignore','inherit']});
}
const scriptTag=/<script type="module" src="\.\/app\.js\?v=[^"]*"><\/script>/g;
// Browser modules: m/<content hash>/<public name>. Each public name also stays at the site root
// as a one-line module that passes its exports on, so an address published before this change,
// a tool or a check that names a module still reaches the same module instance.
function bundleModules(root,temp,layout) {
  ensureBundler(root);
  const report=join(temp,'.bundle.json');
  execFileSync(process.execPath,[join(root,'tools/build/bundle-reader.mjs'),root,temp,report],{cwd:root,stdio:['ignore','inherit','inherit']});
  const {entry,modules,missing,count}=readJSON(report);
  rmSync(report);
  if (missing.length) throw Error('Reviewed module was not built: '+missing.join(', '));
  for (const [name,module] of Object.entries(modules)) {
    if (!safePath(name)||name.includes('/')||!module.file.startsWith(MODULE_DIR+'/')||!lstatSync(join(temp,module.file)).isFile()) throw Error('Invalid built module: '+name);
    const from=JSON.stringify('./'+module.file);
    writeFileSync(join(temp,name),'export * from '+from+';\n'+(module.default?'export {default} from '+from+';\n':''),{flag:'wx'});
  }
  const html=join(temp,layout.files['apps/reader/index.html']),text=readFileSync(html,'utf8');
  if (modules[layout.files[ENTRY]]?.file!==entry||text.match(scriptTag)?.length!==1) throw Error('Expected exactly one Reader entry script');
  writeFileSync(html,text.replace(scriptTag,'<script type="module" src="./'+entry+'"></script>'));
  return count;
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
    // The reviewed bridges are still read the way staging used to paste them, so that a changed
    // bridge or a drifted Core asset stops the build; the modules themselves come from the bundler.
    inlineRelations(readFileSync(join(root,relationsSource),'utf8'),graph.assets);
    for (const source of Object.keys(bridges)) inlineKnowledge(source,readFileSync(join(root,source),'utf8'),assets);
    inlineExcerpt(root,readFileSync(join(root,'apps/reader/src/data/articles.js'),'utf8'));
    for (const {source,target} of entries) {
      if (source.endsWith('.js')) continue;
      const to=join(temp,target);
      mkdirSync(dirname(to),{recursive:true});
      copyFileSync(join(root,source),to);
    }
    const modules=bundleModules(root,temp,layout);
    mkdirSync(join(temp,'analytics'),{recursive:true});
    // Fingerprint source inputs; only the staged public inputs are used for generation.
    const tasks=runDerived(root,join(temp,'data'),planDerived(root,entries),{cacheRoot});
    for (const name of layout.generated) if (!lstatSync(join(temp,name)).isFile()) throw Error('Missing generated file: '+name);
    verifyInterface(root,temp);
    verifyRuntime(root);
    verifyControls(root,temp);
    renameSync(temp,out);
    return {copied:entries.length,generated:layout.generated.length,modules,tasks};
  } finally { rmSync(temp,{recursive:true,force:true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log('Public staging:', JSON.stringify(stageSite(process.argv[2]??'_site')));
}
