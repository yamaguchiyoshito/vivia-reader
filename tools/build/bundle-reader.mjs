// Build the Reader's browser modules with Vite. One output module per source module, as before;
// what changes is the address: m/<content hash>/<public name>. A module's address changes exactly
// when its bytes or the address of something it imports change, so nothing has to be versioned by
// hand. The sources no longer write ?v= on import specifiers; one that does is still read without it.
// No network. Runs in its own process so that staging stays synchronous.
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

export const ENTRY='apps/reader/src/app/index.js';
export const MODULE_DIR='m';
// Pinned Core modules the Reader imports from source. Staging used to paste them into three
// bridge files; they are verified by their own locks (tools/build/reader-*.mjs) and are now
// published as modules of their own.
const CORE=/^packages\/knowledge\/(core\/(parser|model|graph)\/[a-z-]+\.js|excerpt\.js)$/;
// Where the page is a single file and a module has no folder (the offline Wandering preview),
// there is no site root to find and none is needed: that page carries its own data.
export const DATA_ROOT={source:'apps/reader/src/data/resources.js',before:'baseURL=import.meta.url',
  after:"baseURL=URL.canParse('../../',import.meta.url)?new URL(/* @vite-ignore */'../../',import.meta.url):import.meta.url"};
// The shell's one runtime dependency, pinned by package-lock.json. Each of its files is published
// as a module of its own, like the Reader's, under a name that says where it came from.
const VENDOR=/^node_modules\/(react|react-dom|scheduler)\/((?:cjs\/)?[a-z.-]+\.js)$/;
const posix=path=>path.split(sep).join('/');

export function publicName(source,layout){
  if(Object.hasOwn(layout.files,source))return layout.files[source];
  const vendor=VENDOR.exec(source);
  if(vendor)return 'vendor-'+vendor[1]+'-'+vendor[2].replace('cjs/','').replace('.production','');
  if(CORE.test(source))return 'core-'+source.replace(/^packages\/knowledge\/(core\/)?/,'').replaceAll('/','-');
  return null;
}

export async function bundleReader(root,out,layout){
  const {build}=await import('vite');
  // Every reviewed module is an entry: each keeps all of its exports, and a module nothing imports
  // yet (a legacy entry, shared tokens) is still published.
  const sources=Object.keys(layout.files).filter(source=>source.endsWith('.js'));
  const sourceOf=id=>{
    const path=id.replace(/[?#].*$/,'');
    return isAbsolute(path)?posix(relative(root,path)):null;
  };
  const versions={
    name:'vivia:ignore-import-versions',enforce:'pre',
    async resolveId(source,importer,options){
      if(/[?]v=[^&#]*$/.test(source))return this.resolve(source.replace(/[?]v=[^&#]*$/,''),importer,{...options,skipSelf:true});
    }
  };
  // Only reviewed sources reach the public site: the same list that staging has always used.
  const reviewed={
    name:'vivia:reviewed-public-modules',
    transform(code,id){
      if(id.startsWith('\0'))return;
      const source=sourceOf(id);
      if(!source||source.startsWith('../')||!publicName(source,layout))this.error('Unreviewed public module: '+(source??id));
    }
  };
  // The one module that finds the public data beside itself. Its address is now two folders down
  // (m/<hash>/), so the place it starts from is moved back up to the site root.
  const beside={
    name:'vivia:data-beside-site-root',
    transform(code,id){
      if(sourceOf(id)!==DATA_ROOT.source)return;
      const parts=code.split(DATA_ROOT.before);
      if(parts.length!==2)this.error('Expected exactly one data root in '+DATA_ROOT.source);
      return {code:parts.join(DATA_ROOT.after),map:null};
    }
  };
  const fileName=chunk=>{
    const id=chunk.facadeModuleId??'';
    if(id.startsWith('\0')){
      if(id.includes('preload-helper'))return MODULE_DIR+'/[hash]/import-helper.js';
      if(/runtime/.test(id))return MODULE_DIR+'/[hash]/module-helper.js';
      throw Error('Unexpected generated module: '+JSON.stringify(id));
    }
    const name=publicName(sourceOf(id)??'',layout);
    if(!name)throw Error('No public name for module: '+id);
    return MODULE_DIR+'/[hash]/'+name;
  };
  const result=await build({
    configFile:false,root,base:'./',logLevel:'warn',publicDir:false,plugins:[versions,reviewed,beside],
    build:{outDir:out,emptyOutDir:false,target:'es2022',modulePreload:false,copyPublicDir:false,sourcemap:false,reportCompressedSize:false,
      rollupOptions:{input:sources.map(source=>join(root,source)),preserveEntrySignatures:'strict',
        output:{preserveModules:true,entryFileNames:fileName,chunkFileNames:fileName}}}
  });
  const chunks=(Array.isArray(result)?result[0]:result).output.filter(file=>file.type==='chunk');
  const modules={},seen=new Set();
  for(const chunk of chunks){
    const name=chunk.fileName.split('/').pop();
    if(seen.has(name))throw Error('Two modules share the public name '+name);
    seen.add(name);
    const source=chunk.facadeModuleId?.startsWith('\0')?null:sourceOf(chunk.facadeModuleId??'');
    if(source&&Object.hasOwn(layout.files,source))modules[name]={file:chunk.fileName,default:chunk.exports.includes('default'),exports:chunk.exports.length};
  }
  const missing=Object.entries(layout.files).filter(([source,target])=>source.endsWith('.js')&&!modules[target]).map(([source])=>source);
  return {entry:modules[layout.files[ENTRY]].file,modules,missing,count:chunks.length};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [root,out,report]=process.argv.slice(2).map(path=>resolve(path));
  if(!root||!out||!report)throw Error('Usage: node tools/build/bundle-reader.mjs <root> <out> <report.json>');
  if(existsSync(report))throw Error('Report already exists: '+report);
  const layout=JSON.parse(readFileSync(join(root,'config/public-site-layout.json'),'utf8'));
  mkdirSync(out,{recursive:true});mkdirSync(dirname(report),{recursive:true});
  writeFileSync(report,JSON.stringify(await bundleReader(root,out,layout)));
}
