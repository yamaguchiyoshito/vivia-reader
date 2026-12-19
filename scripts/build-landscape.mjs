// Build the static topic map from a Cosense page-list JSON (sorted by creation time).
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {routeExcerpt} from '../apps/reader/src/data/articles.js';

function classify(pages) {
const clean = s => s.replace(/https?:\/\/[^\s\]]+|\x60[^\x60]*\x60/ig,' ').replace(/_/g,' ');
const norm = s => s.normalize('NFKC').toLowerCase();
const stop = new Set(('vivia ymgc the for that from and https icon fig '+
'自分 人間 私達 全体 今日 一人 以上 一方 以下 場合 部分 本当 必要 可能 重要 以外 最後 最初 今回 関連 関係 生成 説明 解説 対象 状態 方法 問題 能力 意味 結果 理由 理解 利用 具体 存在 検討 内容 複数 一般 最近 実際 特定 今後 例文 最大 最小 最大化 変化 保存').split(' '));
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja',{granularity:'word'}) : null;
const dict = new Map();
const rows = pages.map(page => {
const title = clean(page.title);
const raw = (page.descriptions || []).join('\n').replace(/https?:\/\/[^\s\]]+/ig,' ');
const excerpt = clean(raw);
const seen = new Map();
const add = (name,priority) => {
const key = norm(name);
if(key.length < 2 || key.length > 22 || stop.has(key) || /(.)\1$/.test(key) || /[0-9]{4}/.test(key))return;
if(!dict.has(key))dict.set(key,{name,key,weight:0});
seen.set(key,Math.max(seen.get(key)||0,priority));
};
function scan(s,boost) {
for(const word of s.match(/[\p{Script=Han}々]{2,}[ァ-ヴー]{3,}|[ァ-ヴー]{3,}[\p{Script=Han}々]{2,}/gu)||[])add(word,boost);
for(const word of s.match(/[ァ-ヴー]{3,}|[A-Za-z][A-Za-z0-9]+(?: [A-Z][a-zA-Z0-9]+){0,2}/g)||[])add(word,boost);
for(const run of s.match(/[\p{Script=Han}々]{2,}/gu)||[]){
const parts = segmenter ? Array.from(segmenter.segment(run),x=>x.segment) : [run];
for(let i=0; i<parts.length; i++) {
add(parts[i],boost);
if(boost>1 || parts.length<=3) {
for(let n=2;n<=3 && i+n<=parts.length;n++){
const phrase=parts.slice(i,i+n).join('');
if(phrase.length<=7 && !/[的性]$/.test(phrase))add(phrase,boost*.84);
}
}
}
}
}
scan(title,5);scan(excerpt,1);
for(const match of raw.matchAll(/(?:^|\s)#([^\s\[\]#]+)/g))add(clean(match[1]),5);
for(const [key,weight] of seen)dict.get(key).weight+=weight;
return {title:page.title,head:norm(title),text:norm(title+'\n'+excerpt)};
});
const rank = (a,b)=>b.score-a.score || a.key.localeCompare(b.key,'ja');
const candidates = Array.from(dict.values()).filter(t=>t.weight>=2)
.sort((a,b)=>b.weight-a.weight||a.key.localeCompare(b.key,'ja')).slice(0,360);
for(const t of candidates) {
const literal = t.key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const pattern = new RegExp((/^[a-z0-9]/.test(t.key)?'(?<![a-z0-9])':'')+literal+(/[a-z0-9]$/.test(t.key)?'(?![a-z0-9])':''));
t.ids=new Set(); t.heads=new Set();
rows.forEach((row,i)=>{
if(pattern.test(row.text))t.ids.add(i);
if(pattern.test(row.head))t.heads.add(i);
});
t.n=t.ids.size;
t.score = (t.heads.size+0.6*Math.sqrt(t.n)+0.07*t.weight)*Math.log(2+rows.length/(t.n+3));
}
const pool = candidates.filter(t=>t.n>=2 && !candidates.some(p=>p!==t && p.key.includes(t.key) && p.n>=0.82*t.n && p.heads.size>=t.heads.size*.8)).sort(rank);
// The candidate pool is fixed for this classification. A pair has one key
// in either order. Zero overlaps are cached too.
const ord=new Map(pool.map((t,i)=>[t,i]));
let counts=new Map();
const pairKey=(a,b)=>{
  const i=ord.get(a),j=ord.get(b);
  return Math.min(i,j)*pool.length+Math.max(i,j);
};
const overlap=(a,b)=>{
  if(a===b)return a.n;
  const key=pairKey(a,b),known=counts.get(key);
  if(known!==undefined)return known;
  let n=0;
  const small=a.n<b.n?a:b,large=small===a?b:a;
  for(const id of small.ids)if(large.ids.has(id))n++;
  counts.set(key,n);
  return n;
};
const sim=(a,b)=>overlap(a,b)/Math.sqrt(a.n*b.n);
const tags=[];
function pick(t) {
if(tags.some(x=>x.key.includes(t.key)||t.key.includes(x.key)||sim(x,t)>.86))return false;
tags.push(t);return true;
}
for(const t of pool) {
if(tags.length===20)break;
pick(t);
}
for(const a of tags.slice()){
if(tags.length===36)break;
const peers=pool.slice(0,95).filter(b=>b!==a && b.n>=3 && b.heads.size>=2 && overlap(a,b)>=2)
.map(b=>[b,sim(a,b)*Math.pow(b.score,0.22)*(1+overlap(a,b)/b.n)]).sort((u,v)=>v[1]-u[1]);
for(const [b] of peers)if(pick(b))break;
}
const edges=tags.map(a=>tags.map(b=>a===b?0:sim(a,b)));
const degree=edges.map(row=>row.reduce((a,b)=>a+b,0));
const total=degree.reduce((a,b)=>a+b,0);
const islands=tags.map((_,i)=>[i]);
while(total && islands.length>1){
let highest=1e-9,pair;
islands.forEach((a,i)=>islands.forEach((b,j)=>{
if(i>=j || a.length+b.length>6)return;
let gain=0;
for(const x of a)for(const y of b)gain+=edges[x][y]-degree[x]*degree[y]/total;
if(gain>highest){highest=gain;pair=[i,j];}
}));
if(!pair)break;
islands[pair[0]].push(...islands.splice(pair[1],1)[0]);
}
const visiblePairs=new Map();
for(let i=0;i<tags.length;i++)for(let j=0;j<i;j++){
  const key=pairKey(tags[i],tags[j]);visiblePairs.set(key,counts.get(key));
}
counts=visiblePairs;
return {rows,tags,pool,overlap,groups:islands.map(group=>group.map(i=>tags[i]))};
}
// Split just the active family. Every subgroup must explain an external
// bridge article that none of its siblings can explain.
function subdivide(model,idx){
  const all=model.groups, g=all[idx];
  if(g.length<2)return [g];
  const ids=tags=>new Set(tags.flatMap(t=>[...t.ids]));
  const others=ids(all.filter((_,i)=>i!==idx).flat());
  const sim=(a,b)=>model.overlap(a,b)/Math.sqrt(a.n*b.n);
  const roots=[g[0]];
  let groups=[g];
  // Prefer prominent tags. Assign each remaining term to its closest root.
  for(const t of g.slice(1).sort((a,b)=>model.tags.indexOf(a)-model.tags.indexOf(b))){
    if(t.n<3 || roots.some(x=>sim(x,t)>.80))continue;
    const trial=[...roots,t], parts=trial.map(x=>[x]);
    for(const word of g){
      if(trial.includes(word))continue;
      const scores=trial.map(x=>sim(x,word));
      parts[scores.indexOf(Math.max(...scores))].push(word);
    }
    const members=parts.map(ids);
    const distinct=trial.every((rep,k)=>[...rep.ids].filter(id=>
       others.has(id)&&members.every((set,h)=>k===h||!set.has(id))).length>=(k===2?4:2));
    if(!distinct)continue;
    const outside=[...members.at(-1)].filter(id=>others.has(id));
    if(outside.length<2)continue;
    roots.push(t);groups=parts;
    if(roots.length===3)break;
  }
  return groups;
}
export function buildLandscape(source) {
const pages = source.filter(p => p.title && !/^(ymgc|settings|new|custom-scripts)$|\.icon$/i.test(p.title));
const model = classify(pages);
const used = new Set(model.tags.flatMap(tag => [...tag.ids]));
const articles = [];
for (const page of pages) {
  const lines = (page.descriptions || []).filter(line =>
    line.trim() !== page.title && !/元のChatGPT会話|chatgpt\.com\/c\//i.test(line)
  ).map(text => ({text}));
  const excerpt = routeExcerpt([{},...lines],260,4).replace(/https?:\/\/\S+/g,'').trim();
  const article = {id:page.id,title:page.title,excerpt};
  const media = [page.image, ...lines.map(l => l.text)].filter(Boolean).join(' ')
    .match(/https:\/\/scrapbox\.io\/files\/[a-f0-9]+\.(?:png|jpe?g|webp|gif)\b/i);
  if (media) article.image = media[0];
  articles.push(article);
}
const tagIndexes = group => group.map(tag => model.tags.indexOf(tag));
return {
  mappedCount: used.size, pages: articles,
  tags: model.tags.map(t => ({name:t.name,key:t.key,ids:[...t.ids]})),
  groups: model.groups.map(tagIndexes),
  branches: model.groups.map((_,i) => subdivide(model,i).map(tagIndexes)),
};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , input, output] = process.argv;
  if (!input || !output) throw Error('Usage: node scripts/build-landscape.mjs page-list.json data/landscape.json');
  const {pages: source} = JSON.parse(readFileSync(input, 'utf8'));
  writeFileSync(output, JSON.stringify(buildLandscape(source))+'\n');
}
