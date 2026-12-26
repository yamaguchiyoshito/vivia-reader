import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyCore,verifyCoreRelease} from './core-release.mjs';

const lock='config/vivia-knowledge.lock.json';
const paths={
  'fragments.js':'parser/fragments.js',
  'seeds.js':'model/seeds.js',
  'seed-compiler.mjs':'parser/node/seed-compiler.mjs',
  'epistemic-seed.schema.json':'model/schemas/epistemic-seed.schema.json'
};
const distribution={lock,paths};
export const verifyKnowledge=root=>verifyCore(root,distribution);
export const verifyRelease=(root,get)=>verifyCoreRelease(root,distribution,get);

// Expand only the pinned module regions into the historical flat browser files.
// Exact anchors keep missing, duplicated or changed bridges from silently shipping.
function replace(text,anchor,value){
  const parts=text.split(anchor);
  assert.equal(parts.length,2,'expected exactly one '+anchor.trim());
  return parts[0]+value+parts[1];
}
function region(text,name,exports=[]){
  const start=text.split('// region '+name+'\n');
  const end=text.split('// endregion '+name+'\n');
  assert.ok(start.length===2&&end.length===2&&start[0].length<end[0].length,'invalid region '+name);
  let body=end[0].slice(text.length-start[1].length);
  for(const key of exports)body=replace(body,'function '+key+'(','export function '+key+'(');
  return body;
}
export const bridges={
  'packages/knowledge/fragments/index.js':'fragments.js',
  'packages/knowledge/seeds/model.js':'seed-model.js'
};
export function inlineKnowledge(source,text,assets){
  if(bridges[source]==='fragments.js'){
    const code=assets['fragments.js'].toString();
    const matches=code.match(/^export const charCount=.+\n/gm)??[];
    assert.equal(matches.length,1,'expected exactly one charCount');
    text=replace(text,"import {charCount,createFragmentParser} from '../core/parser/fragments.js';\nexport {charCount};\nconst parser=createFragmentParser(S);\n",
      region(code,'segmentation')+matches[0]);
    text=replace(text,'export const {extractBodyFragments,extractExcerptFragments}=parser;\n',
      region(code,'extraction',['extractBodyFragments','extractExcerptFragments']));
    return replace(text,'export const {validateFragmentIndex,excerptFallbackIndex}=parser;\n',
      region(code,'index',['validateFragmentIndex','excerptFallbackIndex']));
  }
  assert.equal(bridges[source],'seed-model.js');
  const code=assets['seeds.js'].toString();
  text=replace(text,"import {normalizeWord,countChars,classifySeed,createSeedValidator} from '../core/model/seeds.js';\nexport {normalizeWord,countChars,classifySeed};\n",
    region(code,'words'));
  return replace(text,'export const validateSeedLibrary=createSeedValidator(S.selection);\n',
    region(code,'validation',['validateSeedLibrary']));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const mode=process.argv[2];
  assert.ok(['check','verify-release'].includes(mode),'expected check or verify-release');
  const pin=mode==='check'?verifyKnowledge(process.cwd()).pin:await verifyRelease(process.cwd());
  console.log('READER_KNOWLEDGE',mode,pin.version,pin.commit,Object.keys(pin.assets).length);
}
