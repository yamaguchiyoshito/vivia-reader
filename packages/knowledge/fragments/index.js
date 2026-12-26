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
import {charCount,createFragmentParser} from '../core/parser/fragments.js';
export {charCount};
const parser=createFragmentParser(S);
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
export const {extractBodyFragments,extractExcerptFragments}=parser;
export function pickFragment(fragments,recent=[],random=Math.random){
 const excluded=new Set(recent),available=fragments.filter(x=>!excluded.has(x.id)),pool=available.length?available:fragments;
 return pool.length?pool[Math.min(pool.length-1,Math.floor(random()*pool.length))]:null;
}

export const {validateFragmentIndex,excerptFallbackIndex}=parser;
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
