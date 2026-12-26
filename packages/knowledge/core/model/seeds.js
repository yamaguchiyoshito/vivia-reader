// Shared classification and integrity checks. Selection policy belongs to the caller.
// region words
export const normalizeWord=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
export const countChars=s=>Array.from(s).length;
export function classifySeed(s){
 if(/[？?]|(?:なのか|だろうか|でしょうか|何なのか)[。！!]?$/u.test(s)||/^なぜ/u.test(s))return 'inquiry';
 if(/ではなく|とは限らない|だけではない|むしろ/u.test(s))return 'inversion';
 if(/かもしれない|ではないか|と仮定/u.test(s))return 'hypothesis';
 if(/に似ている|に相当する|として捉え|のようなもの/u.test(s))return 'analogy';
 if(/とは[、，]|と定義する/u.test(s))return 'definition';
 return 'unclassified';
}
// endregion words

export function createSeedValidator(selection){
const S={selection};
// region validation
function validateSeedLibrary(data){
 if(data?.version!==1||!['synced','bootstrap'].includes(data.mode)||!Number.isFinite(data.asOf)||!Array.isArray(data.pages)||!Array.isArray(data.seeds)||!data.seeds.length)throw Error('無効な種子データです。');
 const pages=new Map(),ids=new Set(),texts=new Set();
 for(const p of data.pages){
  if(!p||!/^\w{24}$/.test(p.id)||typeof p.title!=='string'||!p.title.trim()||pages.has(p.id)||!Array.isArray(p.tags)||!p.tags.every(x=>typeof x==='string')||!Array.isArray(p.terms)||!p.terms.every(x=>typeof x==='string'))throw Error('種子の出典が不正です。');
  pages.set(p.id,p);
 }
 for(const s of data.seeds){
  if(!s||typeof s.id!=='string'||ids.has(s.id)||typeof s.text!=='string'||!pages.has(s.articleId)||!S.selection.origins.includes(s.origin)||!S.selection.kinds.includes(s.kind)||!['synced-body','stored-body','stored-excerpt'].includes(s.source)||
     countChars(s.text)<S.selection.minChars||countChars(s.text)>S.selection.maxChars||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end-s.start!==s.text.length||!(s.source==='stored-excerpt'?s.line===null:Number.isInteger(s.line)&&s.line>0)||
     typeof s.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(s.sourceHash)||texts.has(normalizeWord(s.text)))throw Error('種子の本文・来歴・識別子が不正です。');
  if(data.mode==='synced'&&s.source!=='synced-body')throw Error('同期データに旧抜粋が混在しています。');
  ids.add(s.id);texts.add(normalizeWord(s.text));
 }
 for(const [from,targets] of Object.entries(data.connections?.edges??{})){
  if(!pages.has(from)||!targets||typeof targets!=='object'||Array.isArray(targets))throw Error('接続の起点が不正です。');
  for(const to of Object.keys(targets))if(!pages.has(to)||to===from)throw Error('接続先が不正です。');
 }
 return data;
}
// endregion validation
return validateSeedLibrary;
}
