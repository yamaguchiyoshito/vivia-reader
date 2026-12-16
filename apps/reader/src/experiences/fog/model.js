// An encounter is an existing article's contiguous prose, never an invented interpretation.
export const FOG_BATCH_SIZE=4;
export const FOG_REQUEST_LIMIT=20;
const heading=/^(?:#{1,}|FIG[.．\s]|図\s*\d|(?:\d+|[一二三四五])\s*[.．、]|(?:参考文献|参考リンク|出典|目次|関連ページ|関連リンク)(?:$|[：:]))/iu;
const length=s=>Array.from(s).length;

export function extractFogPassage(page,excerptFor,random=Math.random){
  if(!Array.isArray(page?.lines))return null;
  const groups=[];let block=[],skipIndent=null;
  const boundary=()=>{if(block.length)groups.push(block);block=[]};
  for(const entry of page.lines.slice(1)){
    const raw=(entry.text??entry??'').trimEnd(),trimmed=raw.trim();
    if(!trimmed)continue;
    const indent=raw.length-raw.trimStart().length;
    if(skipIndent!==null&&indent>skipIndent)continue;
    skipIndent=null;
    if(/^(?:code|table):/u.test(trimmed)){skipIndent=indent;boundary();continue}
    if(heading.test(trimmed)||/^\[\*{1,4}\s/u.test(trimmed)||/^\[?(?:https?:\/\/|\/files\/)/iu.test(trimmed)){boundary();continue}
    const text=excerptFor([{}, {text:raw}],Infinity,1).replace(/(?:^|\s)#[^\s]+/gu,' ').trim();
    if(!text||text===page.title||heading.test(text)||/https?:\/\//iu.test(text)){boundary();continue}
    for(const match of text.matchAll(/[^。！？!?]+(?:[。！？!?]+[」』”’）)]*|$)/gu)){
      const phrase=match[0].trim();
      if(length(phrase)>=8&&length(phrase)<=125&&/[\p{L}]/u.test(phrase))block.push(phrase);
      else boundary();
    }
  }
  boundary();
  const candidates=[];
  for(const group of groups)for(let i=1;i<group.length-1;i++){
    if(length(group[i])>=14&&length(group[i])<=76)candidates.push({before:group[i-1],fragment:group[i],after:group[i+1]});
  }
  if(!candidates.length)return null;
  return candidates[Math.min(candidates.length-1,Math.floor(random()*candidates.length))];
}

export function shuffledPages(pages,random=Math.random,excluded=new Set()){
  const valid=[...new Map(pages.filter(p=>/^[a-f0-9]{24}$/.test(p.id)&&typeof p.title==='string').map(p=>[p.id,p])).values()];
  for(let i=valid.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));[valid[i],valid[j]]=[valid[j],valid[i]];
  }
  return [...valid.filter(p=>!excluded.has(p.id)),...valid.filter(p=>excluded.has(p.id))];
}

export async function loadFogBatch(pages,{readPage,routeExcerpt,signal,excluded=new Set(),random=Math.random}){
  const queue=shuffledPages(pages,random,excluded).slice(0,FOG_REQUEST_LIMIT),result=[];
  let attempted=0,failed=0;
  for(let i=0;i<queue.length&&result.length<FOG_BATCH_SIZE;i+=4){
    signal.throwIfAborted();
    const batch=await Promise.allSettled(queue.slice(i,i+4).map(async p=>{
      const detail=await readPage(p.id,signal),passage=extractFogPassage(detail,routeExcerpt,random);
      return passage?{id:p.id,title:p.title,...passage}:null;
    }));
    signal.throwIfAborted();attempted+=batch.length;failed+=batch.filter(item=>item.status==='rejected').length;
    for(const item of batch)if(item.status==='fulfilled'&&item.value&&result.length<FOG_BATCH_SIZE)result.push(item.value);
  }
  if(attempted>0&&failed===attempted)throw Error('Fog article requests failed');
  return result;
}

// Immediate semantic state, independent of the animated appearance. Each retreat restores the prior disclosure.
const empty=()=>({before:false,after:false,title:false});
export function createFogDisclosure(){
  let selection=null,current=empty(),history=[];
  return {
    get selection(){return selection},get state(){return {...current}},
    select(id){selection=id;current=empty();history=[]},
    reveal(direction){
      if(selection===null||!['before','after'].includes(direction)||current[direction]||current.title)return false;
      history.push({...current});current={...current,[direction]:true};return true;
    },
    clear(){
      if(selection===null||current.title)return false;
      history.push({...current});current={before:true,after:true,title:true};return true;
    },
    retreat(){
      if(selection===null)return false;
      if(history.length){current=history.pop();return true}
      selection=null;current=empty();return true;
    },
    reset(){selection=null;current=empty();history=[]}
  };
}
