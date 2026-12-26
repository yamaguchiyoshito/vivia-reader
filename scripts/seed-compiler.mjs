// Editorial policy stays here. The Node compiler handles source spans and aggregation.
import {createSeedCompiler} from '../packages/knowledge/core/parser/node/seed-compiler.mjs';
import {SEED_SPEC as S,normalizeWord,countChars} from '../packages/knowledge/seeds/model.js';
export {sha} from '../packages/knowledge/core/parser/node/seed-compiler.mjs';

export const POLICY_VERSION=1;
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

export const {extractPage,extractExcerpt,deduplicate,compileLibrary}=createSeedCompiler({
  selection:S.selection,
  eligiblePage,
  isContextDependent:text=>contextDependent.test(text),
  isExplicitPage:p=>p.title===S.selection.explicitPage,
  isDeniedLine:line=>/(?:^|\s)#(?:波紋対象外|no-ripple)(?=$|\s)/iu.test(line),
  textEligible
});
