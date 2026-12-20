// An immutable catalog, a deterministic sequence, and a changing reading lens.
// No inferred semantic edge is persisted or presented as an existing link.
export const CORRIDOR = Object.freeze({poolMax:20,visibleMax:5,stepMs:360,historyMax:100});
export const LENSES=Object.freeze([
  {name:'深潜',question:title=>`「${title}」の成立条件は何か？`},
  {name:'越境',question:title=>`「${title}」の構成原理を別の領域に移せるか？`},
  {name:'反転',question:title=>`「${title}」が成立しない条件は何か？`},
  {name:'帰還',question:title=>`以前とは異なる何が「${title}」から見えるか？`},
  {name:'漂流',question:title=>`「${title}」からどんな別の問いが生まれるか？`}
]);
export function createPool(pages){
  const seen=new Set(),pool=[];
  for(const p of pages){
    if(typeof p?.title!=='string'||!p.title.trim()||!/^[a-f0-9]{24}$/.test(p.id)||seen.has(p.id))continue;
    seen.add(p.id);
    pool.push(Object.freeze({id:p.id,title:p.title}));
    if(pool.length===CORRIDOR.poolMax)break;
  }
  return Object.freeze(pool);
}
export function exhibitionAt(pool,position){
  if(!Number.isSafeInteger(position)||position<0||!pool.length)return null;
  const n=pool.length,cycle=Math.floor(position/n),offset=position%n;
  // Alternate traversal direction within the fixed set, keeping every item once per lap.
  // Choose a different first item from the preceding last item when n>1.
  const index=(cycle%2===0?offset:(n-2-offset+n)%n);
  const article=pool[index];
  const lensIndex=cycle%LENSES.length;
  return {position,cycle,article,lensIndex,lens:LENSES[lensIndex].name,question:LENSES[lensIndex].question(article.title)};
}
export function visibleExhibitions(pool,position){
  const start=Math.max(0,Math.floor(position)-1);
  return Array.from({length:CORRIDOR.visibleMax},(_,i)=>exhibitionAt(pool,start+i)).filter(Boolean);
}
export function recordVisit(history,entry){
  if(!entry||history.at(-1)?.position===entry.position)return history;
  return [...history,{position:entry.position,id:entry.article.id,lens:entry.lens}].slice(-CORRIDOR.historyMax);
}
export function project(depth){
  // A shared vanishing point and one monotonic perspective scale.
  const scale=1/(1+Math.max(0,depth)*.72);
  return {scale,offset:scale*34,y:43+(1-scale)*8};
}
