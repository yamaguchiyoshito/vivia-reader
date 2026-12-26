// Compare two checkouts using only the base's public articles and one Node/ICU runtime.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

if(process.argv.length!==3)throw Error('Usage: node tools/build/compare-excerpts.mjs <base-reader>');
const base=realpathSync(process.argv[2]),candidate=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
if(base===candidate)throw Error('A distinct base checkout is required');
const facade='apps/reader/src/data/articles.js';
const {routeExcerpt:before}=await import(pathToFileURL(join(base,facade)));
const {routeExcerpt:after}=await import(pathToFileURL(join(candidate,facade)));
const {routeExcerpt:core}=await import('../../packages/knowledge/excerpt.js');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=value=>JSON.stringify(value)+'\n';
const files=readdirSync(join(base,'data')).filter(f=>/^[a-f0-9]{24}\.json$/.test(f)).sort();
if(files.length!==75)throw Error('Expected 75 public trial articles');
const rows=[],pages=[];
for(const name of files){
  const id=name.slice(0,-5);
  let page;
  try{page=JSON.parse(readFileSync(join(base,'data',name),'utf8'))}
  catch{throw Error('Could not parse public article at index '+pages.length)}
  const {title,lines,image}=page;
  pages.push({id,title,descriptions:lines,image});
  for(const options of [[180,2],[260,4]]){
    // Phase 1 used a placeholder before the complete stored line sequence.
    const run=fn=>fn([{},...lines.map(text=>({text}))],...options);
    const expected=run(before);
    if(typeof expected!=='string'||run(core)!==expected||run(after)!==expected)
      throw Error('Excerpt mismatch at comparison '+rows.length);
    rows.push([id,...options,expected]);
  }
}
console.log('EXCERPT_EQUIVALENCE',rows.length,'sha256',sha(json(rows)));

const synthetic=[
  {id:'1',title:'詳細から補完',created:12,descriptions:['詳細から補完','元のChatGPT会話','https://chatgpt.com/c/ignore']},
  {id:'2',title:'複合',created:34,descriptions:['複合','元のChatGPT会話','https://chatgpt.com/c/ignore',
    '[abc.icon]','code:js','  skip','table:abc','  skip','質問：','[[見出し]]','[https://example.org/ 表示]',
    '末尾 https://example.org/out','四つ目','五つ目']},
  {id:'3',title:'長文',created:56,descriptions:['あ'.repeat(500)]},
  {id:'4',title:'custom-scripts',descriptions:['除外']}
];
const temp=mkdtempSync(join(tmpdir(),'vivia-excerpts-'));
function build(root,mode,fixture){
  const input=join(temp,'input.json'),opening=join(temp,'opening.json'),output=join(temp,'output.json');
  writeFileSync(input,json({pages:fixture}));
  writeFileSync(opening,json({1:['元のChatGPT会話','代替','二行目','三行目']}));
  const args=[join(root,'scripts','build-'+mode+'.mjs'),input,output];
  if(mode==='shelf')args.push(opening);
  execFileSync(process.execPath,args,{cwd:root,stdio:'ignore',timeout:60000});
  const bytes=readFileSync(output);
  rmSync(output);
  return bytes;
}
try{
  for(const [label,fixture] of [['public',pages],['synthetic',synthetic]]){
    for(const mode of ['shelf','landscape']){
      const bytes=build(base,mode,fixture);
      if(!bytes.equals(build(candidate,mode,fixture)))throw Error(mode+' '+label+' output bytes differ');
      const data=JSON.parse(bytes),shelf=mode==='shelf',entries=shelf?data:data.pages;
      if(entries.length!==(fixture===pages?75:3))throw Error(mode+' unexpected record count');
      if(fixture===synthetic && (entries[0].excerpt!==(shelf?'代替 二行目':'')||
          entries[1].excerpt!==(shelf?'見出し 表示':'見出し 表示 末尾  四つ目')||
          entries[2].excerpt!=='あ'.repeat(shelf?179:259)+'…'))throw Error(mode+' synthetic edge case failed');
      console.log('BUILD_EQUIVALENCE',mode,label,entries.length,bytes.length,'bytes sha256',sha(bytes));
    }
  }
}finally{rmSync(temp,{recursive:true,force:true})}
