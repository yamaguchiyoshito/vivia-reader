// 発見: two articles the author never joined are set near each other and left there.
// The collision is not drawn; it happens in the reader and in what the copied text starts.
// Pure functions only: the caller supplies randomness, history and the clock.

const fold=value=>String(value??'').replace(/_/g,' ').normalize('NFKC').toLowerCase().trim();
function bigrams(text){
  const chars=Array.from(fold(text).replace(/\s+/g,''));
  return new Set(chars.length<2?chars:chars.slice(0,-1).map((c,i)=>c+chars[i+1]));
}
export function titleSimilarity(a,b){
  const x=bigrams(a),y=bigrams(b);let shared=0;
  for(const gram of x)if(y.has(gram))shared++;
  return shared/Math.max(1,x.size+y.size-shared);
}

// Titles that share this much of their wording read as one subject, not as a chance meeting.
export const SIMILAR_TITLE=0.15;
export function unjoined(a,b){
  const ka=fold(a.title),kb=fold(b.title);
  if(ka===kb)return false;
  if(a.links.some(title=>fold(title)===kb)||b.links.some(title=>fold(title)===ka))return false;
  return titleSimilarity(a.title,b.title)<SIMILAR_TITLE;
}

// One pair by chance. Nothing is chosen by the reader; `avoid` only keeps the last pair from
// coming straight back. Returns null when no two pages qualify.
export function drawPair(pages,random=Math.random,avoid=[]){
  if(pages.length<2)return null;
  const skip=new Set(avoid),pick=list=>list[Math.min(list.length-1,Math.floor(random()*list.length))];
  const fresh=pages.filter(page=>!skip.has(page.id)),firsts=fresh.length>=2?fresh:pages;
  for(let attempt=0;attempt<8;attempt++){
    const first=pick(firsts),others=firsts.filter(page=>page!==first&&unjoined(first,page));
    if(others.length)return [first.id,pick(others).id];
  }
  for(const first of pages){
    const other=pages.find(page=>page!==first&&unjoined(first,page));
    if(other)return [first.id,other.id];
  }
  return null;
}

// The pairs met in this tab, so 前の組 can return to one. Returning never offers a new choice.
export const HISTORY_LIMIT=20;
export function restoreHistory(saved,has){
  const pairs=Array.isArray(saved?.pairs)?saved.pairs.filter(pair=>Array.isArray(pair)&&pair.length===2&&pair[0]!==pair[1]&&pair.every(has)).slice(-HISTORY_LIMIT):[];
  const at=Number.isInteger(saved?.at)?Math.min(Math.max(saved.at,0),pairs.length-1):pairs.length-1;
  return {pairs,at};
}
export function stepHistory(history,step,draw){
  const pairs=[...history.pairs];let at=history.at+step;
  if(at<0)return history;
  if(at>=pairs.length){
    const next=draw(pairs.at(-1)??[]);
    if(!next)return history;
    pairs.push(next);
    if(pairs.length>HISTORY_LIMIT)pairs.shift();
    at=pairs.length-1;
  }
  return {pairs,at};
}

// A title breaks only between phrases, so a word is never cut across two lines.
// Kana that follows a word (particles, endings) stays with it; an opening bracket stays with what it opens.
const KANA_ONLY=/^[\u3041-\u3096\u309d\u309e\u30fc]+$/u,CLOSING=/^[、。，．・：；？！!?,.:;)\]）」』】〉》〕｝…‥ー〜~]+$/u,OPENING=/[(\[（「『【〈《〔｛]$/u;
const KATAKANA_START=/^[\u30a1-\u30fa\u30fc]/u,KATAKANA_END=/[\u30a1-\u30fa\u30fc]$/u,KANJI_START=/^[\p{Script=Han}々]/u,KANJI_END=/[\p{Script=Han}々]$/u;
export const PHRASE_LIMIT=9;
const length=text=>Array.from(text).length;
function joinsPhrase(last,segment){
  if(/^\s+$/u.test(segment)||CLOSING.test(segment)||OPENING.test(last))return true;
  // The dictionary cuts loan words and names it does not know; a run of katakana is one word.
  if(KATAKANA_START.test(segment)&&KATAKANA_END.test(last))return true;
  const short=length(last)+length(segment)<=PHRASE_LIMIT;
  if(KANA_ONLY.test(segment))return segment.length===1||short;
  return short&&KANJI_START.test(segment)&&KANJI_END.test(last);
}
export function titlePhrases(title,segmenter=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('ja',{granularity:'word'}):null){
  const text=String(title??'');
  if(!segmenter||!text)return text?[text]:[];
  const phrases=[];
  for(const {segment} of segmenter.segment(text)){
    if(phrases.length&&joinsPhrase(phrases.at(-1),segment))phrases[phrases.length-1]+=segment;else phrases.push(segment);
  }
  return phrases;
}

// The opening of the body, cut before it concludes. An article without a body shows its title alone.
export const FRAGMENT_CHARS=44;
export function fragment(excerpt,limit=FRAGMENT_CHARS){
  // Quote marks and tags are markup, not the opening of a thought.
  const text=String(excerpt??'').replace(/(^|\s)#[^\s#]+/gu,' ').replace(/^[>＞\s]+/u,'').replace(/\s+/gu,' ').trim();
  if(!text)return '';
  const chars=Array.from(text);
  return chars.length>limit?chars.slice(0,limit).join('')+'…':text;
}

// The two approach and stop short. The first pair of a visit takes its time; later ones do not make the reader wait.
export const ARRIVAL={first:{settleMs:2400,wordDelayMs:2700},later:{settleMs:900,wordDelayMs:950},again:{settleMs:520,wordDelayMs:320,near:true},still:{settleMs:0,wordDelayMs:0},fade:{settleMs:0,wordDelayMs:0,fadeMs:140}};
// How long the pair on screen takes to part before the next one arrives.
export const PARTING_MS=240;
// Reduced motion keeps the places and changes pairs with a short fade only.
export function arrival(kind,reducedMotion){return reducedMotion?(kind==='first'||kind==='still'?ARRIVAL.still:ARRIVAL.fade):ARRIVAL[kind]??ARRIVAL.still}

// What 「ぶつける」 copies. It asks for a collision, not for a bridge.
export function collisionPrompt(a,b){
  const article=(label,{title,url,body})=>[label+'「'+title+'」',url,body||'（本文抜粋なし）'].join('\n');
  return [
    '次の二つの記事は、書いた本人がつないでいない、偶然に選ばれた組です。共通点を探して橋を架けるのではなく、二つをぶつけてください。',
    article('記事A',a),article('記事B',b),
    '1. 記事Aの見方で記事Bを読み替えると、Bの何が別のものに見えますか。逆に、記事Bの見方で記事Aを読み替えると、Aの何が別のものに見えますか。それぞれ抜粋の具体的な記述に沿って示してください。',
    '2. 二つがどうしても噛み合わない点を一つ挙げてください。無理になじませず、噛み合わないまま残してください。',
    '3. このぶつかりから初めて出てくる問いを一つだけ示してください。どちらか一方の記事だけでは出てこない問いにしてください。',
    '記事から読み取れることと、あなたの仮説を区別してください。抜粋がない箇所は資料不足として扱ってください。'
  ].join('\n\n');
}
