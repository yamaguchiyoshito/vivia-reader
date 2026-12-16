// One unmodified normalized source fragment per public article.
export const FOG_REQUEST_LIMIT=20, FOG_POOL_LIMIT=6;
const heading=/^(?:#{1,}|FIG[.．\s]|図\s*\d|(?:\d+|[一二三四五])\s*[.．、]|(?:参考文献|参考リンク|出典|目次|関連ページ|関連リンク)(?:$|[：:]))/iu;
const length=s=>Array.from(s).length;
export function extractFogFragment(page,excerptFor,random=Math.random){
  if(!Array.isArray(page?.lines))return null;
  const candidates=[];let skipIndent=null;
  for(let lineIndex=1;lineIndex<page.lines.length;lineIndex++){
    const entry=page.lines[lineIndex],raw=(entry.text??entry??'').trimEnd(),trimmed=raw.trim();
    if(!trimmed)continue;
    const indent=raw.length-raw.trimStart().length;
    if(skipIndent!==null&&indent>skipIndent)continue;
    skipIndent=null;
    if(/^(?:code|table):/u.test(trimmed)){skipIndent=indent;continue}
    if(heading.test(trimmed)||/^\[\*{1,4}\s/u.test(trimmed)||/^\[?(?:https?:\/\/|\/files\/)/iu.test(trimmed)||/^\[[^\]]+\]$/u.test(trimmed))continue;
    const text=excerptFor([{}, {text:raw}],Infinity,1).replace(/(?:^|\s)#[^\s]+/gu,' ').trim();
    if(!text||text===page.title||heading.test(text)||/https?:\/\//iu.test(text))continue;
    const matches=[...text.matchAll(/[^。！？!?]+(?:[。！？!?]+[」』”’）)]*|$)/gu)];
    for(const m of matches){
      const fragment=m[0].trim(),start=m.index+m[0].length-m[0].trimStart().length;
      if(matches.length>1&&!/[。！？!?][」』”’）)]*$/u.test(fragment))continue;
      if(length(fragment)>=8&&length(fragment)<=40&&/\p{L}/u.test(fragment))
        candidates.push({fragment,sourceSpan:{lineIndex,start,end:start+fragment.length}});
    }
  }
  return candidates[Math.floor(random()*candidates.length)]??null;
}
export function shuffledPages(pages,random=Math.random,excluded=new Set()){
  const valid=[...new Map(pages.filter(p=>/^[a-f0-9]{24}$/.test(p.id)&&typeof p.title==='string').map(p=>[p.id,p])).values()];
  for(let i=valid.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[valid[i],valid[j]]=[valid[j],valid[i]]}
  return [...valid.filter(p=>!excluded.has(p.id)),...valid.filter(p=>excluded.has(p.id))];
}
export async function loadFogPool(pages,{readPage,routeExcerpt,signal,excluded=new Set(),random=Math.random}){
  const queue=shuffledPages(pages,random,excluded).slice(0,FOG_REQUEST_LIMIT),pool=[];let failed=0;
  for(let i=0;i<queue.length&&pool.length<FOG_POOL_LIMIT;i+=4){
    signal.throwIfAborted();
    const batch=await Promise.allSettled(queue.slice(i,i+4).map(async p=>{
      const detail=await readPage(p.id,signal),value=extractFogFragment(detail,routeExcerpt,random);
      return value?{id:p.id,title:p.title,...value}:null;
    }));
    signal.throwIfAborted();
    failed+=batch.filter(item=>item.status==='rejected').length;
    for(const item of batch)if(item.status==='fulfilled'&&item.value&&pool.length<FOG_POOL_LIMIT)pool.push(item.value);
  }
  if(!pool.length&&failed)throw Error('Fog article requests failed');
  return pool;
}
