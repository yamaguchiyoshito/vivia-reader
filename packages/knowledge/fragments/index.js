// Epistemic Fragment — VDS 0.8.0; pinned e9a04d73786d9430ea43a37ede581a92014d45d7.
export const FRAGMENT_SPEC = {
  "scope": "interface.contemplative.fragment",
  "selection": {
    "minChars": 18,
    "maxChars": 60,
    "unit": "unicode-code-point",
    "sourcePriority": [
      "stored-body",
      "stored-excerpt"
    ],
    "fallback": "skip",
    "completeSentence": true,
    "avoidRecent": 7
  },
  "timingSeconds": {
    "fadeIn": 2.3,
    "minHold": 4.8,
    "charsPerSecond": 6,
    "fadeOut": 5.2
  },
  "display": {
    "desktopMax": 3,
    "mobileMax": 2,
    "mobileBreakpoint": 540,
    "desktopRelated": 2,
    "mobileRelated": 1,
    "desktopWidthPx": 340,
    "mobileWidthRatio": 0.78,
    "historyMax": 42
  },
  "identity": "article-id-and-fragment-location",
  "history": "view-session",
  "reducedMotion": "static-fragments",
  "semantic": "article-links-not-sentence-links"
};
const S=FRAGMENT_SPEC.selection,T=FRAGMENT_SPEC.timingSeconds;
// Runtime presentation must not require Intl.Segmenter. The published index is already segmented.
let segmenter;
function segments(text){
 if(segmenter===undefined){
  try{segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('ja',{granularity:'sentence'}):null}
  catch{segmenter=null}
 }
 if(segmenter)return segmenter.segment(text);
 // Conservative fallback: only Japanese sentence boundaries, no invented text.
 return Array.from(text.matchAll(/[^。！？!?]+[。！？!?]+[」』”’）)]*/gu),m=>({segment:m[0],index:m.index}));
}
export const charCount=text=>Array.from(text).length;
const smooth=x=>{const v=Math.max(0,Math.min(1,x));return v*v*(3-2*v)};
export function fragmentHold(text){return Math.max(T.minHold,charCount(text)/T.charsPerSecond)}
export function fragmentLifetime(text){return T.fadeIn+fragmentHold(text)+T.fadeOut}
export function fragmentOpacity(age,text){
 if(age<0)return 0;
 if(age<T.fadeIn)return smooth(age/T.fadeIn);
 const hold=fragmentHold(text);
 if(age<T.fadeIn+hold)return 1;
 return 1-smooth((age-T.fadeIn-hold)/T.fadeOut);
}
function hash(s){
 let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);
 return (h>>>0).toString(16).padStart(8,'0');
}
const meta=/^(?:質問|回答|ChatGPT|目次|出典|参考文献|参考リンク|関連リンク|関連記事|元のChatGPT会話|リンク集|FIG[.\s\d]|図\s*\d|注記|キャプション)(?:$|[：:。\s])/iu;
function eligible(s,title,excerpt){
 const len=charCount(s);
 if(len<S.minChars||len>S.maxChars||s===title||!/[。！？!?\.][」』”’）)]*$/u.test(s))return false;
 if(!/[\p{L}]/u.test(s)||!/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}A-Za-z]/u.test(s))return false;
 if(meta.test(s)||/^(?:[-*•・#>]|\d+[.)、：:])/.test(s)||/[\[\]#`<>]|https?:\/\/|\/files\/|\t|…|\.\.\./u.test(s))return false;
 if(s.startsWith(title+' ')||s.startsWith(title+'―'))return false;
 // Excerpts flatten source lines. Exclude probable joins between Japanese lines.
 if(excerpt&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]\s+[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(s))return false;
 for(const [a,b] of [['「','」'],['『','』'],['（','）'],['(',')'],['【','】']]){
  if(s.split(a).length!==s.split(b).length)return false;
 }
 return true;
}
function extractSegment(raw,article,source,line,from=0,to=raw.length){
 const content=raw.slice(from,to),out=[];
 for(const {segment,index} of segments(content)){
  const text=segment.trim();
  if(!eligible(text,article.title,source==='stored-excerpt'))continue;
  const start=from+index+segment.indexOf(text),end=start+text.length;
  out.push({id:[article.id,source,line??'excerpt',start,end,hash(text)].join(':'),articleId:article.id,text,source,line,start,end});
 }
 return out;
}
export function extractBodyFragments(article,lines){
 if(!Array.isArray(lines))return [];
 const out=[];let block=null,metadata=false;
 for(let i=1;i<lines.length;i++){
  const raw=typeof lines[i]==='string'?lines[i]:lines[i]?.text??'';
  const trimmed=raw.trim();if(!trimmed)continue;
  const indent=raw.length-raw.trimStart().length;
  if(block!==null&&indent>block)continue;block=null;
  if(/^(?:code|table):/i.test(trimmed)){block=indent;continue}
  if(meta.test(trimmed)){metadata=true;continue}
  if(metadata){if(indent>0||/^\[|^#|^https?:/i.test(trimmed))continue;metadata=false}
  if(trimmed.startsWith('>')||trimmed.startsWith('#')||trimmed.startsWith('[')&&!/^\[[*/_~-]+\s+[^\[\]]+\]$/u.test(trimmed))continue;
  // Remove only an enclosing style marker; offsets still point at the unchanged raw line.
  const wrapper=/^\[[*/_~-]+\s+([^\[\]]+)\]$/u.exec(trimmed);
  const start=wrapper?raw.indexOf(wrapper[1],indent):indent;
  const end=wrapper?start+wrapper[1].length:raw.trimEnd().length;
  // Conservative: skip inline markup, URLs, code and table-like lines rather than rewrite prose.
  if(/[\[\]`<>\t]|https?:\/\/|\/files\//u.test(raw.slice(start,end)))continue;
  out.push(...extractSegment(raw,article,'stored-body',i,start,end));
 }
 return unique(out);
}
function unique(items){return [...new Map(items.map(x=>[x.text,x])).values()]}
export function extractExcerptFragments(article){
 const raw=article.excerpt??'';
 if(typeof raw!=='string'||!raw.trim())return [];
 // Stored excerpts are cleaned descriptions, not a proof of full-body position.
 // Only complete, unchanged substrings; do not use the truncated last fragment.
 return unique(extractSegment(raw,article,'stored-excerpt',null));
}
export function pickFragment(fragments,recent=[],random=Math.random){
 const excluded=new Set(recent),available=fragments.filter(x=>!excluded.has(x.id)),pool=available.length?available:fragments;
 return pool.length?pool[Math.min(pool.length-1,Math.floor(random()*pool.length))]:null;
}

export function validateFragmentIndex(pages,index){
 const byId=new Map(pages.map(p=>[p.id,p]));
 const entries={};
 for(const [id,items] of Object.entries(index?.entries??{})){
  const page=byId.get(id);if(!page||!Array.isArray(items))continue;
  const valid=items.filter(f=>f&&f.articleId===id&&typeof f.id==='string'&&typeof f.text==='string'&&eligible(f.text,page.title,f.source==='stored-excerpt')&&
    ['stored-body','stored-excerpt'].includes(f.source)&&Number.isInteger(f.start)&&Number.isInteger(f.end)&&f.start>=0&&f.end-f.start===f.text.length&&
    (f.source==='stored-body'?Number.isInteger(f.line)&&f.line>=1:f.line===null&&page.excerpt?.slice(f.start,f.end)===f.text));
  if(valid.length)entries[id]=valid;
 }
 if(!Object.keys(entries).length)throw Error('一文索引に有効なデータがありません。');
 return {...index,entries};
}
export function excerptFallbackIndex(pages){
 const entries={};
 for(const page of pages){const fragments=extractExcerptFragments(page);if(fragments.length)entries[page.id]=fragments}
 return validateFragmentIndex(pages,{version:1,entries,fallback:true});
}
export async function loadFragmentIndex(pages,load,signal){
 try{
  const index=await load();signal?.throwIfAborted?.();
  return validateFragmentIndex(pages,index);
 }catch(error){
  if(signal?.aborted)throw error;
  console.warn('波紋: 公開済み一文索引を利用できないため、保存済み抜粋を使用します。',error);
  return excerptFallbackIndex(pages);
 }
}
