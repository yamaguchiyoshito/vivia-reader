// Deterministic editorial extraction and compilation. Original text is never generated or paraphrased.
import {createHash} from 'node:crypto';
import {SEED_SPEC as S,normalizeWord,countChars,classifySeed,validateSeedLibrary} from '../packages/knowledge/seeds/model.js';
export const POLICY_VERSION=1;
export const sha=s=>createHash('sha256').update(s).digest('hex');
const sentenceSegmenter=new Intl.Segmenter('ja',{granularity:'sentence'});
const wordSegmenter=new Intl.Segmenter('ja',{granularity:'word'});
const titleKey=s=>s.normalize('NFKC').replace(/_/g,' ').trim().toLowerCase();
const contextDependent=/^(?:上述|前述|後述|以下の(?:図|表|内容|通り)|上記|下記|この図|この表|次の図|これらの項目|このように|図\s*\d|FIG\.?\s*\d|出典|参考文献|参考リンク|関連ページ|元のChatGPT会話|質問[：:]|回答[：:]|ChatGPT[：:]|目次|注記[：:]|キャプション)/iu;
export function eligiblePage(p){
 return p&&/^[a-f0-9]{24}$/.test(p.id)&&typeof p.title==='string'&&p.title.trim()&&!/^(?:ymgc|settings|new|custom-scripts|vivia\.)$|\.icon$/iu.test(p.title);
}
function textEligible(text,title,{explicit=false,excerpt=false}={}){
 const n=countChars(text);
 if(n<S.selection.minChars||n>S.selection.maxChars||normalizeWord(text)===normalizeWord(title)||contextDependent.test(text))return false;
 if(!explicit&&!/[。！？!?\.][」』”’）)]*$/u.test(text))return false;
 if(!/[\p{L}]/u.test(text)||/^(?:[-*•・#>]|\d+[.)、：:])/u.test(text)||/[\[\]#`<>]|https?:\/\/|\/files\/|\t|…|\.\.\./u.test(text))return false;
 if(excerpt&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]\s+[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text))return false;
 if(text.startsWith(title+' ')||text.startsWith(title+'―'))return false;
 for(const [a,b] of [['「','」'],['『','』'],['（','）'],['(',')'],['【','】']])if(text.split(a).length!==text.split(b).length)return false;
 return true;
}
function seedFrom(p,raw,source,line,lineId,start,end,hash,explicit){
 const text=raw.slice(start,end);
 return {id:'seed-'+sha(p.id+'\0'+text).slice(0,32),articleId:p.id,text,kind:classifySeed(text),origin:explicit?'seeding':'extraction',source,line,lineId:lineId??null,start,end,sourceHash:hash,sourceUpdated:p.updated??null,sourceCommit:p.commitId??null};
}
function extractSegments(p,raw,source,line,lineId,from,to,hash,explicit=false){
 const content=raw.slice(from,to),out=[];
 const segments=explicit?[{segment:content,index:0}]:sentenceSegmenter.segment(content);
 for(const {segment,index} of segments){
  const text=segment.trim(),start=from+index+segment.indexOf(text),end=start+text.length;
  if(!textEligible(text,p.title,{explicit,excerpt:source==='stored-excerpt'}))continue;
  out.push(seedFrom(p,raw,source,line,lineId,start,end,hash,explicit));
 }
 return out;
}
function unique(items){return [...new Map(items.map(x=>[x.id,x])).values()]}
const noiseTerms=new Set(['する','いる','ある','なる','こと','もの','ため','これ','それ','その','この','ない','よう','場合','人間','情報','記事','意味','できる','考える','必要','について','です','ます']);
function termsFor(title,seeds){
 const tally=new Map();
 for(const {segment,isWordLike} of wordSegmenter.segment([title,...seeds.map(s=>s.text)].join(' '))){
  const s=segment.normalize('NFKC').toLowerCase();
  if(!isWordLike||countChars(s)<2||countChars(s)>24||noiseTerms.has(s)||!/[\p{Script=Han}\p{Script=Katakana}A-Za-z]/u.test(s)||/^\d+$/.test(s))continue;
  tally.set(s,(tally.get(s)??0)+1);
 }
 return [...tally].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ja')).slice(0,16).map(x=>x[0]);
}
export function extractPage(p,lines,{source='synced-body',links=[]}={}){
 if(!eligiblePage(p)||!Array.isArray(lines)||lines.length===0)throw Error('Invalid source page');
 const raw=lines.map(l=>typeof l==='string'?l:l?.text);
 if(raw.some(s=>typeof s!=='string'))throw Error('Invalid source lines: '+p.id);
 const titleMismatch=raw[0].trim()!==p.title.trim();
 const hash=sha(JSON.stringify(raw)),explicit=p.title===S.selection.explicitPage;
 const tags=new Set(),seeds=[];let block=null,metadata=false;
 const denied=titleMismatch||raw.some(l=>/(?:^|\s)#(?:波紋対象外|no-ripple)(?=$|\s)/iu.test(l));
 for(let i=1;i<raw.length;i++){
  const line=raw[i],trimmed=line.trim();if(!trimmed)continue;
  const indent=line.length-line.trimStart().length;
  if(block!==null&&indent>block)continue;block=null;
  if(/^(?:code|table):/i.test(trimmed)){block=indent;continue}
  for(const m of line.matchAll(/(?:^|\s)#([^\s#\[\]]{1,50})/gu))tags.add(m[1].normalize('NFKC'));
  if(contextDependent.test(trimmed)){metadata=true;continue}
  if(metadata){if(indent>0||/^\[|^#|^https?:/i.test(trimmed))continue;metadata=false}
  if(denied||trimmed.startsWith('>')||trimmed.startsWith('#'))continue;
  const wrapper=/^\[[*/_~-]+\s+([^\[\]]+)\]$/u.exec(trimmed);
  const start=wrapper?line.indexOf(wrapper[1],indent):indent,end=wrapper?start+wrapper[1].length:line.trimEnd().length;
  if(/[\[\]`<>\t]|https?:\/\/|\/files\//u.test(line.slice(start,end)))continue;
  seeds.push(...extractSegments(p,line,source,i,typeof lines[i]==='object'?lines[i].id:null,start,end,hash,explicit));
 }
 const list=unique(seeds);
 return {id:p.id,title:p.title,created:p.created??null,updated:p.updated??null,commitId:p.commitId??null,sourceHash:hash, ...(titleMismatch?{excludedReason:'title-line-mismatch'}:{}),tags:[...tags].sort(),terms:termsFor(p.title,list),links:[...new Set(links.filter(x=>typeof x==='string'))].sort(),seeds:list};
}
export function extractExcerpt(p,excerpt,links=[]){
 const hash=sha(excerpt),seeds=unique(extractSegments(p,excerpt,'stored-excerpt',null,null,0,excerpt.length,hash));
 return {id:p.id,title:p.title,created:p.created??null,updated:p.updated??null,commitId:null,sourceHash:hash,tags:[],terms:termsFor(p.title,seeds),links,seeds};
}
function grams(text){
 const a=Array.from(normalizeWord(text)),n=S.selection.ngram,out=new Set();
 for(let i=0;i<=a.length-n;i++)out.add(a.slice(i,i+n).join(''));
 return out;
}
// Exact duplicates and near-duplicates: deterministic ordering, explicit seeding first.
// The inverted index avoids comparing every possible pair.
export function deduplicate(seeds){
 const seen=new Set(),posting=new Map(),accepted=[],sets=[];
 const sorted=[...seeds].sort((a,b)=>Number(b.origin==='seeding')-Number(a.origin==='seeding')||a.id.localeCompare(b.id));
 for(const seed of sorted){
  const key=normalizeWord(seed.text);if(seen.has(key))continue;
  const g=grams(seed.text),hits=new Map();
  for(const x of g)for(const i of posting.get(x)??[])hits.set(i,(hits.get(i)??0)+1);
  if([...hits].some(([i,n])=>n/(g.size+sets[i].size-n)>=S.selection.nearDuplicateJaccard))continue;
  const idx=accepted.length;accepted.push(seed);sets.push(g);seen.add(key);
  for(const x of g){if(!posting.has(x))posting.set(x,[]);posting.get(x).push(idx)}
 }
 return accepted;
}
export function compileLibrary(state,mode='synced'){
 const records=Object.values(state.pages).sort((a,b)=>a.id.localeCompare(b.id));
 const byTitle=new Map(records.map(p=>[titleKey(p.title),p.id]));
 const seeds=deduplicate(records.flatMap(p=>p.seeds)),ids=new Set(seeds.map(s=>s.articleId));
 const pages=records.filter(p=>ids.has(p.id)).map(({id,title,created,updated,tags,terms})=>({id,title,created,updated,tags,terms}));
 const edges={};
 for(const p of records.filter(p=>ids.has(p.id))){
  const targets=[...new Set(p.links.map(t=>byTitle.get(titleKey(t))))].filter(id=>id&&id!==p.id&&ids.has(id));
  if(targets.length)edges[p.id]=Object.fromEntries(targets.sort().map(id=>[id,null]));
 }
 const library={version:1,mode,asOf:state.asOf,pages,seeds,connections:{edges},stats:{sourceArticles:records.length,eligibleArticles:pages.length,seeds:seeds.length,seeded:seeds.filter(s=>s.origin==='seeding').length,extracted:seeds.filter(s=>s.origin==='extraction').length,body:seeds.filter(s=>s.source!=='stored-excerpt').length,excerpt:seeds.filter(s=>s.source==='stored-excerpt').length}};
 return validateSeedLibrary(library);
}
